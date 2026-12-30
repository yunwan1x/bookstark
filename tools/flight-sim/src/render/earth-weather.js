import * as T from 'three'
import {earthRadius} from '../sim/globe.js'
import {regions} from '../sim/regions.js'
import {weatherFrameShader} from './weather-coordinates.js'
import {cumulusGLSL} from './cumulus.js'

// The coarse surface only bounds rasterisation. Resolve the ray's actual
// coordinates per pixel, independent of a streaming tile's triangulation.
const reference=earthRadius+regions.hk.elevation
const shell=2410
export const farBase=2650

// Terrain vertices are in the tangent frame of a streaming map tile. The
// tile changes every few kilometres. Transform its origin in double precision
// so a new tile, runway frame or observer cannot drag the sky across the land.
export function earthWeather(map,light,sunset){
  const cloudChart=new T.Matrix4(),anchor=new T.Vector3()
  const weatherOrigin=new T.Vector2(),cloudSun=new T.Vector3()
  const uniforms={weather:{value:map},cloudChart:{value:cloudChart},
    weatherOrigin:{value:weatherOrigin},cloudSun:{value:cloudSun},
    cloudEye:{value:new T.Vector3()},cloudAltitude:{value:0},dusk:{value:+sunset}}
  function update(matrix,frame,eye){
    const c=Math.cos(frame.angle),s=Math.sin(frame.angle)
    anchor.setFromMatrixPosition(matrix)
    frame.local(anchor,anchor)
    cloudChart.set(c,0,s,0, 0,1,0,0, -s,0,c,0, 0,0,0,1)
      .multiply(matrix).setPosition(anchor)
    weatherOrigin.copy(frame.origin)
    frame.direction(light,cloudSun).normalize()
    uniforms.cloudAltitude.value=frame.local(eye,uniforms.cloudEye.value).y
  }
  return {uniforms,update}
}

const field=`
  ${weatherFrameShader}
  uniform sampler2D weather;
  uniform vec3 cloudSun,cloudEye;
  uniform float cloudAltitude,dusk;
  const float reference=${reference.toFixed(2)};
  ${cumulusGLSL}
`

// Project from the surface toward the source. Peaks can be above the
// layer or inside it. The long evening path needs more intervals. Only the
// direct component is lost, preserving diffuse skylight in the shadow.
// This is a reduced quadrature for distant ground, not radiometric data.
export function groundShadow(sunset,software){
  const taps=sunset?(software?6:9):(software?2:3)
  return `
    ${field}
    float shadowThrough(vec2 point,float msl,float footprint){
      const int taps=${taps};
      float z=max(0.,msl)-${regions.hk.elevation};
      float base=max(1300.,z);
      float width=(3850.-base)/float(taps);
      if(width<=0.)return 1.;
      // The receiver's normal changes across the visible globe. Use
      // altitude over the sphere rather than the local tile's flat Y.
      float radius=reference+z;
      vec2 xz=(point-cloudEye.xz)/radius;
      vec3 up=vec3(xz.x,sqrt(max(.0,1.-dot(xz,xz))),xz.y);
      float rise=max(.001,dot(up,cloudSun));
      float b=radius*rise;
      // Low sun spans several kilometres between samples. Integrate the
      // projected footprint with the mip chain instead of printing a
      // sharp copy of a cloud's silhouette for each individual tap.
      float spread=.35*width*length(cloudSun.xz)/max(.025,rise);
      float scale=max(max(106.,footprint),spread);
      vec3 lod=max(vec3(0.),log2(float(textureSize(weather,0).x)*scale/periods));
      float light=0.;
      for(int i=0;i<taps;i++){
        float h=base+(float(i)+.5)*width;
        float c=(h-z)*(2.*reference+h+z);
        float slope=sqrt(b*b+c);
        float t=c/(b+slope);
        vec2 where=point+cloudSun.xz*t;
        where-=(where-cloudEye.xz)*((h+${regions.hk.elevation})/(reference+h));
        vec3 cell=column(vec3(where.x,h,where.y),lod);
        light+=profile(cell,h)*(reference+h)/slope;
      }
      float shadow=1.-exp(-.00162*light*width);
      return 1.-shadow*mix(.38,.27,dusk)*smoothstep(375.,1370.,cloudAltitude);
    }`
}

// Beyond the 3-D integration range keep the spherical layer, sampling the
// same field, altitude and advection as the close view. Grazing views
// need a curved horizon. A flat screen would slide over mountains.
export function distantClouds(scene,uniforms){
  const material=new T.ShaderMaterial({
    uniforms,side:T.FrontSide,transparent:true,depthWrite:false,
    vertexShader:`
      uniform mat4 cloudChart;
      uniform vec3 cloudEye;
      attribute float height;
      varying vec3 ray;
      void main(){
        const float radius=${earthRadius.toFixed(1)};
        vec3 up=normalize(position+vec3(0.,radius,0.));
        vec3 point=position+up*(${shell+regions.hk.elevation}-height);
        ray=(cloudChart*vec4(point,1.)).xyz-cloudEye;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(point,1.));
      }`,
    fragmentShader:`
      ${field}
      uniform vec3 haze;
      uniform float density;
      varying vec3 ray;
      void main(){
        const float level=${shell}.;
        vec3 direction=normalize(ray);
        float b=-(reference+cloudAltitude)*direction.y;
        float c=(cloudAltitude-level)*(2.*reference+cloudAltitude+level);
        float hit=sqrt(max(0.,b*b-c));
        float range=c/max(1.,b+hit);
        vec2 metres=cloudEye.xz+direction.xz*(range*${earthRadius.toFixed(1)}/(reference+level));
        float footprint=max(90.,max(length(dFdx(metres)),length(dFdy(metres))));
        float farMix=smoothstep(43100.,75900.,range);
        farMix=mix(farMix,1.,smoothstep(13900.,20900.,cloudAltitude));
        farMix*=smoothstep(${farBase}.,4300.,cloudAltitude);
        farMix*=(1.-smoothstep(277000.,368000.,range))*smoothstep(0.,.003,hit/reference);
        if(farMix<=0.)discard;
        // A filtered height gives gentle parallax. Limit it near the
        // tangent where a one-step displacement would fold over itself.
        vec3 coarse=max(vec3(0.),log2(float(textureSize(weather,0).x)*max(950.,footprint)/periods));
        vec3 crest=column(vec3(metres.x,level,metres.y),coarse);
        float shift=(level-crest.x-.68*crest.y)/max(.085,hit/reference);
        metres+=direction.xz*clamp(shift,-1200.,1200.)*smoothstep(.015,.22,hit/reference);
        vec3 lod=max(vec3(0.),log2(float(textureSize(weather,0).x)*footprint/periods));
        vec3 cell=column(vec3(metres.x,level,metres.y),lod);
        float cover=smoothstep(.01,.38,cell.z);
        if(cover<=0.)discard;
        float thickness=cell.y/1940.;
        vec2 slope=textureLod(weather,weatherUV(metres,periods.x),lod.x).gb-.502;
        float sun=clamp(.36+.44*thickness+.54*dot(slope,cloudSun.xz),.05,1.);
        vec3 day=mix(vec3(.28,.36,.49),vec3(.97,.97,.93),sun);
        vec3 late=mix(vec3(.084,.092,.149),vec3(.66,.393,.233),sun);
        float t=range*density;
        // Compensate for the overlapping near opacity so a dark ring
        // does not form at the change in representation.
        float alpha=cover*(.65+.30*thickness);
        alpha=alpha*farMix/(1.-alpha*(1.-farMix));
        gl_FragColor=vec4(mix(mix(day,late,dusk),haze,1.-exp(-t*t)),alpha*exp(-t*t*.27));
        #include <colorspace_fragment>
      }`
  })
  const layer=new T.Mesh(new T.BufferGeometry(),material)
  layer.name='Distant cumulus'
  layer.renderOrder=-5
  layer.frustumCulled=false
  layer.matrixAutoUpdate=false
  scene.add(layer)
  return layer
}
