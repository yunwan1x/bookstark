import {serviceRoad,serviceCrossings,tugLights} from '../sim/service-road.js'
import {obstacle,parkedObstacles} from './ground-obstacles.js'
import {servicePanels,decal} from './service-panels.js'
import * as T from 'three'
import {boxes,mesh,attenuateGlow} from './primitives.js'
import {canvas} from './terrain.js'

import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'
import {apronEnd,stands as passengerStands} from '../sim/taxiways.js'
import {groundFleet} from './ground-fleet.js'

import {parkedAircraft} from './ramp-jets.js'

// Use just the painted top surface. Subpixel vertical box faces at acute
// viewing angles can leak through the depth buffer as a row of bright dots.
export function standPaint(root,paint){
  const parts=[]
  for(const [x,y,z,w,h,d,tint,turn=0] of paint){
    const nx=Math.ceil(w/15),nz=Math.ceil(d/15)
    const c=Math.cos(turn),s=Math.sin(turn)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const u=w*((i+.5)/nx-.5),v=d*((j+.5)/nz-.5)
      parts.push([x+c*u+s*v,y+h*.5,z-s*u+c*v,w/nx,1,d/nz,tint,turn])
    }
  }
  const stripes=boxes(root,new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetUnits:-6,
    polygonOffsetFactor:-.42}),parts,new T.PlaneGeometry().rotateX(-Math.PI/2))
  stripes.name='Stand markings'
  return stripes
}

// Baked contact shading and pools of apron light are cheap even without shadow maps.
export function pools(root,items,glow=false) {
  if(!items.length)return
  const c=canvas(96,96),ctx=c.getContext('2d')
  const grad=ctx.createRadialGradient(48,48,0,48,48,48)
  grad.addColorStop(0,'#fff')
  grad.addColorStop(.46,glow?'#ffffff65':'#ffffffbd')
  grad.addColorStop(1,'#ffffff00')
  ctx.fillStyle=grad
  ctx.fillRect(0,0,96,96)
  const material=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),color:glow?0xffd295:0x0a131a,
    transparent:true,blending:glow?T.AdditiveBlending:T.NormalBlending,opacity:glow?.39:.79,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-8})
  if(glow)material.onBeforeCompile=attenuateGlow
  const batch=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),material,items.length)
  const obj=new T.Object3D()
  items.forEach(([x,z,w,d,yaw=0,h=.011],i)=>{
    obj.position.set(x,h,z)
    obj.scale.set(w,1,d)
    obj.rotation.y=yaw
    obj.updateMatrix()
    batch.setMatrixAt(i,obj.matrix)
  })
  root.add(batch)
}

// The camera follows the player's aircraft, so the directional shadow camera
// typically covers none of the terminal. Project the large fixed silhouettes
// once on the apron using the same sun vector as the aircraft shadow.
export function apronShadow(root,region,side,dusk) {
  if(dusk)return null
  const c=canvas(768,3072),ctx=c.getContext('2d')
  const extent=region.length-120,width=750
  const lamp=root.children.find(p=>p.isDirectionalLight)
  const sun=lamp?.userData.offset??new T.Vector3(74,112,-48)
  ctx.scale(c.width/width,c.height/extent)
  ctx.translate(width/2-side*530,region.length-60)
  ctx.lineJoin=ctx.lineCap='round'
  function line(a,b,diameter) {
    ctx.beginPath()
    ctx.moveTo(a[0]-a[1]*sun.x/sun.y,a[2]-a[1]*sun.z/sun.y)
    ctx.lineTo(b[0]-b[1]*sun.x/sun.y,b[2]-b[1]*sun.z/sun.y)
    ctx.lineWidth=diameter
    ctx.stroke()
  }
  function quad(...points) {
    ctx.beginPath()
    for(const [x,y,z] of points)ctx.lineTo(x-y*sun.x/sun.y,z-y*sun.z/sun.y)
    ctx.closePath()
    ctx.fill()
  }
  function objects(parts) {
    for(const [x,h,z,w,t,l,,angle=0] of parts) {
      if(w*l*t<1.25)continue
      const co=Math.cos(angle),si=Math.sin(angle)
      const point=(u,v)=>[x+u*w*co+v*l*si,h+t/2,z-u*w*si+v*l*co]
      quad(point(-.5,-.5),point(-.5,.5),point(.5,.5),point(.5,-.5))
      // A roof-only projection detaches at the corners of wide workshops.
      if(t>1&&h-t/2<.1&&Math.min(w,l)>8){
        for(const k of [-.5,.5]){
          for(const [a,b] of [[point(k,-.5),point(k,.5)],[point(-.5,k),point(.5,k)]])
            quad(a,b,[b[0],0,b[2]],[a[0],0,a[2]])
        }
      }else if(t>1)line([x,0,z],[x,h+t/2,z],Math.min(l,w))
    }
  }
  function tracks(x,z,angle,span){
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(-angle)
    ctx.strokeStyle='rgba(23,21,19,.18)'
    for(const k of [-1,0,1]){
      ctx.beginPath()
      ctx.moveTo(k?32:8,k*5.38*span)
      ctx.bezierCurveTo(79,k*5.38*span,105,k*5.38*span,116,k*6.4*span-7)
      ctx.lineWidth=k?1.82:.73
      ctx.stroke()
    }
    ctx.restore()
  }
  function finish() {
    const texture=new T.CanvasTexture(c)
    texture.anisotropy=4
    const mat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetUnits:-8,polygonOffsetFactor:-1,opacity:.73})
    const object=mesh(root,new T.PlaneGeometry(width,extent),mat,side*530,.019,-region.length/2)
    object.rotation.x=-Math.PI/2
  }
  return {quad,objects,line,finish,tracks}
}

export function gateEquipment(root,rand,dusk,shadow,region,side,materials) {
  const stands=[],traffic=[],lit=[],paint=[],shade=[]
  // The upper 32 atlas cells remain reserved for the individual gate
  // numbers. The other half holds stencils on the concrete.
  const stencils=surfaceBatch()
  function stencil(id,text,ink,base){
    const x=id%8*128,y=(4+Math.floor(id/8))*64
    ctx.fillStyle=base
    ctx.fillRect(x,y,128,64)
    ctx.font='bold 42px sans-serif'
    ctx.fillStyle=ink
    ctx.textAlign='center'
    ctx.fillText(text,x+64,y+47,110)
    return [(x+3)/1024,1-(y+61)/512,(x+125)/1024,1-(y+61)/512,
      (x+125)/1024,1-(y+3)/512,(x+3)/1024,1-(y+3)/512]
  }
  const white=0xd7dce1,shaft=0x687479,dark=0x283d4a
  const details=surfaceBatch()
  const fleet=groundFleet(root,materials,traffic,lit,shade,dusk,details)
  const collars=surfaceBatch(),bridges=surfaceBatch(),signs=surfaceBatch(),labels=canvas(1024,512),ctx=labels.getContext('2d')
  let gateNo=0
  const limits=['A320','B737','A330','B777','B747'].map((name,i)=>stencil(i,name,'#f2bd35','#373a38'))
  const liveries=[0,1,2,3]
  function gate(x,z,angle,occupied) {
    const co=Math.cos(angle),si=Math.sin(angle)
    const location=(u,v)=>[x+u*co+v*si,z-u*si+v*co]
    function add(array,u,h,v,w,d,l,color,rotate=0) {
      const [px,pz]=location(u,v)
      array.push([px,h,pz,w,d,l,color,angle+rotate])
    }
    const part=(...v)=>add(traffic,...v)
    const mark=(u,v,w,d,color)=>add(paint,u,.012,v,w,.012,d,color)
    const shadeAt=(u,v,w,d)=>shade.push([...location(u,v),w,d,angle])
    shadow?.tracks(...location(27,0),angle,.91)
    // Rotunda, a glazed fixed bridge and telescoping movable section.
    const gateIndex=gateNo++
    const variant=!occupied?-1:gateIndex%9===5?2:rand()>.39?1:0
    const scale=!occupied?1:variant===0?.66+rand()*.087:.91+rand()*.13
    const longitudinal=scale*(variant===0?.93:1),span=scale*(variant===0?.89:1)
    function tunnel(u,y,v,length,height,width,turn){
      part(u,y,v,length,height,width,white,turn)
      obstacle(root,'jetway',...location(u,v),length,width+.32,y+height/2+.07,y-height/2-.11,angle+turn)
      part(u,y-height/2,v,length,.22,width+.32,shaft,turn)
      part(u,y+height/2,v,length,.13,width+.24,0xacabaa,turn)
      const point=(a,b,d)=>{
        const [px,pz]=location(u+a*Math.cos(turn)+d*Math.sin(turn),v-a*Math.sin(turn)+d*Math.cos(turn))
        return [px,y+b,pz]
      }
      const n=Math.ceil(length/8)
      for(const sign of [-1,1])for(let i=0;i<n;i++){
        const left=(i/n-.5)*length,right=left+length/n,h=height/2,d=(width/2+.038)*sign
        bridges.quad(point(left,-h,d),point(right,-h,d),point(right,h,d),point(left,h,d),0xffffff,panel('bridge'))
      }
    }
    tunnel(10,6.15,-12.7,20,4.23,4.6,0)
    // Mullions, drip rails and underfloor service pipes have physical depth.
    for(const k of [-1,1]){
      for(const h of [4.09,4.94,7.53,8.21])
        part(10,h,-12.7+2.38*k,19.88,.068,.157,h<5?shaft:0xced4d7)
      for(let j=1;j<8;j++)part(j*20/9,6.15,-12.7+2.393*k,.124,4.267,.163,0x718492)
      for(const d of [.92,1.76])part(10,3.736,-12.7+d*k,19.887,.168,.195,0x475260)
    }
    // The bridge pivots on a round bearing with a ribbed metal sleeve.
    const turnPoint=(theta,y,r)=>{
      const [px,pz]=location(20+r*Math.cos(theta),-12.7+r*Math.sin(theta))
      return [px,y,pz]
    }
    function drum(low,high,r,R,tint,staves=false){
      for(let j=0;j<20;j++){
        const a=Math.PI*j/10,b=Math.PI*(j+1)/10
        details.quad(turnPoint(a,low,r),turnPoint(a,high,R),turnPoint(b,high,R),turnPoint(b,low,r),
          tint,decal(15))
        if(staves)details.quad(turnPoint(a,low,r+.018),turnPoint(a,high,R+.018),
          turnPoint(a+.018,high,R+.018),turnPoint(a+.018,low,r+.018),shaft,decal(15))
      }
    }
    root.userData.barriers?.push([...location(20,-12.7),1.83,1.83])
    obstacle(root,'jetway',...location(20,-12.7),3.66,3.66,3.48)
    obstacle(root,'jetway',...location(20,-12.7),5.82,5.82,8.54,3.48)
    part(20,4.16,-12.7,2.27,8.32,2.27,shaft)
    drum(0,.28,2.05,2.05,0x565b61)
    drum(.28,3.48,1.83,1.83,0x848c8e,true)
    drum(3.48,3.91,1.83,2.91,0x53626b)
    drum(3.91,4.14,2.91,2.91,0x313942)
    drum(4.14,8.28,2.815,2.815,0xcbd2d7,true)
    drum(8.28,8.46,2.916,2.916,shaft)
    drum(8.46,8.54,2.916,0,0xaeafb1)
    for(const h of [.8,3.42,4.34,5.66,7.47,8.13]){
      const r=h<4?1.854:2.845
      drum(h,h+.051,r,r,0x475661)
    }
    shadow?.line?.(turnPoint(0,0,0),turnPoint(0,8.54,0),5.64)
    shadeAt(20,-12.7,6.5,6.5)
    for(const sign of [-1,1]){
      part(20+1.81*sign,.81,-12.7,.225,1.62,.225,0xd0a539)
      for(const y of [.45,.99,1.44])part(20+1.81*sign,y,-12.7,.237,.22,.236,0x383b40)
    }
    // The front door is 8.14 m behind the nose on the base mesh. The
    // telescopic passage changes slope, length and angle for each aircraft.
    const docking=occupied&&variant!==2
    const tip=docking?27+8.14*longitudinal:28.65,end=docking?-2.97*span-3.012:-9.53
    const cabinHeight=docking?6.47*scale:5.63
    const dx=tip-20,dz=end+12.7,length=Math.hypot(dx,dz)
    const edge=(t,y,d)=>{
      const [px,pz]=location(20+dx*t-dz*d/length,-12.7+dz*t+dx*d/length)
      return [px,6+(cabinHeight-6)*t+y,pz]
    }
    for(let j=0;j<3;j++){
      const l=j/3,r=l+1/3,h=1.72-j*.09,w=1.96-j*.105
      const [x,y,z]=edge((l+r)/2,0,0)
      obstacle(root,'jetway',x,z,length/3,2*w,y+h,y-h,angle-Math.atan2(dz,dx))
      for(const s of [-1,1]){
        bridges.quad(edge(l,-h,s*w),edge(r,-h,s*w),edge(r,h,s*w),edge(l,h,s*w),white,panel('bridge'))
        bridges.quad(edge(l,s*h,-w),edge(r,s*h,-w),edge(r,s*h,w),edge(l,s*h,w),s>0?white:shaft,panel('roof'))
      }
      // Raised tracks ride on the outside of the next narrower segment.
      for(const k of [-1,1]){
        for(const y of [-h+.08,h-.084]){
          const z=k*(w+.066)
          details.quad(edge(l,y-.084,z),edge(r,y-.084,z),edge(r,y+.084,z),edge(l,y+.084,z),
            0x687b89,decal(15))
          details.quad(edge(l,y+.084,z),edge(r,y+.084,z),edge(r,y+.084,k*w),edge(l,y+.084,k*w),
            0xb5c1c4,decal(15))
        }
        if(j){
          for(const off of [.014,.029]){
            const [u,height,v]=edge(l+off,0,k*(w+.012))
            traffic.push([u,height,v,.067,2*h,.07,off<.02?0x202832:0x8a9da9,angle-Math.atan2(dz,dx)])
          }
        }
        const z=k*(w-.34)
        details.quad(edge(l,h+.008,z),edge(r,h+.008,z),edge(r,h+.008,z-.12*k),edge(l,h+.008,z-.12*k),
          0x707879,decal(15))
        for(const t of [.04,.11,.19,.26]){
          const [u,height,v]=edge(l+t,h+.031,z)
          traffic.push([u,height,v,.07,.056,.42,0x8e9a9e,angle-Math.atan2(dz,dx)])
        }
      }
      const [px,py,pz]=edge(l,0,0)
      traffic.push([px,py,pz,.153,2*h+.13,2*w+.13,shaft,angle-Math.atan2(dz,dx)])
    }
    shadow?.quad(edge(0,1.7,-2),edge(1,1.7,-2),edge(1,1.7,2),edge(0,1.7,2))
    for(const k of [-1,1]){
      root.userData.barriers?.push([...location(tip-1,end+k*1.3),1,.48])
      const lift=(u,h,v,w,d,l,tint)=>part(tip-1+u,h,end+k*1.3+v,w,d,l,tint)
      const cap=cabinHeight-1.63
      obstacle(root,'jetway',...location(tip-1,end+k*1.3),2,.96,cap,0,angle)
      lift(0,(cap+1.15)/2,0,.324,cap-1.15,.32,0x98a8af)
      lift(0,cap-.724,0,.514,1.458,.503,shaft)
      lift(0,cap-1.44,0,.587,.185,.578,0x39444e)
      lift(0,cap-.062,0,.918,.228,.704,0x475666)
      lift(0,1.115,0,1.746,.435,.734,0xd9ac37)
      lift(0,1.36,0,.678,.138,.612,0x414c55)
      lift(.289,(cap+1.21)/2,.132,.081,cap-1.21,.091,0x192832)
      lift(.38,1.73,.132,.114,.864,.148,0x626765)
      const warning=(u,h)=>{
        const [px,pz]=location(tip-1+u,end+k*1.68)
        return [px,h,pz]
      }
      details.quad(warning(-.761,.945),warning(.761,.945),warning(.761,1.242),warning(-.761,1.242),0xffffff,decal(12,false,1.522/.297))
      for(const u of [-1.46,-.54])fleet.wheel(...location(tip+u,end+k*1.3),angle,.44)
    }
    part(tip-1,1.136,end,.65,.34,2.76,shaft)
    part(tip,cabinHeight,end,3.29,3.34,2.56,0xb9c1c4)
    part(tip,cabinHeight+1.66,end,3.47,.132,2.793,shaft)
    part(tip,cabinHeight-1.609,end,3.47,.185,2.802,0x525b5f)
    for(const k of [-1,1]){
      const wall=(v,y)=>{
        const [px,pz]=location(tip+k*1.659,end+v)
        return [px,cabinHeight+y,pz]
      }
      details.quad(wall(-1.14,.02),wall(1.102,.02),wall(1.102,1.296),wall(-1.14,1.296),0xffffff,decal(6))
      details.quad(wall(-1.202,-1.37),wall(1.202,-1.37),wall(1.202,-.113),wall(-1.202,-.113),0xffffff,decal(2,k>0))
      part(tip+k*1.697,cabinHeight-.032,end,.096,.094,2.413,shaft)
      part(tip+k*1.565,cabinHeight+1.822,end+.965,.196,.271,.196,0xe98a36)
      part(tip+k*1.572,cabinHeight-1.48,end,.096,.09,2.563,0xe3ac3c)
    }
    const pleats=docking?11:8
    const reach=docking?3.01:2.4
    obstacle(root,'jetway',...location(tip,end+(reach-1.4)/2),3.47,reach+1.4,cabinHeight+1.73,cabinHeight-1.7,angle)
    for(let j=0;j<pleats;j++){
      const z=end+1.327+j*.143
      part(tip,cabinHeight,z,3.088,3.224,.146,0x444951)
      part(tip,cabinHeight,z,3.248,3.31,.059,0x899199)
    }
    if(docking){
      // Taper the rubber cuff to the actual four fuselage facets around
      // the front door. The rim matches the 24-sided cabin mesh.
      const rim=(k,sign,outer)=>{
        const t=k*Math.PI/12
        const u=sign*(outer?1.46:1.11*longitudinal)
        const v=outer?end+2.812:-2.97*span*Math.cos(t)+.008
        const y=outer?cabinHeight+.815*k:scale*(6.3+2.97*Math.sin(t))
        const [px,pz]=location(tip+u,v)
        return [px,y,pz]
      }
      for(const sign of [-1,1]){
        for(let k=-2;k<2;k++)
          collars.quad(rim(k,sign,true),rim(k+1,sign,true),rim(k+1,sign,false),rim(k,sign,false),0x383b40)
        const k=2*sign
        collars.quad(rim(k,-1,true),rim(k,1,true),rim(k,1,false),rim(k,-1,false),0x525559)
      }
    }
    const col=gateIndex%8,row=Math.floor(gateIndex/8)
    ctx.fillStyle='#1a1a19'
    ctx.fillRect(col*128,row*64,128,64)
    ctx.fillStyle='#fbc646'
    ctx.fillRect(col*128+5,row*64+4,118,56)
    ctx.fillStyle='#241e15'
    ctx.font='bold 52px sans-serif'
    ctx.textAlign='center'
    ctx.fillText(String(11+gateIndex),col*128+64,row*64+50)
    part(20,9.45,-12.7,3.59,1.85,3.52,dark)
    const signPoint=(u,y,v)=>{const [px,pz]=location(20+u,-12.7+v);return [px,y,pz]}
    const u=col/8,v=1-(row+1)/8
    for(const sign of [-1,1]){
      const a=1.86*sign
      for(const [l,r] of [[[a,a],[a,-a]],[[-a,a],[a,a]]]){
        signs.quad(signPoint(l[0],8.54,l[1]),signPoint(r[0],8.54,r[1]),
          signPoint(r[0],10.36,r[1]),signPoint(l[0],10.36,l[1]),0xffffff,[u,v,u+.125,v,u+.125,v+.125,u,v+.125])
      }
    }
    shadeAt(14,-12,32,11)
    shadeAt(30,-7,16,9)
    mark(74,0,98,.34,0xe4b321)
    mark(27,0,.18,9,0xf9da7c)
    for(const side of [-1,1])mark(65,side*34,79,.28,0xc85841)
    for(const sign of [-1,1]){
      mark(76,sign*33,83,.16,0xd9ddd2)
      for(let i=0;i<6;i++)mark(45+i*11,sign*31.7,6,.3,0xe0dfd5)
      mark(116,sign*23,.25,21,0xd9ddd2)
      mark(48,sign*17,20,.15,0xeee2aa)
      mark(43,sign*24,.18,13,0xefdfbd)
    }
    for(let j=0;j<5;j++){
      const u=32.36+j*1.12
      mark(u,0,.218,5-j*.31,0xedc260)
      const corner=(a,b)=>{
        const [px,pz]=location(u+a,3.93+b)
        return [px,.031,pz]
      }
      stencils.quad(corner(.458,1.185),corner(.458,-1.185),corner(-.458,-1.185),corner(-.458,1.185),
        0xffffff,limits[j])
    }
    // Red diagonal keep-clear zone under the moving jetway head.
    for(let j=0;j<8;j++)add(paint,28+j*1.52,.014,-10.24,.145,.017,7.51,0xb7523e,-.48)
    for(const k of [-1,1])mark(33.35,-10.24+k*3.36,14.36,.157,0xb7523e)
    for(const k of [-1,1])mark(33.35+k*7.17,-10.24,.16,6.94,0xb7523e)
    if(occupied){
      const previous=stands[stands.length-1]?.[4]
      const candidates=liveries.filter(c=>c!==previous)
      stands.push([...location(27,0),angle,scale,candidates[Math.floor(rand()*candidates.length)],variant])
      for(const [u,v,d] of [[8,0,1.32],[32,-5.38,2.29],[32,5.38,2.29],[25,10.27,3.1],[25,-10.27,3.1]]){
        root.userData.barriers?.push([...location(27+u*longitudinal,v*span),d*scale,d*scale])
      }
      shadeAt(27+32*longitudinal,0,79*longitudinal,17*span)
      shadeAt(27+34*longitudinal,0,63*longitudinal,8*span)
      shadeAt(27+31*longitudinal,0,22*longitudinal,58*span)
      for(const sign of [-1,1]){
        shadeAt(27+32.6*longitudinal,5.4*sign*span,11,7)
        shadeAt(27+25*longitudinal,10.27*sign*span,11,6)
      }
      if(variant===2)for(const sign of [-1,1]){
        const u=27+30.5*longitudinal,v=sign*19.72*span
        root.userData.barriers?.push([...location(u,v),3.4*scale,1.7*scale])
        shadeAt(u,v,10,6)
      }
      shadeAt(27+8*longitudinal,0,7,4)
      // Contact shadows under each axle remain narrow even at noon.
      for(const k of [-1,1]){
        for(const u of variant===0?[32,33.44]:[31,32.45,33.9])
          shadeAt(27+u*longitudinal,k*5.38*span,2.73*longitudinal,2.89*span)
        shadeAt(27+8*longitudinal,k*.356*span,1.59*longitudinal,.983*span)
        const at=27+(8+.478*k)*longitudinal
        part(at,.106*scale,0,.299*longitudinal,.208*scale,1.32*span,0xe49c19)
        part(at,.205*scale,0,.181*longitudinal,.046*scale,1.298*span,0xe8b521)
      }
      // A staged baggage train sits parallel to the service boundary.
      // The couplings line up with the tug and stay clear of the engines.
      if(variant===1&&gateIndex%2===0){
        const lane=27.67
        fleet.vehicle(...location(25,lane),angle,'tug',0xd6a435)
        for(let j=0;j<3;j++)fleet.vehicle(...location(29.63+3.87*j,lane),angle,'cart')
      }
      for(const k of [-1,1])for(const [u,v] of [[39,7.16],[46.7,12.64]]){
        const foot=(a,r,y)=>{
          const [px,pz]=location(27+(u-27)*longitudinal+r*Math.cos(a),k*v*span+r*Math.sin(a))
          return [px,y,pz]
        }
        for(const [r,R,y,Y,tint] of [[.191,.124,.041,.319,0xe76826],[.124,.085,.319,.482,0xece8de],
          [.085,.033,.482,.719,0xe0601e]])
          for(let i=0;i<8;i++){
            const a=i*Math.PI/4,b=(i+1)*Math.PI/4
            details.quad(foot(a,r,y),foot(a,R,Y),foot(b,R,Y),foot(b,r,y),tint,decal(15))
          }
        part(27+(u-27)*longitudinal,.046,k*v*span,.484,.066,.484,0x353b41)
        shadeAt(27+(u-27)*longitudinal,k*v*span,1.21,.81)
      }
      const jet=(u,h,v)=>{
        const [x,z]=location(27+u*longitudinal,v*span)
        return [x,h*scale,z]
      }
      shadow?.line(jet(3,6,0),jet(60,7,0),6.4*scale)
      shadow?.line(jet(53,8,0),jet(59,18,0),4.4*scale)
      for(const sign of [-1,1]){
        shadow?.line(jet(22,3,10.27*sign),jet(27.8,3,10.27*sign),3.55*scale)
        if(variant===2)shadow?.line(jet(28,3.86,19.72*sign),jet(33.4,3.86,19.72*sign),3.12*scale)
        shadow?.quad(jet(21,5,0),jet(40,7,31*sign),jet(42,7,31*sign),jet(36,5,0))
        shadow?.quad(jet(51,7,0),jet(60,10,11*sign),jet(62,10,11*sign),jet(58,7,0))
      }
    }
    if(occupied||gateIndex%4===2){
      const type=['bus','truck','tanker','tug'][gateIndex%4]
      const serviceX=37+rand()*10,serviceZ=21+5*rand()
      const tanker=type==='tanker'&&occupied
      // The outboard nacelle of the freighter occupies the twinjet's
      // usual fuelling position. Park beyond it, inside the safety line.
      const fuelLane=variant===2?25:18
      fleet.vehicle(...location(tanker?27+32*longitudinal:serviceX,tanker?fuelLane*span:serviceZ),
        angle+rand()*.33-.165,tanker&&variant===0?'tug':type)
      fleet.vehicle(...location(17,8),angle+.08,'tug',gateIndex%2?white:0xe3b53b)
    }
    if(gateIndex%3!==1){
      const offset=6+rand()*4,n=2+Math.floor(rand()*4)
      for(let j=0;j<n;j++)fleet.vehicle(...location(offset,8+j*3.87),angle+Math.PI/2,'cart',j?0xb6b6b4:0xce9630)
    }
  }
  function serviceBays(){
    // Equipment waits between the stand safety boundary and the service
    // lane. Leave the lead-in and both boarding paths entirely clear.
    const stripe=(x,s,w,d,color=0xe3e0cf)=>paint.push([side*x,.012,-s,w,.012,d,color,0])
    const end=apronEnd+22
    const road=553
    for(const x of [road-6,road+6])stripe(x,(68+end)/2,.25,end-68)
    for(let s=73;s<end;s+=11)if(serviceCrossings.every(c=>Math.abs(s-c)>5))stripe(road,s,.2,5)
    for(const s of serviceCrossings){
      for(let i=-5;i<=5;i++)stripe(road+i,s,.53,3.6)
      for(const k of [-1,1])stripe(road+3*k,s+3.25*k,5.3,.35)
    }
    // Equipment islands sit between adjacent wingtip safety envelopes.
    for(const [i,spot] of passengerStands.entries()){
      const s=(spot.s+(passengerStands[i+1]?.s??spot.s+100))/2
      for(const k of [-1,1]){
        stripe(339,s+k*6,42,.23,0xb6503a)
        stripe(339+k*21,s,.23,12,0xb6503a)
      }
      stripe(339,s,42,.14)
      const angle=side===1?Math.PI:0
      fleet.vehicle(side*325,-s+2.8,angle,'tug',i%2?0xe5b445:white)
      for(let j=0;j<3;j++)fleet.vehicle(side*(329.7+3.87*j),-s+2.8,angle,'cart',j===1?0xb6b6b4:white)
      fleet.vehicle(side*350,-s-2.8,angle,i%3?'truck':'bus',white)
    }
    for(const x of [415,427])stripe(x,107,.25,78)
    for(let s=73;s<146;s+=11)stripe(421,s,.2,5)
    const banks=[[87,['bus','truck',null,'tug']],[114,['truck',null,'tug','tug','bus']]]
    for(const [s,vehicles] of banks){
      stripe(390,s+vehicles.length*3,.36,vehicles.length*6,0xc8523d)
      for(let i=0;i<=vehicles.length;i++){
        const v=s+i*6
        stripe(400,v,19,.21)
        if(i===vehicles.length)break
        stripe(394,v+3,.4,3.3,0xeab737)
        const label=stencil(8+i,'E '+(i+1),'#eed46b','#33383e')
        const ground=(a,b)=>[side*(392+a),.036,-v-3+b]
        stencils.quad(ground(-.84,-side*1.63),ground(-.84,side*1.63),ground(.84,side*1.63),ground(.84,-side*1.63),0xffffff,label)
        // Narrow hatch at the buffer end, on the equipment side of the lane.
        for(let j=0;j<5;j++)paint.push([side*408.56,.012,-v-.875-j*1.04,1.91,.019,.163,0xf1d492,side*.513])
        if(vehicles[i])fleet.vehicle(side*401,-v-3,side===1?Math.PI:0,vehicles[i],i%2?0xd9dbdb:0xf1b337)
        else for(let j=0;j<3;j++)fleet.vehicle(side*(396+j*4),-v-3,0,'cart',j===1?0xcd9d37:white)
      }
    }
  }
  function finish() {
    if(region.length)serviceBays()
    for(let s=101,i=0;s<region.length-75;s+=99+rand()*123,i++) {
      const lane=i%2?1:-1,type=['truck','bus','tug','tanker','bus'][i%5]
      const x=side*((s<apronEnd+22?553:228)+lane*2.35)
      if(s<apronEnd+22)continue
      if(root.userData.barriers?.some(([u,z,w,d])=>Math.abs(x-u)<w+2&&Math.abs(s+z)<d+8))continue
      fleet.vehicle(x,-s,lane*Math.PI*.5,type,i%3?white:0xe9b342)
    }
    fleet.finish()
    const atlas=servicePanels(dusk)
    root.userData.fleetAtlas=atlas
    if(region.length&&root.userData.obstacles&&root.userData.barriers)movingTugs(root,materials,dusk,side,atlas)
    structural(mesh(root,details.geometry(),cladding(atlas,.373,.18,dusk?.129:0)))
    const signsTexture=new T.CanvasTexture(labels)
    signsTexture.colorSpace=T.SRGBColorSpace
    signsTexture.anisotropy=4
    mesh(root,signs.geometry(),new T.MeshBasicMaterial({map:signsTexture,side:T.DoubleSide}))
    structural(mesh(root,bridges.geometry(),cladding(materials.airside,.36,.14,dusk?.38:0)))
    const cuffs=collars.geometry()
    if(cuffs.attributes.position.count){
      const boots=structural(mesh(root,cuffs,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
      boots.name='Bridge door seals'
    }else cuffs.dispose()
    mesh(root,stencils.geometry(),new T.MeshLambertMaterial({map:signsTexture,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetUnits:-5,polygonOffsetFactor:-1}))
    parkedAircraft(root,stands,materials)
    parkedObstacles(root,stands)
    for(const [x,y,z,w,h,d,,yaw] of traffic){
      if(y-h/2>1.68||h<.26)continue
      const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
      root.userData.barriers?.push([x,z,(w*c+d*s)/2,(w*s+d*c)/2])
    }
    shadow?.objects(traffic)
    structural(boxes(root,new T.MeshLambertMaterial(),traffic))
    boxes(root,new T.MeshBasicMaterial(),lit)
    standPaint(root,paint)
    pools(root,shade)
  }
  return {gate,finish}
}

// One shared set of geometry, materials and decals per airfield.
function movingTugs(root,materials,dusk,side,atlas){
  const {obstacles,barriers}=root.userData
  const road=serviceRoad(side,obstacles,barriers)
  const model=new T.Group(),parts=[],lamps=[],contacts=[],details=surfaceBatch()
  const factory=groundFleet(model,materials,parts,lamps,contacts,dusk,details)
  factory.vehicle(0,0,0,'tug',0xe9b342)
  factory.finish()
  structural(boxes(model,new T.MeshLambertMaterial(),parts))
  if(lamps.length)boxes(model,new T.MeshBasicMaterial(),lamps)
  structural(mesh(model,details.geometry(),cladding(atlas,.373,.18,dusk?.129:0)))
  pools(model,contacts)
  boxes(model,new T.MeshBasicMaterial(),[-1,1].map(k=>[2.433,.8,k*.9,.018,.092,.22,0xff351b])).name='Stop lamps'
  // Local -X faces forward and +Z is the driver's left.
  for(const k of [-1,1])boxes(model,new T.MeshBasicMaterial(),
    [-1,1].map(e=>[e*2.447,1.04,k*.98,.04,.14,.24,0xffa20a])).name=k>0?'Left indicator':'Right indicator'
  // Beyond 160 m a single instanced silhouette replaces the decals,
  // contact shadow, trim, wheels and separate lamp batches.
  const distant=new T.Group()
  boxes(distant,new T.MeshLambertMaterial(),[
    [0,.8,0,4.7,.86,2.37,0xe9b342],[-1.12,1.56,0,2.25,.7,2.27,0x253543],
    [-1.12,1.96,0,2.4,.16,2.37,0xe9b342],[-1.51,.4,0,.75,.8,2.4,0x222528],
    [1.51,.4,0,.75,.8,2.4,0x222528]
  ])
  const fleet=road.cars.map((v,i)=>{
    const group=i?model.clone():model
    const far=i?distant.clone():distant
    root.add(group,far)
    return {v,group,far,left:group.getObjectByName('Left indicator'),right:group.getObjectByName('Right indicator'),brakes:group.getObjectByName('Stop lamps')}
  })
  root.userData.updateService=eye=>{
    for(const {v,group,far,brakes,left,right} of fleet){
      const d2=(eye.x-v.x)**2+(eye.z+v.s)**2+eye.y**2
      group.visible=d2<(group.visible?170:150)**2
      far.visible=!group.visible&&d2<480**2
      if(!group.visible&&!far.visible)continue
      const active=group.visible?group:far
      active.position.set(v.x,0,-v.s)
      active.rotation.y=v.angle
      brakes.visible=v.brake
      if(group.visible){
        const signal=tugLights(road,v)
        left.visible=signal.left
        right.visible=signal.right
      }
    }
  }
}
