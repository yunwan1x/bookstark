import {shoreline} from './shore.js'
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

export function ocean(scene,region,weather,crossing=false) {
  const waves=noiseMap()
  const surface=mesh(scene,new T.PlaneGeometry(204000,204000,120,120),new T.ShaderMaterial({
    transparent:crossing,
    uniforms:{
      crossing:{value:+crossing},waves:{value:waves}, haze:{value:scene.fog.color}, density:{value:scene.fog.density},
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
      uniform float time,night,sunset,density,tokyo,crossing;
      void main(){
        vec3 eye=normalize(cameraPosition-sea);
        float dist=distance(sea,cameraPosition);
        vec2 p=sea.xz;
        if(crossing>.5&&length(p)>15100.)discard;
        float foam=texture2D(waves,p*.00046+vec2(time*.001,.33)).r;
        vec2 wind=mat2(.8,.6,-.6,.8)*p;
        float swell=texture2D(waves,wind*vec2(.00013,.00053)+time*.0008).g;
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
        float chop=texture2D(waves,wind*vec2(.00061,.0023)+drift*6.+swell*.002).g;
        float current=texture2D(waves,p*vec2(.0000017,.0000032)+.0008*lanes).r;
        float grain=foam*.25+swell*.31+chop*.22+ripple*.22;
        float fresnel=pow(1.-clamp(abs(eye.y),0.,1.),3.7);
        float turbidity=clamp(current*.52+broad*.35+lanes*.13,0.,1.);
        vec3 base=mix(vec3(.009,.074,.126),vec3(.074,.215,.214),turbidity);
        base=mix(base,vec3(.027,.108,.161)*(.82+.56*broad),tokyo);
        vec3 col=base*(.485+.87*grain+.20*lanes);
        vec3 normal=normalize(vec3(.33*(chop-.5),1.,.41*(swell-.5)+.21*(ripple-.5)));
        vec3 reflected=reflect(-eye,normal);
        vec3 sky=mix(vec3(.32,.482,.633),vec3(.42,.39,.385),sunset);
        col=mix(col,sky,fresnel*(.32+.21*lanes+.12*chop));
        float facing=max(0.,dot(normalize(vec3(.88,.23,.25)),reflected));
        float glint=pow(facing,228.);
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
          float lee=exp(-abs(p.x-2.)*.11)*(1.-smoothstep(874.,912.,p.y));
          col*=1.-.34*lee;
          col+=vec3(.052,.064,.074)*smoothstep(.46,.74,chop)*swell;
          float duskTrail=pow(max(0.,dot(reflected,normalize(vec3(.48,.12,-.87)))),65.);
          col+=sunset*vec3(.58,.24,.093)*duskTrail*(.12+.82*smoothstep(.49,.72,grain));
        }
        if(night>.5){
          col=col*vec3(.055,.064,.088);
          float hits=smoothstep(.36,.82,.53*ripple+.36*foam+.31*swell-.09);
          // Project the sightline back to the seawall. The light columns
          // stay under their lamps when the pilot moves off the centreline.
          float x=p.x-(p.y-138.)*eye.x/max(.08,eye.z);
          float pier=floor(x/112.+.5);
          if(tokyo>.5&&eye.z>.08&&pier>=-2.&&pier<=8.&&abs(pier)>=2.&&pier!=5.){
            float spread=.65+max(0.,p.y-138.)*.0016;
            float delta=(x-pier*112.)/spread+(foam-.5)*13.+(swell-.5)*9.;
            float column=exp(-abs(delta)*.148)*exp(-abs(p.y-235.)*.0039);
            float band=texture2D(waves,p*vec2(.0001,.0019)+vec2(.0,time*.00073)).r;
            column*=.25+1.9*smoothstep(.4,.71,band);
            vec3 lamp=mod(pier,3.)==0.?vec3(.52,.74,1.):vec3(1.,.55,.19);
            col+=lamp*column*hits*hits*1.32;
            col+=lamp*exp(-abs(delta)*.032)*column*.10;
            // Faint, discontinuous spill from the terminal between the lamps.
            col+=vec3(.056,.038,.016)*hits*hits*exp(-abs(p.y-138.)*.007);
          }
          if(tokyo>.5){
            float beam=exp(-abs(p.x+(foam-.5)*4.)*.12)*hits*hits*smoothstep(80.,260.,p.y)*(1.-smoothstep(790.,1190.,p.y));
            col+=mix(vec3(.88,.095,.019),vec3(.84,.78,.51),smoothstep(280.,465.,p.y))*beam;
          }
        }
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
  surface.renderOrder=1
  return {
    update(a){surface.position.x=a.x;surface.position.z=-a.s;surface.material.uniforms.time.value=a.time;surface.material.uniforms.density.value=scene.fog.density},
    dispose(){waves.dispose()}
  }
}
