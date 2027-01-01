import * as T from 'three'
import {group,mesh,box} from './primitives.js'
import {weld} from './airframe-geometry.js'
import {rounded} from './interior-materials.js'
import {mat,attach,base} from './deck-parts.js'

// Local coordinates on the existing flight station. Keep the edge of every
// shroud outside the active display and reuse the current ray targets.
export function displayFrames(parent,layout,wide){
  const trim=group(parent)
  trim.userData.model='a380'
  const rail=mat(0x485762,.49,.38),inset=mat(0x0c131a,.76,.06,'rubber')
  const edge=mat(0x74828a,.42,.48),satin=mat(0x293645,.56,.18)
  const r=wide?.69:1
  function screw(x,y,angle){
    mesh(trim,new T.CylinderGeometry(1.27*r,1.62*r,.51,10),edge,x,y,1.3).rotation.x=Math.PI/2
    box(trim,inset,x,y,1.58,1.9*r,.49*r,.09).rotation.z=angle
  }
  const z=wide?0:62
  trim.position.z=z
  trim.scale.setScalar(1-z/base)
  for(const [px,py,w,h] of layout){
    const u=px-836+w/2,v=470.5-py-h/2
    for(const sign of [-1,1]){
      const x=u+(w*.5+2*r)*sign,y=v+(h*.5+2*r)*sign
      mesh(trim,rounded(3.4*r,h+3*r,3,.51),satin,x,v,-.36)
      mesh(trim,rounded(w+7.4*r,3.68*r,3.7,.62),rail,u,y,-.42)
      box(trim,inset,x-sign*1.32*r,v,1.09,.66*r,h+1.9*r,.45)
      box(trim,inset,u,y-sign*1.19*r,1.28,w+1.75*r,1.16*r,.53)
      box(trim,edge,u,y+1.44*r,1.36,w+6*r,.34*r,.22)
      for(const d of [-1,1])screw(u+d*(w/2-2*r),y,px+.71*sign*d)
    }
    const top=v+h/2+4.32*r
    for(let j=-7;j<=7;j++)box(trim,inset,u+j*5.58*r,top,.24,3.71*r,1.18*r,.13)
  }
  weld(trim)
  const band=attach(parent,wide?835:1314,wide?409:561,wide?-8:39,wide?1:1.5)
  band.userData.model='a380'
  mesh(band,rounded(462,6.6,7,2.1),inset)
  mesh(band,rounded(454,.74,1,.31),rail,0,-1,3.53)
  for(let j=-6;j<=6;j++)box(band,satin,33*j,.89,3.61,28.4,.96,.18)
  weld(band)
}

// A low-intensity reflection of the current display is projected only into
// the transparent windscreen apertures. Leave the depth pre-pass unchanged.
export function windscreen(root,cover,gauges,wide){
  const levels=new T.Vector3()
  const film=mesh(root,cover.geometry,new T.ShaderMaterial({
    depthWrite:false,transparent:true,toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{lining:{value:cover.material.map},screens:{value:gauges.map},levels:{value:levels},
      airbus:root.userData.airbus,deckSun:root.userData.deckSun},
    vertexShader:`varying vec2 p;
      void main(){
        p=uv;
        // Extend only the two outside columns, on the same projected
        // sheet. The roof warp and pixel registration of the PFD stay put.
        vec3 place=position;
        float extension=.42*(step(.999,uv.x)-step(uv.x,.001));
        p.x+=extension;
        place.x+=extension*1672.*(1.-position.z/${base.toFixed(1)});
        gl_Position=projectionMatrix*modelViewMatrix*vec4(place,1.);
      }`,
    fragmentShader:`varying vec2 p;
      uniform sampler2D lining,screens;
      uniform vec3 levels;
      uniform float airbus;
      uniform vec2 deckSun;
      void main(){
        // Outside the lining, the real window reveals clip the glass by depth.
        if(texture2D(lining,p).a>.45&&p.x>=0.&&p.x<=1.)discard;
        vec2 uv=vec2(p.x,1.-p.y);
        vec2 ghost=vec2(${wide?'(uv.x-.252)*2.27':'(uv.x-.281)*1.69'},
          ${wide?'(uv.y-.249)*8.4':'(uv.y-.269)*6.1'}+.16*uv.x);
        vec3 display=vec3(0.);
        if(all(greaterThan(ghost,vec2(0.)))&&all(lessThan(ghost,vec2(1.)))){
          // The 1065-unit atlas follows PFD, ND and two system screens.
          float level=ghost.x<231./1065.?levels.x:ghost.x<535./1065.?levels.y:levels.z;
          display=texture2D(screens,ghost,1.75).rgb*level;
        }
        float t=uv.x+.28*uv.y;
        float edge=smoothstep(.28,.48,abs(t-.57));
        float grazing=.022+.045*edge+.025*(1.-smoothstep(.02,.19,uv.y));
        float bloom=min(.064,dot(display,vec3(.042,.091,.063)));
        float side=clamp(deckSun.x,-.6,.6)*(2.*smoothstep(.08,.92,uv.x)-1.);
        vec3 glass=mix(vec3(.041,.085,.116),vec3(.37,.49,.64),edge);
        glass*=mix(vec3(1.,.94,.84),vec3(.93,1.,1.),airbus);
        glass*=1.+side*mix(vec3(.58,.8,1.),vec3(1.,.67,.33),deckSun.y);
        gl_FragColor=vec4(mix(glass,display,bloom/(grazing+bloom)),grazing+bloom);
        #include <colorspace_fragment>
      }`
  }))
  film.name='Flight deck laminated glass'
  film.renderOrder=1
  return a=>{
    const s=a.system,d=s.instruments
    levels.set(d.dimPfd,d.dimNd,d.dimSys).multiplyScalar(s.bus?s.lamps:0)
  }
}
