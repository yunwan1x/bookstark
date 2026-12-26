import * as T from 'three'
import {point,flat} from './geom.js'

// Radial contact, a wheel path and the dark join at a wall all use the
// same falloff. XY are distances from the centre in units of the radius.
const radial=[-1,-1,1,-1,1,1,-1,1]
const path=[-1,0,1,0,1,0,-1,0]
const edge=[0,0,1,0,1,0,0,0]
export function shade(b,a,c,d,e,strength,uv=radial,tint=0x171a20){
  b.quad('lineShade',a,c,d,e,tint,uv)
  const layer=b.parts.get('lineShade')
  const opacity=layer.level??=[]
  opacity.push(strength,strength,strength,strength)
}
export function seam(b,s,t,x,width,y,amount){
  const at=(u,d)=>point(u,flat(x,u)+d,y)
  shade(b,at(s,0),at(s,width),at(t,width),at(t,0),amount,edge)
}
export function wheelPath(b,s,t,x){
  const at=(u,d)=>point(u,flat(x,u)+d+.055*Math.sin(u*.091),.003)
  shade(b,at(s,-.45),at(s,.45),at(t,.45),at(t,-.45),.145,path,0x181b20)
}
export function shadeMaterial(){
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.66,polygonOffsetUnits:-1})
  material.onBeforeCompile=shader=>{
    const varying='varying vec3 penumbra;\n'
    shader.vertexShader=varying+'attribute float level;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\npenumbra=vec3(uv,level);')
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float shade=max(0.,1.-dot(penumbra.xy,penumbra.xy));
      diffuseColor.a*=penumbra.z*shade*shade;
    `)
  }
  return material
}
