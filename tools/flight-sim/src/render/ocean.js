import {shoreline} from './shore.js'
import {bayFlow,bayLights,seaWaves} from './bay-light.js'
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

export function ocean(scene,region,weather,crossing=false,light=new T.Vector3(74,112,-48)) {
  const waves=noiseMap(),seaFlow=new T.Vector3()
  const advection=region.id==='tokyo'&&weather==='night'?bayFlow(seaFlow):null
  const surface=mesh(scene,new T.PlaneGeometry(204000,204000,120,120),new T.ShaderMaterial({
    transparent:crossing,
    uniforms:{
      solarVector:{value:light},crossing:{value:+crossing},waves:{value:waves}, haze:{value:scene.fog.color}, density:{value:scene.fog.density},
      time:{value:0}, seaFlow:{value:seaFlow},tokyo:{value:+(region.id==='tokyo')}, night:{value:+(weather==='night')},sunset:{value:+(weather==='sunset')}
    },
    vertexShader:`varying vec3 sea;
      void main(){
        sea=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
      }`,
    fragmentShader:`varying vec3 sea;
      uniform vec3 haze,solarVector;
      ${seaWaves}
      uniform float night,sunset,density,tokyo,crossing;
      void main(){
        vec3 eye=normalize(cameraPosition-sea);
        float dist=distance(sea,cameraPosition);
        vec2 p=sea.xz;
        if(crossing>.5&&length(p)>15100.)discard;
        float foam=texture2D(waves,p*.00046+vec2(time*.001,.33)).r;
        vec2 wind=waveAxes(p);
        float swell=seaSwell(wind);
        float broad=texture2D(waves,p*.000003).b;
        float ripple=texture2D(waves,wind*vec2(.0014,.0046)-time*.0011+.002*foam).b;
        // Long fetch forms darker wind lanes. The shorter wave field
        // rotates independently and breaks up the sky reflected between them.
        vec2 drift=vec2(.00012,-.00019)*time;
        // Vary the fetch across a bay so parallel wavelets merge and
        // break apart before they read as stripes at cruising altitude.
        vec2 eddy=texture2D(waves,p*.000008+drift*.4).gb-.5;
        float lanes=texture2D(waves,wind*vec2(.000009,.000043)+drift+.004*eddy).r;
        lanes=.5+(.59+.32*eddy.x)*(lanes-.5);
        float chop=seaChop(wind,swell);
        float current=texture2D(waves,p*vec2(.0000017,.0000032)+.0008*lanes).r;
        float grain=foam*.25+swell*.31+chop*.22+ripple*.22;
        float fresnel=pow(1.-clamp(abs(eye.y),0.,1.),3.7);
        float turbidity=clamp(current*.52+broad*.35+lanes*.13,0.,1.);
        vec3 base=mix(vec3(.009,.074,.126),vec3(.074,.215,.214),turbidity);
        base=mix(base,vec3(.027,.108,.161)*(.82+.56*broad),tokyo);
        vec3 col=base*(.485+.87*grain+.20*lanes);
        vec2 tilt=seaSlope(chop,swell);
        vec3 normal=normalize(vec3(tilt.x,1.,tilt.y+.21*(ripple-.5)));
        vec3 reflected=reflect(-eye,normal);
        vec3 sky=mix(vec3(.32,.482,.633),vec3(.42,.39,.385),sunset);
        col=mix(col,sky,fresnel*(.32+.21*lanes+.12*chop));
        vec3 light=normalize(solarVector);
        float facing=max(0.,dot(light,reflected));
        float glint=(1.-night)*pow(facing,228.);
        float amber=sunset*pow(facing,33.);
        col+=vec3(1.,.74,.47)*glint*(.05+1.03*smoothstep(.56,.78,grain));
        col=mix(col,col*vec3(1.,.8,.77)+fresnel*vec3(.125,.048,.023),sunset);
        col+=vec3(.60,.26,.076)*amber*(.065+.84*smoothstep(.41,.76,grain));
        // A thin froth cap on the exposed crests. Keep smooth water between sets.
        float white=smoothstep(.68,.84,swell*.37+chop*.33+foam*.3);
        col+=vec3(.23,.34,.36)*white*(.16+.68*lanes);
        if(tokyo<.5&&abs(p.y+18460.)<2560.){
          vec2 bridge=mat2(.9928,-.1197,.1197,.9928)*(p+vec2(0.,18460.));
          vec2 shadow=bridge+mix(vec2(39.,-37.),vec2(-130.,-334.),sunset);
          float deck=1.-smoothstep(19.,25.,abs(shadow.x)+foam*3.);
          col*=1.-.43*deck*(1.-smoothstep(1810.,1950.,abs(shadow.y)));
          float under=1.-smoothstep(10.,45.,abs(bridge.x)+lanes*8.);
          col*=1.-.27*under;
        }
        if(tokyo>.5&&p.y>138.){
          float edge=abs(p.x-356.)+(foam-.5)*12.;
          float wake=1.-smoothstep(0.,12.+foam*5.,p.y-138.);
          float basin=1.-smoothstep(611.,642.,edge);
          float off=p.y-138.;
          float tide=1.-smoothstep(1.,123.+59.*lanes,off);
          col=mix(col,vec3(.031,.107,.108),basin*tide*.68);
          col+=vec3(.26,.31,.29)*wake*smoothstep(.26,.7,chop)*basin;
          // Windward side of the reclaimed island continues around
          // its two corners, with broken ripples against the revetment.
          float corner=min(length(p-vec2(-256.,138.)),length(p-vec2(972.,138.)));
          col+=vec3(.10,.17,.14)*(1.-smoothstep(12.,182.,corner))*(grain+.17);
          float lee=(1.-smoothstep(1.4,6.2,abs(p.x)+.51*(chop-.5)))*(1.-smoothstep(898.,907.,p.y));
          col*=1.-.34*lee;
          col+=vec3(.052,.064,.074)*smoothstep(.46,.74,chop)*swell;
          float duskTrail=pow(facing,65.);
          col+=sunset*vec3(.58,.24,.093)*duskTrail*(.12+.82*smoothstep(.49,.72,grain));
        }
        if(night>.5)col*=vec3(.055,.064,.088);
        float t=dist*density;
        col=mix(col,haze,1.-exp(-t*t));
        gl_FragColor=vec4(col,1.-crossing*smoothstep(8500.,15100.,length(p)));
        #include <colorspace_fragment>
      }`
  }))
  const ground=scene.children.find(m=>m.userData.landHeight)
  if(region.id==='hk'&&ground)shoreline(scene,ground,-region.elevation,surface.material.uniforms)
  surface.rotation.x=-Math.PI/2
  surface.position.y=-region.elevation
  // On a route the water blends into the globe. Write its depth before
  // transparent approach lights, or it paints over the lamps on the pier.
  surface.renderOrder=crossing?-6:1
  const uniforms=surface.material.uniforms
  let glints,retired=false
  return {
    update(a,anchor=a,time=a.time){
      if(retired)return
      surface.position.x=anchor.x
      surface.position.z=-anchor.s
      uniforms.time.value=time
      uniforms.density.value=scene.fog.density
      if(advection){
        advection(a,time)
        if(glints===undefined)glints=bayLights(scene,region,uniforms)
        if(glints)glints.visible=Math.abs(anchor.x-350)<6000&&Math.abs(anchor.s+520)<6000
      }
    },
    dispose(){
      if(retired)return
      retired=true
      if(glints){
        glints.removeFromParent()
        glints.geometry.dispose()
        glints.material.dispose()
      }
      waves.dispose()
    }
  }
}
