import {compounds} from './lots.js'
import * as T from 'three'
import {pose,edge,far,rise,junctions,signals,crossStop,list} from './route.js'
import {rand} from './geom.js'
import {kit} from './people.js'
import {phaseTime} from './platoon.js'

const {PI,sin,cos,hypot}=Math
const black=0x24272d,alloy=0xc1c9d0,steel=0x646971
function bike(ink,powered,rider=false){
  const b=kit(),{box,egg,add}=b
  const radius=powered?.245:.322
  const tube=(a,h,u,v,r,c,x=0)=>{
    const l=hypot(v-h,u-a)
    add(new T.CylinderGeometry(r,r,l,6),c,x,(h+v)*.5,(a+u)*.5,0,Math.atan2(u-a,v-h))
  }
  for(const z of [-.553,.533]){
    add(new T.TorusGeometry(radius-(powered?.052:.024),powered?.052:.024,5,16),black,0,radius,z,PI/2)
    add(new T.TorusGeometry(radius-.068,.012,4,14),alloy,0,radius,z,PI/2)
    for(let i=0;i<6;i++){
      const a=PI*i/6,h=(radius-.047)*sin(a),e=(radius-.047)*cos(a)
      tube(z-e,radius-h,z+e,radius+h,powered?.012:.005,steel)
    }
    add(new T.CylinderGeometry(.049,.049,.165,8),steel,0,radius,z,0,0,PI/2)
    const u=z<0?-.377:.224
    for(const d of [-1,1])tube(z,radius,u,z<0?.778:.616,.021,ink,d*.068)
  }
  tube(-.553,radius,-.314,1.028,.025,alloy)
  box(0,1.03,-.314,.563,.038,.049,steel)
  for(const d of [-1,1])box(d*.213,1.031,-.314,.151,.046,.061,black)
  if(powered){
    box(0,.253,-.085,.344,.089,.63,black)
    box(0,.461,.273,.343,.386,.48,ink)
    egg(0,.707,.251,.188,.084,.337,black)
    box(0,.56,-.375,.346,.566,.147,ink,0,.19)
    egg(0,.969,-.399,.163,.088,.118,ink)
    box(0,.97,-.509,.19,.065,.026,0xfff4cc)
    box(0,.674,.571,.251,.063,.045,0x9e1521)
    box(0,.541,.62,.171,.092,.013,0x95c2bd)
  }else{
    tube(.532,radius,.071,.302,.021,ink)
    tube(.076,.302,-.39,.64,.041,ink)
    tube(.197,.688,-.396,.662,.028,ink)
    tube(.08,.302,.242,.864,.028,steel)
    egg(0,.843,.237,.118,.043,.143,black)
    for(const x of [-.141,.141])box(x,.304,.074,.106,.026,.063,black)
    box(0,.611,-.622,.325,.033,.262,steel)
    for(const a of [-1,1]){
      for(let k=0;k<3;k++){
        box(.159*a,.64+k*.069,-.619,.023,.02,.272,steel)
        box(0,.64+k*.069,-.619+a*.127,.323,.02,.018,steel)
      }
      box(.159*a,.703,-.74,.021,.19,.025,steel)
    }
  }
  if(rider){
    const coat=ink===0xf2eee3?0x395579:0xdda946
    egg(0,1.016,.078,.19,.286,.134,coat,0,-.165)
    egg(0,1.347,-.008,.104,.145,.107,0xdbac8a)
    egg(0,1.43,.006,.134,.104,.153,ink)
    box(0,1.405,-.124,.215,.024,.103,black)
    for(const d of [-1,1]){
      const x=.153*d
      tube(.023,1.17,-.116,1.023,.061,coat,x)
      tube(-.116,1.023,-.295,1.036,.043,coat,x)
      egg(x,1.017,-.317,.048,.044,.056,0xc78c64)
      tube(.128,.778,-.137,.677,.074,0x23324a,x)
      tube(-.137,.677,-.088,.37,.059,0x23324a,x)
      box(x,.34,-.139,.113,.092,.23,0x3a3938)
    }
    if(coat===0xdda946)box(0,.954,.487,.42,.363,.397,coat)
  }
  return b.geometry()
}

const racks=[]
for(const side of [-1,1]){
  for(let s=side>0?4:20;s<6510;s+=40){
    if(s>2300&&s<5590||s>954&&s<1040||s>6380&&s<6440||rand(s,side)<.22)continue
    if(compounds.some(([u,d])=>side===d&&Math.abs(s-u)<8))continue
    if(junctions.some(j=>Math.abs(j.s-s)<j.half+11)||list.some(o=>o.sign&&Math.abs(o.s-s)<4))continue
    const n=3+Math.floor(2*rand(s,2))
    for(let i=0;i<n;i++){
      const u=s+(i-(n-1)*.5)*.84,x=side>0?edge(u):far(u)
      racks.push([i%2&&rand(s,7)<.48?1:0,u,x+side*.977,side*(1.24+.45*rand(i,s))])
    }
  }
}

// A single instanced draw per type covers the whole visible block.
export function cycles(root){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  const meshes=[bike(0xeab429,false),bike(0x3d9699,true),bike(0xf2eee3,true,true),bike(0x30323b,true,true)]
   .map((g,i)=>{
     const o=new T.InstancedMesh(g,mat,i<2?80:18)
     o.castShadow=o.receiveShadow=true
     o.name=i<2?'Cycle parking':'Cycle lane'
     o.instanceMatrix.setUsage(T.DynamicDrawUsage)
     root.add(o)
     return o
   })
  const v=new T.Object3D()
  function put(i,s,x,angle,h){
    const p=pose(s,x,h),o=meshes[i]
    v.position.set(p.x,p.y,p.z)
    v.rotation.set(0,-p.yaw-angle,i<2?-.04:0,'YXZ')
    v.updateMatrix()
    o.setMatrixAt(o.count++,v.matrix)
  }
  let block
  return q=>{
    const k=Math.floor(q.s/24),changed=k!==block
    block=k
    for(let i=changed?0:2;i<4;i++)meshes[i].count=0
    if(changed)for(const [i,s,x,turn] of racks)if(s>k*24-67&&s<k*24+124)put(i,s,x,turn,.156)
    // Riders approach in the separate coloured lanes. The last two
    // wait behind the stop bar, clear of both pedestrian crossings.
    for(const j of signals){
      if(q.s<j.s-143||q.s>j.s+82)continue
      const t=phaseTime(q,j.key),later=q.rounds[j.key]
      for(const arm of [-1,1]){
        const stop=crossStop(j,arm)-1.67
        const n=later||j.key==='home'?2:4
        for(let i=0;i<n+2;i++){
          const dt=Math.max(0,t-(arm>0?.85:.48)-i*.86)
          const moved=dt<2?dt*dt*1.53:6.12+(dt-2)*6.12
          const eta=Math.max(0,15+i*.7-t)
          const arriving=eta<2?eta*eta*1.53:(eta-1)*6.12
          const dist=i<n?moved:later?n*3.12-arriving:n*3.12*rise(0,6,dt)
          const x=arm*(stop+i*3.12-dist)
          if(Math.abs(x)<58)put(2+i%2,j.s+arm*(j.half-1.32+.22*(i%2)),x,-arm*PI/2,.014)
        }
      }
    }
    for(let i=changed?0:2;i<4;i++){
      const o=meshes[i]
      o.visible=!!o.count
      if(!o.count)continue
      o.instanceMatrix.clearUpdateRanges()
      o.instanceMatrix.addUpdateRange(0,o.count*16)
      o.instanceMatrix.needsUpdate=true
      o.boundingSphere=null
    }
  }
}
