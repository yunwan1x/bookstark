import * as T from 'three'
import {boxes,mesh} from './primitives.js'
import {canvas} from './terrain.js'

import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'
import {groundFleet} from './ground-fleet.js'

import {parkedAircraft} from './ramp-jets.js'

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
      if(t>1)line([x,0,z],[x,h+t/2,z],Math.min(l,w))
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
  const white=0xd7dce1,shaft=0x687479,dark=0x283d4a
  const fleet=groundFleet(root,materials,traffic,lit,shade,dusk)
  const bridges=surfaceBatch(),signs=surfaceBatch(),labels=canvas(1024,512),ctx=labels.getContext('2d')
  let gateNo=0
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
    root.userData.barriers?.push([...location(20,-12.7),1.83,1.83])
    part(20,4.3,-12.7,3.66,8.6,3.66,shaft)
    part(20,6,-12.7,5.4,4.84,5.31,white)
    for(const h of [3.88,8.4])part(20,h,-12.7,5.8,.31,5.65,shaft)
    // The front door is 8.14 m behind the nose on the base mesh. The
    // telescopic passage changes slope, length and angle for each aircraft.
    const docking=occupied&&variant!==2
    const tip=docking?27+8.14*longitudinal:28.65,end=docking?-2.87*span-2.33:-9.53
    const cabinHeight=docking?6.47*scale:5.63
    const dx=tip-20,dz=end+12.7,length=Math.hypot(dx,dz)
    const edge=(t,y,d)=>{
      const [px,pz]=location(20+dx*t-dz*d/length,-12.7+dz*t+dx*d/length)
      return [px,6+(cabinHeight-6)*t+y,pz]
    }
    for(let j=0;j<3;j++){
      const l=j/3,r=l+1/3,h=1.72-j*.09,w=1.96-j*.105
      for(const s of [-1,1]){
        bridges.quad(edge(l,-h,s*w),edge(r,-h,s*w),edge(r,h,s*w),edge(l,h,s*w),white,panel('bridge'))
        bridges.quad(edge(l,s*h,-w),edge(r,s*h,-w),edge(r,s*h,w),edge(l,s*h,w),s>0?white:shaft,panel('roof'))
      }
      const [px,py,pz]=edge(l,0,0)
      traffic.push([px,py,pz,.153,2*h+.13,2*w+.13,shaft,angle-Math.atan2(dz,dx)])
    }
    shadow?.quad(edge(0,1.7,-2),edge(1,1.7,-2),edge(1,1.7,2),edge(0,1.7,2))
    for(const k of [-1,1]){
      root.userData.barriers?.push([...location(tip-1,end+k*1.3),1,.48])
      part(tip-1,cabinHeight/2-.11,end+k*1.3,.31,cabinHeight-2.1,.34,shaft)
      part(tip-1,1.04,end+k*1.3,1.44,.51,.64,0xcfa635)
      for(const u of [-1.42,-.58])fleet.wheel(...location(tip+u,end+k*1.3),angle,.44)
    }
    part(tip,cabinHeight,end,3.29,3.34,2.56,0x949a9e)
    part(tip,cabinHeight+.59,end,3.34,1.02,2.59,0x344b59)
    for(let j=0;j<6;j++)part(tip,cabinHeight,end+1.32+j*.19,2.93,3.26,.19,j%2?0x454749:0x1b2025)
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
    for(let j=0;j<5;j++)mark(26+j*2,0,.23,5-j*.34,0xedc260)
    if(occupied){
      const previous=stands[stands.length-1]?.[4]
      const candidates=liveries.filter(c=>c!==previous)
      stands.push([...location(27,0),angle,scale,candidates[Math.floor(rand()*candidates.length)],variant])
      for(const [u,v,d] of [[8,0,1.32],[32,-5.38,2.29],[32,5.38,2.29],[25,10.27,3.1],[25,-10.27,3.1]]){
        root.userData.barriers?.push([...location(27+u*longitudinal,v*span),d*scale,d*scale])
      }
      shadeAt(27+32*longitudinal,0,87*longitudinal,23*span)
      shadeAt(27+34*longitudinal,0,70*longitudinal,12*span)
      shadeAt(27+31*longitudinal,0,27*longitudinal,72*span)
      for(const sign of [-1,1]){
        shadeAt(27+32.6*longitudinal,5.4*sign*span,11,7)
        shadeAt(27+25*longitudinal,10.27*sign*span,11,6)
      }
      shadeAt(27+8*longitudinal,0,7,4)
      const jet=(u,h,v)=>{
        const [x,z]=location(27+u*longitudinal,v*span)
        return [x,h*scale,z]
      }
      shadow?.line(jet(3,6,0),jet(60,7,0),6.4*scale)
      shadow?.line(jet(53,8,0),jet(59,18,0),4.4*scale)
      for(const sign of [-1,1]){
        shadow?.quad(jet(21,5,0),jet(40,7,31*sign),jet(42,7,31*sign),jet(36,5,0))
        shadow?.quad(jet(51,7,0),jet(60,10,11*sign),jet(62,10,11*sign),jet(58,7,0))
      }
    }
    if(occupied||gateIndex%4===2){
      const type=['bus','truck','tanker','tug'][gateIndex%4]
      const serviceX=37+rand()*10,serviceZ=21+5*rand()
      const tanker=type==='tanker'&&occupied
      fleet.vehicle(...location(tanker?27+32*longitudinal:serviceX,tanker?18*span:serviceZ),
        angle+rand()*.33-.165,tanker&&variant===0?'tug':type)
      fleet.vehicle(...location(17,8),angle+.08,'tug',gateIndex%2?white:0xe3b53b)
    }
    if(gateIndex%3!==1){
      const offset=6+rand()*4,n=2+Math.floor(rand()*4)
      for(let j=0;j<n;j++)fleet.vehicle(...location(offset,8+j*3.87),angle+Math.PI/2,'cart',j?0xb6b6b4:0xce9630)
    }
  }
  function finish() {
    for(let s=101,i=0;s<region.length-75;s+=99+rand()*123,i++) {
      const lane=i%2?1:-1,type=['truck','bus','tug','tanker','bus'][i%5]
      fleet.vehicle(side*((s<500?421:218)+lane*2.35),-s,lane*Math.PI*.5,type,i%3?white:0xe9b342)
    }
    fleet.finish()
    const signsTexture=new T.CanvasTexture(labels)
    signsTexture.colorSpace=T.SRGBColorSpace
    signsTexture.anisotropy=4
    mesh(root,signs.geometry(),new T.MeshBasicMaterial({map:signsTexture,side:T.DoubleSide}))
    structural(mesh(root,bridges.geometry(),cladding(materials.airside,.36,.14,dusk?.38:0)))
    parkedAircraft(root,stands,materials)
    for(const [x,y,z,w,h,d,,yaw] of traffic){
      if(y-h/2>1.68||h<.26)continue
      const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
      root.userData.barriers?.push([x,z,(w*c+d*s)/2,(w*s+d*c)/2])
    }
    shadow?.objects(traffic)
    structural(boxes(root,new T.MeshLambertMaterial(),traffic))
    boxes(root,new T.MeshBasicMaterial(),lit)
    boxes(root,new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetUnits:-6,polygonOffsetFactor:-.42}),paint)
    pools(root,shade)
  }
  return {gate,finish}
}
