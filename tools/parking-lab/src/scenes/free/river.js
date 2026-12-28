import * as T from 'three'
import {tex} from '../city/geom.js'
import {bankImage} from '../city/waterside.js'

// The two long bridges face south. Project the reflected ray onto the
// nearest bank or abutment, using the village and willow atlas. All views
// share this water surface, including the mirrors and the walking camera.
export function riverMaterial(images){
  const map=tex(bankImage(images),false,2)
  map.wrapS=T.RepeatWrapping
  const m=new T.MeshBasicMaterial({map,side:T.DoubleSide})
  const phase=m.userData.phase={value:0}
  m.onBeforeCompile=s=>{
    s.uniforms.rippleTime=phase
    s.vertexShader='varying vec3 riverRay;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      riverRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    `)
    s.fragmentShader='uniform float rippleTime; varying vec3 riverRay;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      float reach=step(555.,p.y);
      p.y-=mix(334.,788.,reach);
      vec3 ray=normalize(riverRay);
      float t=rippleTime, wave=sin(dot(p,vec2(1.4,7.))+t*1.7+sin(p.x*3.1+t))
        +.59*sin(dot(p,vec2(-3.8,18.))-t*2.3)+.28*sin(dot(p,vec2(6.,32.))+t*4.2);
      float width=72.+6.*cos(p.y*.031);
      float side=max(0.,width-abs(p.x))/max(abs(ray.x),.007);
      float end=max(0.,128.-p.y*sign(ray.z))/max(abs(ray.z),.007);
      float distanceToBank=min(side,end);
      float h=clamp(-ray.y+wave*.012,0.,1.);
      // Two independent projections keep texture derivatives continuous
      // where a reflected ray passes the corner of the two retaining walls.
      float band=reach*2.+step(.0,p.x);
      vec2 uvSide=vec2(.5+(p.y+side*ray.z+wave*.66)/144.,
        .25*(band+clamp(h*side/18.,.018,.98)));
      vec2 uvEnd=vec2(.5+(p.x-end*ray.x+wave*.57)/144.,
        .25*(band+clamp(h*end/18.,.018,.98)));
      float corner=6.+.14*distanceToBank;
      float blend=smoothstep(-corner,corner,side-end);
      vec3 bank=mix(texture2D(map,uvSide).rgb,texture2D(map,uvEnd).rgb,blend);
      // Water already gets the camera-to-surface fog in Three. Attenuate
      // only the additional path from the surface to the reflected bank.
      float contrast=1.-1.55*blend*(1.-blend);
      #if defined(USE_FOG) && defined(FOG_EXP2)
        contrast*=exp(-fogDensity*fogDensity*distanceToBank*
          (2.*length(riverRay)+distanceToBank));
      #endif
      bank=mix(vec3(.46,.55,.61),bank,contrast);
      float edge=smoothstep(4.,16.,abs(p.x))*smoothstep(.0,5.,distanceToBank);
      vec3 water=mix(vec3(.013,.057,.053),bank*vec3(.46,.57,.59),.18+.55*pow(1.-h,4.));
      float pier=abs(p.x);
      float deckShade=1.-smoothstep(3.74,6.08,pier+.051*wave);
      float bankShade=1.-smoothstep(.04,5.65,distanceToBank+.12*wave);
      float rail=1.-smoothstep(.0,.088,abs(fract(p.y/.81+.036*wave)-.5));
      float metal=1.-smoothstep(.0,.76,abs(pier-5.47-.16*wave));
      water*=1.-.42*deckShade-.23*bankShade-.19*metal*(.47+rail*.53);
      diffuseColor.rgb*=(water+.042*smoothstep(1.34,1.84,wave))*(.54+.46*edge);
    `)
  }
  return m
}
