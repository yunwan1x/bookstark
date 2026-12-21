import {compounds} from './lots.js'
import * as T from 'three'
import {pose,rise,junctions,signals,crossStop,list} from './route.js'
import {footway,inPlaza} from './cycleway.js'
import {cycleFlow,nearRiders,allRiders} from './cycle-flow.js'
import {rand} from './geom.js'
import {kit} from './people.js'
import {phaseTime} from './platoon.js'

const {PI,sin,cos,hypot}=Math
const black=0x24272d,alloy=0xc1c9d0,steel=0x646971
function bike(ink,powered,ridden=false,delivery=false,distant=false){
  const b=kit(),{box,add}=b
  const egg=distant?(x,y,z,w,h,l,c)=>add(new T.SphereGeometry(1,6,4).scale(w,h,l),c,x,y,z):b.egg
  const radius=powered?.245:.322
  const tube=(a,h,u,v,r,c,x=0)=>{
    const l=hypot(v-h,u-a)
    add(new T.CylinderGeometry(r,r,l,distant?4:7,1,true),c,x,(h+v)*.5,(a+u)*.5,0,Math.atan2(u-a,v-h))
  }
  for(const z of [-.553,.533]){
    const tyre=powered?.052:distant?.038:.024
    add(new T.TorusGeometry(radius-tyre,tyre,distant?3:5,distant?9:18),black,0,radius,z,PI/2)
    if(distant){
      tube(z,radius,z<0?-.377:.224,z<0?.778:.616,.041,ink)
      continue
    }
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
    if(!ridden)for(const x of [-.141,.141])box(x,.304,.074,.106,.026,.063,black)
    if(!distant){
      tube(.077,.302,.538,radius,.016,black,.091)
      add(new T.TorusGeometry(.079,.013,4,12),steel,.091,.303,.074,PI/2)
      box(0,.611,-.622,.325,.033,.262,steel)
    }
    for(const a of distant?[]:[-1,1]){
      for(let k=0;k<3;k++){
        box(.159*a,.64+k*.069,-.619,.023,.02,.272,steel)
        box(0,.64+k*.069,-.619+a*.127,.323,.02,.018,steel)
      }
      box(.159*a,.703,-.74,.021,.19,.025,steel)
    }
  }
  if(ridden){
    if(distant){
      const lift=powered?0:.13
      egg(0,1.384+lift,-.047,.127,.159,.136,delivery?0xffba24:0xbbada4)
      for(const d of [-1,1]){
        tube(.165,.802+lift,-.129,.678,.079,black,d*.161)
        tube(-.129,.678,-.068,.332,.066,black,d*.161)
      }
    }else if(powered)for(const d of [-1,1]){
      tube(-.307,1.043,-.41,1.177,.009,black,d*.214)
      egg(d*.216,1.177,-.41,.052,.034,.022,black)
    }
    if(delivery){
      box(0,.953,.552,.459,.389,.41,0xf5b326)
      for(const y of [.806,1.118])box(0,y,.552,.47,.041,.432,black)
      box(0,.98,.552,.472,.031,.431,0xffedb6)
    }else if(!powered&&!distant){
      egg(0,1.103,.231,.154,.218,.079,0x454145,0,-.39)
      box(0,1.061,.318,.221,.093,.061,0x524c4e,0,-.28)
    }
  }
  return b.geometry()
}

const racks=[]
for(const side of [-1,1]){
  for(let s=side>0?4:20;s<6510;s+=40){
    if(s>2300&&s<5590||s>954&&s<1040||s>6380&&s<6440||rand(s,side)<.22)continue
    if(compounds.some(([u,d])=>side===d&&Math.abs(s-u)<8))continue
    if(inPlaza(s-2)||inPlaza(s+2))continue
    if(junctions.some(j=>Math.abs(j.s-s)<j.half+11)||list.some(o=>o.sign&&Math.abs(o.s-s)<4))continue
    const n=3+Math.floor(2*rand(s,2))
    for(let i=0;i<n;i++){
      const u=s+(i-(n-1)*.5)*.84,x=footway(u,side)
      racks.push([i%2&&rand(s,7)<.48?1:0,u,x+side*.977,side*(1.24+.45*rand(i,s))])
    }
  }
}

// The crank, hip and ankle form a two-link chain in the saddle frame.
// At a red light one foot comes off the pedal and rests on the ground.
function pedals(batch){
  const legs=batch(new T.CylinderGeometry(.065,.052,1,8),0x26344a,nearRiders*4)
  const crank=batch(new T.CylinderGeometry(.011,.011,1,5),steel,nearRiders*2)
  const foot=kit()
  foot.egg(0,-.039,-.048,.064,.054,.126,0x38383e)
  foot.box(0,-.078,-.048,.119,.025,.219,0xd6d1c5)
  const shoes=batch(foot.geometry(),null,nearRiders*2)
  const local=new T.Matrix4(),world=new T.Matrix4(),scale=new T.Matrix4()
  return (frame,powered,v,travel)=>{
    const riding=rise(.12,1.48,v)
    function put(mesh,x,y,z){
      local.setPosition(x,y,z)
      mesh.setMatrixAt(mesh.count++,world.multiplyMatrices(frame,local))
    }
    const link=(mesh,x,y,z,h,a,w=1)=>{
      local.makeRotationX(Math.atan2(z-a,y-h)).multiply(scale.makeScale(w,hypot(y-h,z-a),w))
      put(mesh,x,(y+h)*.5,(z+a)*.5)
    }
    const angle=travel*1.42
    for(const d of [-1,1]){
      const drop=d<0?1-riding:0
      const x=d*((powered?.168:.141)+drop*.103)
      const z=powered?-.076:.084+d*.154*cos(angle)
      const y=powered?.392:.393+d*.154*sin(angle)
      const footZ=z+(.106-z)*drop,footY=y+(.096-y)*drop
      const hipY=powered?.799:.92,hipZ=powered?.145:.195
      const dy=footY-hipY,dz=footZ-hipZ,len=hypot(dy,dz)
      const bend=Math.sqrt(Math.max(0,(powered?.392:.423)**2-len*len*.25))/len
      const kneeY=(hipY+footY)*.5-dz*bend,kneeZ=(hipZ+footZ)*.5+dy*bend
      link(legs,d*(powered?.171:.135),hipY,hipZ,kneeY,kneeZ,1.29)
      link(legs,x,kneeY,kneeZ,footY,footZ)
      if(!powered)link(crank,d*.118,.303,.074,y-.088,z)
      local.makeRotationX(powered?0:.112*sin(angle)*d*riding)
      put(shoes,x,footY,footZ)
    }
  }
}

// A small shared set of meshes covers the entire block and both mirrors.
export function cycles(root,crowd){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  const meshes=[],v=new T.Object3D()
  function batch(g,color,n,shadow=true,name='Cycle lane',material){
    const o=new T.InstancedMesh(g,material??(color===null?mat:new T.MeshLambertMaterial({color})),n)
    o.castShadow=o.receiveShadow=shadow
    o.name=name
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.count=0
    root.add(o)
    meshes.push(o)
    return o
  }
  const parking=[bike(0xeab429,false),bike(0x3d9699,true)]
    .map(g=>batch(g,null,80,true,'Cycle parking'))
  const models=[[0xe7b224,false],[0x30323b,true,true],[0xf2eee3,true],
    [0x418890,true],[0x3b868b,false],[0xb84239,true]]
  const riders=models.map(([paint,powered,box])=>batch(bike(paint,powered,true,box),null,nearRiders))
  const far=models.map(([paint,powered,box])=>batch(bike(paint,powered,true,box,true),null,allRiders,false,'Distant riders'))
  const feet=pedals(batch)
  const circle=new T.CircleGeometry(1,12).rotateX(-PI/2).scale(.537,1,1.24)
  circle.setAttribute('color',new T.Float32BufferAttribute(
    Array.from({length:13},(_,i)=>[1,1,1,i?0:.53]).flat(),4))
  const shade=batch(circle,null,allRiders,false,'Cycle contact',
    new T.MeshBasicMaterial({color:0x181622,vertexColors:true,transparent:true,depthWrite:false}))
  function place(o,s,x,angle,h,roll=0){
    const p=pose(s,x,h)
    v.position.set(p.x,p.y,p.z)
    v.rotation.set(cos(angle)*p.pitch,-p.yaw-angle,roll-sin(angle)*p.pitch,'YXZ')
    v.updateMatrix()
    o.setMatrixAt(o.count++,v.matrix)
  }
  let block,station,time
  function ride(kind,s,x,angle,speed,travel,id){
    const powered=models[kind][1],close=Math.abs(s-station)<48
    place(close?riders[kind]:far[kind],s,x,angle,.018)
    if(close)feet(v.matrix,powered,speed,travel)
    crowd.rider(id,v.matrix,powered,kind===1,time,speed<.25,close)
    shade.setMatrixAt(shade.count++,v.matrix)
  }
  function along({id,kind,s,x,yaw,v,travel}){
    const variant=kind===0&&id%3===0?4:kind===3&&id%3!==0?5:kind
    ride(variant,s,x,yaw,v,travel,id)
  }
  return q=>{
    station=q.s;time=q.t
    const k=Math.floor(station/24),changed=k!==block
    block=k
    for(let i=changed?0:2;i<meshes.length;i++)meshes[i].count=0
    if(changed)for(const [i,s,x,turn] of racks)if(s>k*24-67&&s<k*24+124)
      place(parking[i],s,x,turn,.156,-.04)
    cycleFlow(q,along)
    // Transverse riders use the same models and wait outside the zebra.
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
          const speed=i<n?Math.min(6.12,dt*3.06):later?Math.min(6.12,eta*3.06):dt>0&&dt<6?3:0
          if(Math.abs(x)<58)ride(i%2?1:2,j.s+arm*(j.half-1.32+.22*(i%2)),x,-arm*PI/2,speed,dist,5000+j.s+arm*(i+1))
        }
      }
    }
    for(let i=changed?0:2;i<meshes.length;i++){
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
