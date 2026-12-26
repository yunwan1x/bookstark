import {compounds} from './lots.js'
import * as T from 'three'
import {pose,rise,junctions,signals,crossStop,list,speedPlates} from './route.js'
import {footway,inPlaza,crossing} from './cycleway.js'
import {cycleFlow,nearRiders,allRiders} from './cycle-flow.js'
import {rand} from './geom.js'
import {kit,profile} from './people.js'
import {distantFinish} from './cycle-finish.js'
import {cycleModel,rollingWheel,lightWheel} from './cycle-models.js'
import {scooter,bicycle,sprocket,fitLink,legPose,links} from './cycle-pose.js'
import {phaseTime} from './platoon.js'

const {PI,sin,cos}=Math
const racks=[]
for(const side of [-1,1]){
  for(let site=side>0?4:20;site<6510;site+=40){
    // The long crossing fans out onto the footway well past the corner.
    const delta=site-crossing.s
    const s=Math.abs(delta)>=21&&Math.abs(delta)<34?crossing.s+Math.sign(delta)*41:site
    if(s>2300&&s<5590||s>954&&s<1040||s>6380&&s<6440||rand(s,side)<.22)continue
    if(side===1&&(s>700&&s<772||s>6210&&s<6274||[66,210,354].some(u=>Math.abs(s-u)<5)))continue
    if(compounds.some(([u,d])=>side===d&&Math.abs(s-u)<8))continue
    if(inPlaza(s-2)||inPlaza(s+2))continue
    if(side>0&&speedPlates.some(([u])=>Math.abs(s-u)<3))continue
    if(junctions.some(j=>Math.abs(j.s-s)<j.half+11)||list.some(o=>o.sign&&Math.abs(o.s-s)<4))continue
    const n=3+Math.floor(2*rand(s,2))
    for(let i=0;i<n;i++){
      const u=s+(i-(n-1)*.5)*.84,x=footway(u,side)
      racks.push([i%2&&rand(s,7)<.48?1:0,u,x+side*.977,side*(1.24+.45*rand(i,s))])
    }
  }
}

// The school has two clusters of angled electric bikes, clear of the gate.
for(const [start,count,kind] of [[743,6,1],[765,5,1],[69,4,0],[213,5,0],[6396,3,0]]){
  for(let i=0;i<count;i++){
    const s=start+i*.88
    const family=kind&&i%3===1
    const turn=1.29+rand(s,8)*.28+(kind&&i===count-2?PI:0)
    racks.push([family?2:kind,s,footway(s,1)+.964+rand(s,42)*.157,turn])
  }
}

// Two shared wheel batches handle every paint variant. The contact patch,
// axle and crank use the same dimensions as the chassis.
function runningGear(batch){
  const electric=batch(rollingWheel(scooter),null,nearRiders*2,true,'Scooter wheel')
  const wheel=batch(rollingWheel(bicycle),null,nearRiders*2,true,'Bicycle wheel')
  const distantElectric=batch(lightWheel(scooter),null,allRiders*2,false,'Distant scooter wheel')
  const distantWheel=batch(lightWheel(bicycle),null,allRiders*2,false,'Distant bicycle wheel')
  const remoteLeg=batch(new T.CylinderGeometry(.085,.061,.445,5).translate(0,-.2,0),
    0xffffff,allRiders*4,false,'Distant leg')
  const remoteBoot=batch(new T.BoxGeometry(.111,.086,.253).translate(0,-.044,-.058),
    0x434b54,allRiders*2,false,'Distant shoe')
  const thigh=batch(profile([[-.454,.005,.005],[-.428,.063,.068],[-.401,.075,.081],
    [-.332,.068,.074,0,.77],[-.172,.094,.103],[-.071,.1,.107],
    [.015,.099,.108],[.058,.072,.087],[.075,.002,.003]],9),null,nearRiders*2,true,'Cycling thigh')
  const calf=batch(profile([[-.395,.047,.054,0,.58],[-.37,.059,.061],
    [-.324,.055,.06,0,.78],[-.156,.071,.078,.012],[-.091,.069,.068],
    [-.045,.059,.065],[0,.066,.068],[.036,.05,.049],[.059,.002,.003]],9),
    null,nearRiders*2,true,'Cycling calf')
  const crank=batch(new T.CylinderGeometry(.014,.011,.163,6).translate(0,-.0815,0),
    0x777c82,allRiders*2,true,'Crank arm')
  const pedal=kit()
  pedal.box(0,-.012,0,.113,.024,.081,0x303237)
  for(const dir of [-1,1])pedal.box(0,-.012,dir*.041,.066,.011,.006,0xe99730)
  const pads=batch(pedal.geometry(),null,allRiders*2,true,'Pedal')
  const boot=kit()
  boot.add(profile([[-.09,.001,.001],[-.09,.056,.133],[-.067,.059,.135]],10,.66),
    0xe3dfd6,0,0,-.058)
  boot.add(profile([[-.068,.06,.135],[-.043,.057,.129],[-.023,.055,.102,.028],
    [.022,.053,.062,.065],[.037,.03,.05,.064]],10,.71),0x393e48,0,0,-.058)
  for(const d of [-1,1])boot.tube([d*.052,-.038,-.086],[d*.052,.007,-.022],.005,0xc7d0d5,4)
  const shoes=batch(boot.geometry(),null,nearRiders*2,true,'Cycling shoe')
  const jeans=[0x303d54,0x454549,0x465d71,0x4f4f4b,0x413e40]
  const pivot=new T.Vector3(),tip=new T.Vector3(),leg=links(),color=new T.Color()
  const local=new T.Matrix4(),world=new T.Matrix4()
  const put=(mesh,frame)=>mesh.setMatrixAt(mesh.count++,world.multiplyMatrices(frame,local))
  return (frame,model,v,travel,angle,roll,id,close,posed=false)=>{
    const {radius,front,rear,powered}=model
    const rim=close?(powered?electric:wheel):(powered?distantElectric:distantWheel)
    const upper=close?thigh:remoteLeg,lower=close?calf:remoteLeg
    local.makeRotationX(-travel/radius)
    for(const z of [front,rear]){
      local.setPosition(0,radius,z)
      put(rim,frame)
    }
    color.setHex(jeans[Math.floor(rand(id,32)*jeans.length)])
    for(const d of [-1,1]){
      legPose(leg,model,d,angle,v,roll)
      if(!powered){
        pivot.set(d*sprocket.x,sprocket.y,sprocket.z)
        tip.set(pivot.x,leg.pedal.y-.012,leg.pedal.z)
        fitLink(local,pivot,tip,sprocket.r)
        put(crank,frame)
        local.makeTranslation(leg.pedal.x,leg.pedal.y,leg.pedal.z)
        put(pads,frame)
      }
      // The full rider already includes the trousers and shoes.
      // Keep the same crank angle when using the fallback legs.
      if(posed)continue
      fitLink(local,leg.root,leg.joint,.41)
      upper.setColorAt(upper.count,color)
      put(upper,frame)
      fitLink(local,leg.joint,leg.end,.41)
      lower.setColorAt(lower.count,color)
      put(lower,frame)
      local.makeRotationX(leg.pitch).setPosition(leg.end)
      put(close?shoes:remoteBoot,frame)
    }
  }
}

// A broad soft patch under the chassis and two short, darker tyre contacts.
// Keep them in one batch, including under the gaps in the bicycle frame.
function contacts(){
  const p=[],colors=[],index=[]
  function oval(z,w,h,opacity){
    const k=p.length/3
    p.push(0,0,z);colors.push(1,1,1,opacity)
    for(let i=0;i<16;i++){
      const a=i*PI/8
      p.push(w*sin(a),0,z+h*cos(a));colors.push(1,1,1,0)
      index.push(k,k+1+i,k+1+(i+1)%16)
    }
  }
  oval(0,.55,1.24,.57)
  for(const z of [-.539,.53])oval(z,.156,.238,.92)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  g.setIndex(index)
  return g
}

// A small shared set of meshes covers the entire block and both mirrors.
export function cycles(root,crowd,finish){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  const meshes=[],v=new T.Object3D()
  function batch(g,color,n,shadow=true,name='Cycle lane',material){
    const o=new T.InstancedMesh(g,material??(color===null?mat:new T.MeshLambertMaterial({color})),n)
    if(g.attributes.coat){
      const state=new T.InstancedBufferAttribute(new Float32Array(n*4),4)
      g.setAttribute('trafficState',state.setUsage(T.DynamicDrawUsage))
    }
    o.castShadow=o.receiveShadow=shadow
    o.name=name
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.count=0
    root.add(o)
    meshes.push(o)
    return o
  }
  const simple=distantFinish()
  // One draw per distinct frame. Paint choice and the plate stay attached
  // to the rider even as the scene switches to the lighter wheel meshes.
  const models=[
    [bicycle,{shared:true},[0xe7b224,0xe7b224,0x4aa8bf]],
    [scooter,{delivery:true},[0x30323b,0x343941,0x384f5c]],
    [scooter,{},[0xf2eee3,0x86b8aa,0x99b3c1,0xefe5d7,0xbb433a]],
    [scooter,{sport:true},[0x418890,0xa5abb4,0x344961,0xd2ccba]],
    [bicycle,{},[0x41596b,0x427d9a,0x3b868b]]
  ].map(([model,style,colors])=>{
    const base=new T.Color(colors[0])
    const palette=colors.map(c=>{
      const {r,g,b}=new T.Color(c)
      return [r/base.r,g/base.g,b/base.b]
    })
    return {model,style,ink:colors[0],palette}
  })
  function chassis(kind,parked=false,far=false){
    const {model,style,ink,palette}=models[kind]
    const g=cycleModel(ink,model,{...style,parked,far})
    const name=parked?'Cycle parking':far?'Distant riders':'Cycle lane'
    const o=batch(g,null,parked?80:far?allRiders:nearRiders,!far,name,far?simple:finish)
    o.userData.palette=palette
    return o
  }
  const shadow=new T.MeshBasicMaterial({color:0x080c13,vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const patch=contacts(),parking=[chassis(0,true),chassis(3,true),chassis(2,true)]
  const parkedShade=batch(patch,null,160,false,'Cycle parking contact',shadow)
  const fixed=meshes.length
  const riders=models.map((_,i)=>chassis(i))
  const far=models.map((_,i)=>chassis(i,false,true))
  const gear=runningGear(batch)
  const shade=batch(patch,null,allRiders,false,'Cycle contact',shadow)
  function place(o,s,x,angle,h,roll=0,id=s){
    const p=pose(s,x,h)
    v.position.set(p.x,p.y,p.z)
    v.rotation.set(cos(angle)*p.pitch,-p.yaw-angle,roll-sin(angle)*p.pitch,'YXZ')
    v.updateMatrix()
    const palette=o.userData.palette
    const [r,g,b]=palette[Math.floor(rand(id,52)*palette.length)]
    o.geometry.attributes.trafficState.setXYZW(o.count,Math.floor(rand(id,73)*48),r,g,b)
    o.setMatrixAt(o.count++,v.matrix)
  }
  let block,station,offset,time,cyclists,focus
  function ride(kind,s,x,angle,speed,travel,id,bank=0){
    // The opposite cycleway is almost 30 m across the avenue. Use the
    // driver's actual lane as well as mileage for the detail transition.
    const model=models[kind].model,close=(s-station)**2+(x-offset)**2<32**2
    const pedalAngle=travel*1.42,riding=rise(.12,1.45,speed)
    const roll=bank+.041*(1-riding)+(model.powered?0:.018*riding*sin(pedalAngle))
    place(close?riders[kind]:far[kind],s,x,angle,.011,roll,id)
    if(focus&&Math.abs(s-focus.person.s)<20){
      focus.register(v.position,.34,{yaw:-v.rotation.y,v:speed,l:1.87,w:.68})
    }
    const posed=close&&cyclists?.add(id,v.matrix,model,kind===1,time,speed,pedalAngle)
    gear(v.matrix,model,speed,travel,pedalAngle,roll,id,close,posed)
    if(!posed)crowd.rider(id,v.matrix,model,kind===1,time,speed,pedalAngle,close)
    v.rotation.z-=roll
    v.position.y+=.008
    v.updateMatrix()
    shade.setMatrixAt(shade.count++,v.matrix)
  }
  function along({id,kind,s,x,yaw,v,travel,bank}){
    const variant=kind===0&&id%3===0?4:kind===3&&id%3!==0?2:kind
    ride(variant,s,x,yaw,v,travel,id,bank)
  }
  return (q,people,viewer)=>{
    cyclists=people;focus=viewer
    cyclists?.begin()
    station=viewer?.s??q.s;offset=viewer?.off??q.off;time=q.t
    const k=Math.floor(station/24),changed=k!==block
    block=k
    for(let i=changed?0:fixed;i<meshes.length;i++)meshes[i].count=0
    if(changed)for(const [i,s,x,turn] of racks)if(s>k*24-67&&s<k*24+124){
      const lean=.031+.035*rand(s,34)
      place(parking[i],s,x,turn,.156,-lean)
      v.rotation.z+=lean
      v.position.y+=.006
      v.updateMatrix()
      parkedShade.setMatrixAt(parkedShade.count++,v.matrix)
    }
    if(viewer)for(const [,s,x] of racks){
      if(Math.abs(s-viewer.person.s)<12)viewer.register(pose(s,x),.51)
    }
    cycleFlow(q,along)
    // Transverse riders use the same models and wait outside the zebra.
    for(const j of signals){
      if(q.s<j.s-143||q.s>j.s+82)continue
      const t=phaseTime(q,j.key),later=q.rounds[j.key]
      for(const arm of [-1,1]){
        const stop=crossStop(j,arm)-1.67
        const initial=j.key==='home'?2:4,n=later?2:initial
        for(let i=0;i<n+2;i++){
          const dt=Math.max(0,t-(arm>0?.85:.48)-i*.86)
          const moved=dt<2?dt*dt*1.53:6.12+(dt-2)*6.12
          const eta=Math.max(0,15+i*.7-t)
          const arriving=eta<2?eta*eta*1.53:(eta-1)*6.12
          const dist=i<n?moved:later?n*3.12-arriving:n*3.12*rise(0,6,dt)
          const x=arm*(stop+i*3.12-dist)
          if(Math.abs(x)>=58)continue
          const u=Math.min(1,dt/6)
          const speed=i<n?Math.min(6.12,dt*3.06):later?Math.min(6.12,eta*3.06):n*3.12*u*(1-u)
          // At phase rollover the waiting pair becomes the leading pair.
          // Preserve both rider identity and crank angle across that change.
          const next=i>=n,alternate=later&&later.n%2===1
          const index=later?i%2+(alternate!==next?initial:0):i
          ride(i%2?1:2,j.s+arm*(j.half-1.32+.22*(i%2)),x,-arm*PI/2,
            speed,dist-(next?n*3.12:0),5000+j.s+arm*(index+1))
        }
      }
    }
    cyclists?.end()
    for(let i=changed?0:fixed;i<meshes.length;i++){
      const o=meshes[i]
      o.visible=!!o.count
      if(!o.count)continue
      o.instanceMatrix.clearUpdateRanges()
      o.instanceMatrix.addUpdateRange(0,o.count*16)
      o.instanceMatrix.needsUpdate=true
      const state=o.geometry.attributes.trafficState
      if(state){
        state.clearUpdateRanges()
        state.addUpdateRange(0,o.count*state.itemSize)
        state.needsUpdate=true
      }
      if(o.instanceColor){
        o.instanceColor.clearUpdateRanges()
        o.instanceColor.addUpdateRange(0,o.count*3)
        o.instanceColor.needsUpdate=true
      }
      o.boundingSphere=null
    }
  }
}
