import * as T from 'three'
import { mesh,randomSequence } from './primitives.js'
import {canvas} from './terrain.js'

// The same field is sampled at several spatial frequencies for swells, ripples and glints.
function noiseMap(){
  const el=canvas(256,256), ctx=el.getContext('2d'),rand=randomSequence(821)
  const pixels=ctx.createImageData(256,256)
  for(let i=0;i<pixels.data.length;i+=4){
    pixels.data[i]=255*rand()
    pixels.data[i+1]=255*rand()
    pixels.data[i+2]=255*rand()
    pixels.data[i+3]=255
  }
  ctx.putImageData(pixels,0,0)
  const map=new T.CanvasTexture(el)
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

export function ocean(scene,region,weather) {
  const waves=noiseMap()
  const surface=mesh(scene,new T.PlaneGeometry(204000,204000,120,120),new T.ShaderMaterial({
    uniforms:{
      waves:{value:waves}, haze:{value:scene.fog.color}, density:{value:scene.fog.density},
      time:{value:0}, tokyo:{value:+(region.id==='tokyo')}, night:{value:+(weather==='night')},sunset:{value:+(weather==='sunset')}
    },
    vertexShader:`varying vec3 sea;
      void main(){
        sea=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
      }`,
    fragmentShader:`varying vec3 sea;
      uniform vec3 haze;
      uniform sampler2D waves;
      uniform float time,night,sunset,density,tokyo;
      void main(){
        vec3 eye=normalize(cameraPosition-sea);
        float dist=distance(sea,cameraPosition);
        vec2 p=sea.xz;
        float foam=texture2D(waves,p*.00046+vec2(time*.001,.33)).r;
        vec2 wind=mat2(.8,.6,-.6,.8)*p;
        float swell=texture2D(waves,wind*vec2(.00013,.00053)+time*.0008).g;
        float broad=texture2D(waves,p*.000003).b;
        float ripple=texture2D(waves,wind*vec2(.0014,.0046)-time*.0011+.002*foam).b;
        float grain=foam*.33+swell*.31+broad*.11+ripple*.25;
        float fresnel=pow(1.-abs(eye.y),4.);
        vec3 base=mix(vec3(.017,.053,.091),vec3(.058,.172,.206),broad*.57+swell*.22);
        vec3 col=base*(.46+.85*grain+.17*foam)+fresnel*vec3(.1,.13,.18);
        float glint=pow(max(0.,dot(normalize(vec3(.88,.31,.25)),reflect(-eye,normalize(vec3(.27*(grain-.55),1.,.3*(ripple-.48)))))),146.);
        col+=vec3(1.,.79,.55)*glint*(.045+1.22*smoothstep(.56,.76,grain));
        col=mix(col,col*vec3(1.,.68,.68)+fresnel*vec3(.19,.05,.018),sunset);
        if(tokyo>.5&&p.y>138.){
          float edge=abs(p.x-356.)+(foam-.5)*12.;
          float wake=1.-smoothstep(0.,12.+foam*5.,p.y-138.);
          col+=vec3(.21,.24,.23)*wake*foam*(1.-smoothstep(611.,642.,edge));
        }
        if(night>.5){
          col=col*vec3(.055,.064,.088);
          float hits=smoothstep(.36,.82,.53*ripple+.36*foam+.31*swell-.09);
          // Project the sightline back to the seawall. The light columns
          // stay under their lamps when the pilot moves off the centreline.
          float x=p.x-(p.y-138.)*eye.x/max(.08,eye.z);
          float pier=floor(x/112.+.5);
          if(tokyo>.5&&eye.z>.08&&pier>=-2.&&pier<=8.&&abs(pier)>=2.&&pier!=5.){
            float delta=x-pier*112.+(foam-.5)*17.;
            float column=exp(-abs(delta)*.13)*exp(-abs(p.y-415.)*.0033);
            vec3 lamp=mod(pier,3.)==0.?vec3(.52,.74,1.):vec3(1.,.55,.19);
            col+=lamp*column*hits*hits*1.4;
          }
          col+=vec3(.8,.72,.49)*exp(-abs(p.x)*.11)*hits*hits*smoothstep(80.,260.,p.y)*(1.-smoothstep(790.,1190.,p.y));
        }
        float t=dist*density;
        col=mix(col,haze,1.-exp(-t*t));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  surface.rotation.x=-Math.PI/2
  surface.position.y=-region.elevation
  surface.renderOrder=1
  return {
    update(a){surface.position.x=a.x;surface.position.z=-a.s;surface.material.uniforms.time.value=a.time;surface.material.uniforms.density.value=scene.fog.density},
    dispose(){waves.dispose()}
  }
}
