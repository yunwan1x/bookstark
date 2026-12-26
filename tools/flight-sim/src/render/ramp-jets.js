import * as T from 'three'
import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'

// Shared geometry for parked narrowbody, widebody and four-engine freight
// variants. Each variant uses separate cabin, paint and stabilizer materials.
function jetShape(variant){
  const short=variant===0,cargo=variant===2
  const body=surfaceBatch(),fin=surfaceBatch(),cabin=surfaceBatch()
  const white=0xf2f4f4,grey=0xb6bec6,window=0x122031
  function barrel(profile,z,n) {
    const point=([x,h,r],i)=>[x,h+Math.cos(i*2*Math.PI/n)*r,z+Math.sin(i*2*Math.PI/n)*r]
    function normal(j,i){
      const a=profile[Math.max(0,j-1)],b=profile[Math.min(j+1,profile.length-1)]
      const y=Math.cos(i*2*Math.PI/n),z=Math.sin(i*2*Math.PI/n)
      return new T.Vector3(a[2]-b[2]+y*(a[1]-b[1]),(b[0]-a[0])*y,(b[0]-a[0])*z).normalize().toArray()
    }
    for(let j=1;j<profile.length;j++)for(let i=0;i<n;i++) {
      const a=profile[j-1],b=profile[j]
      body.quad(point(a,i),point(a,i+1),point(b,i+1),point(b,i),b[3]??white,undefined,
        [normal(j-1,i),normal(j-1,i+1),normal(j,i+1),normal(j,i)])
    }
  }

  barrel([[0,5,.04],[.28,5.04,.72],[1.05,5.21,1.26],[2.7,5.55,2.05],[5,6.1,2.74],[7,6.3,2.97]],0,24)
  barrel([[48,6.3,2.97],[50,6.5,2.73],[55,7.2,1.93],[60,8,1.1],[63.5,8.05,.36],[64,8,.17,grey]],0,24)
  if(cargo){
    barrel([[7,6.3,2.97],[48,6.3,2.97]],0,24)
    barrel([[2.8,6.6,.12],[5.8,7.55,1.94],[13,7.8,2.22],[19,7.49,1.91],[23,7,.36]],0,16)
  }
  for(const sign of [-1,1]){
    if(!cargo){
      for(let k=0;k<2;k++)for(let i=0;i<12;i++){
        const n=i=>[0,Math.sin(i*Math.PI/12-Math.PI/2),sign*Math.cos(i*Math.PI/12-Math.PI/2)]
        const p=(u,j)=>[7+20.5*(k+u),6.3+2.97*n(j)[1],2.97*n(j)[2]]
        const v=j=>T.MathUtils.clamp(.508+.89*n(j)[1],0,1)
        const a=sign>0?0:1,b=1-a
        cabin.quad(p(a,i),p(b,i),p(b,i+1),p(a,i+1),0xffffff,
          panel('cabin',k?b:a,v(i),k?a:b,v(i+1)),[n(i),n(i),n(i+1),n(i+1)])
      }
    }
    const pane=(x,y,z)=>[x,y+(cargo?1.3:0),sign*z]
    body.quad(pane(1.34,6.68,.025),pane(2.31,6.87,1.48),pane(3.1,7.69,1.31),pane(2.47,7.45,.03),window)
    body.quad(pane(2.46,6.87,1.53),pane(3.89,7.04,2.34),pane(4.41,7.87,2.14),pane(3.24,7.7,1.38),window)
    body.quad(pane(4.03,7.04,2.38),pane(5.29,7.08,2.7),pane(5.8,7.86,2.31),pane(4.54,7.87,2.18),window)
    const a=[21,5,2*sign],b=[32,5.6,18*sign],c=[40.2,6.92,31*sign]
    const d=[42,6.92,31*sign],e=[37.6,5.6,18*sign],f=[36,5,2*sign]
    body.quad(a,b,e,f,grey)
    body.quad(b,c,d,e,grey)
    body.quad(a,b,[32,5.05,18*sign],[21,3.8,2*sign],0xd6dee3)
    body.quad([21,3.8,2*sign],[32,5.05,18*sign],e,f,0x808991)
    body.quad(b,c,d,[32,5.05,18*sign],0xb2bdc2)
    if(!cargo)fin.quad(c,d,[43.5,short?10.7:8.2,sign*32.5],[42.75,short?10.5:8.1,sign*32.5])
    const root=[51.25,7.62,sign],tip=[61.93,8.74,sign*12.8],trailing=[63.61,8.69,sign*12.8]
    const joint=[58.1,7.38,sign],lower=[51.25,7.05,sign],lip=[61.93,8.57,sign*12.8]
    body.quad(root,tip,trailing,joint,0xc8cfd3)
    body.quad(lower,lip,trailing,joint,0x949fa5)
    body.quad(root,tip,lip,lower,0xe3e5e6)
    const tailTop=short?19.56:18.05
    const tail=(t,u)=>{
      const lead=47.3+9.8*t
      return [lead+u*(60.08+.88*t-lead),8.56+(tailTop-8.56)*t,sign*(.48-.37*t)]
    }
    for(let i=0;i<6;i++){
      const lo=i/6,hi=(i+1)/6
      fin.quad(tail(lo,0),tail(lo,1),tail(hi,1),tail(hi,0),white,
        [.36*lo,lo,.94+.06*lo,lo,.94+.06*hi,hi,.36*hi,hi])
      body.quad(tail(lo,0),tail(hi,0),tail(hi,.025),tail(lo,.025),grey)
    }
    for(let i=0;i<(cargo?2:1);i++){
      const x0=i?28:21.7,h0=3+i*.86,z0=sign*(10.27+9.45*i),sc=cargo?.84:1
      const rings=[[1.47,0,0x34383d],[1.36,1.2,0x171c25],[.19,1.38,0x3a444c],
        [.01,1.51,0x889097],[.04,1.68,0xb6babe],[.42,1.78,white],[2.4,1.84,white],
        [4.87,1.65,white],[5.31,1.34,0x95969b],[5.13,1.13,0x1a2026],[4.61,1,0x23282b],
        [6.42,.87,0x686966],[6.47,.58,0x151c21],[7.02,.14,0x302b2a]]
      barrel(rings.map(([x,r,tint])=>[x0+x*sc,h0,r*sc,tint]),z0,18)
      body.quad([x0+1,h0+1,z0],[x0+5,h0+2.3,z0],[x0+9,h0+2.1,z0],[x0+4,h0+.21,z0],grey)
    }
    const axles=short?[32,33.3]:[31,32.45,33.9]
    for(const u of [8,...axles]){
      const z=(u===8?.36:5.38)*sign,r=u===8?.54:.72
      if(u===8)body.quad([u-.16,r,z],[u+.16,r,z],[u+.34,3.7,z],[u,3.7,z],0x525658)
      else if(u===32.45||u===32){
        body.quad([31,.74,z],[34,.74,z],[34,1.02,z],[31,1.02,z],0x3c4146)
        body.quad([u-.27,.8,z],[u+.26,.8,z],[u+.72,4.72,z],[u+.2,4.72,z],0x4d5050)
        body.quad([u,1.41,z],[u+.17,1.41,z],[30,4.22,z*.6],[29.65,4.22,z*.6],0x6c7377)
      }
      const q=(i,radius,offset)=>[u+Math.cos(i*Math.PI/6)*radius,r+Math.sin(i*Math.PI/6)*radius,z+offset*sign]
      for(let i=0;i<12;i++){
        body.quad(q(i,r,-.31),q(i,r,.31),q(i+1,r,.31),q(i+1,r,-.31),0x202023)
        body.quad(q(i,r,.31),q(i,r*.5,.31),q(i+1,r*.5,.31),q(i+1,r,.31),0x15191e)
        body.quad(q(i,r*.5,.31),q(i,0,.31),q(i+1,0,.31),q(i+1,r*.5,.31),0x8e9491)
      }
    }
  }
  fin.quad([60,8.6,-.48],[60.9,18.1,-.11],[60.9,18.1,.11],[60,8.6,.48])
  return [body.geometry(),fin.geometry(),...(cargo?[]:[cabin.geometry()])]
}

export function parkedAircraft(root,planes,materials) {
  const transform=new T.Object3D()
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.31,metalness:.13,side:T.DoubleSide})
  const tail=cladding(materials.tails,.31,.19)
  tail.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 tile;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv=tile+.008+uv*.484;`)
  }
  const windows=cladding(materials.operations,.33,.12)
  windows.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 cabinPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncabinPos=position.xy;')
    shader.fragmentShader='varying vec2 cabinPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float windowMask=1.-smoothstep(.08,.31,diffuseColor.g);
      float band=smoothstep(4.68,5.87,cabinPos.y)*(1.-smoothstep(7.96,8.91,cabinPos.y));
      band*=smoothstep(7.,7.74,cabinPos.x)*(1.-smoothstep(47.26,48.,cabinPos.x));
      diffuseColor.rgb=mix(vec3(.888,.905,.905),diffuseColor.rgb,band*(.28+.72*windowMask));`)
  }
  for(let variant=0;variant<3;variant++){
    const flight=planes.filter(p=>p[5]===variant)
    if(!flight.length)continue
    jetShape(variant).forEach((geometry,index)=>{
      const batch=new T.InstancedMesh(geometry,[paint,tail,windows][index],flight.length)
      const tiles=[]
      flight.forEach(([x,z,yaw,scale,mark],i)=>{
        transform.position.set(x,0,z)
        transform.rotation.y=yaw
        transform.scale.set(scale*(variant===0?.93:1),scale,scale*(variant===0?.89:1))
        transform.updateMatrix()
        batch.setMatrixAt(i,transform.matrix)
        if(index===1)tiles.push((mark%2)/2,Math.floor(mark/2)/2)
      })
      if(index===1)geometry.setAttribute('tile',new T.InstancedBufferAttribute(new Float32Array(tiles),2))
      root.add(structural(batch))
    })
  }
}
