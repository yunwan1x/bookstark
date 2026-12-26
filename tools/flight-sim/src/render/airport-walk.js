import * as T from 'three'
import {clamp} from '../sim/aero.js'
import {doorZ,footX,headX,floorHeight,hallFloor,hallEntrance,worldPoint,steps} from '../sim/walk.js'
import {group,boxes,mesh,box,paint} from './primitives.js'
import {structural,surfaceBatch,tubing} from './structures.js'
import {pools} from './apron.js'
import {captain} from './captain.js'
import {placard,wood,textile,cushions,rect} from './cabin-finishes.js'

function airstairs(root){
  const flight=group(root,0,0,doorZ),parts=[],bars=[]
  const grey=0xa4a6a3,white=0xdad9d2,steel=0x647078,yellow=0xf0b437
  const rise=floorHeight/steps,run=(headX-footX)/steps
  for(let i=1;i<=steps;i++){
    const x=footX+run*(i-.5),y=i*rise
    parts.push([x,y-.033,0,run+.026,.063,1.56,0x676e72],
      [x+run*.5,y-rise*.5,0,.035,rise,1.56,grey],[x-run*.5,y-.013,0,.05,.025,1.56,yellow])
  }
  parts.push([(headX-3.06)*.5,floorHeight-.089,0,-3.06-headX,.178,1.64,grey],
    [-7.66,.48,0,7.36,.31,1.92,white],[-7.66,.709,0,7.35,.133,1.96,steel])
  for(const sign of [-1,1]){
    const z=sign*.798
    const beam=(x,y,u,v,w,col)=>bars.push([[x,y,z],[u,v,z],w,col])
    for(let j=0;j<=steps;j+=2){
      const x=footX+j*run,y=j*rise
      beam(x,y,x,y+1.02,.043,white)
    }
    for(const h of [-.02,.23,.64,1.024]){
      beam(footX,h+.05,headX,h+floorHeight+.05,h<0?.207:.056,h===1.024?steel:white)
      beam(headX,h+floorHeight+.05,-3.13,h+floorHeight+.05,h<0?.157:.056,white)
    }
    beam(-4.16,.62,-4.16,5.99,.111,steel)
    beam(-4.26,.64,-8.2,2.96,.106,white)
    beam(-8.2,.64,-4.64,4.78,.096,steel)
    beam(-9.6,.64,-9.6,2.3,.094,steel)
    for(const x of [-10.34,-4.94]){
      for(const [radius,width,tint] of [[.389,.24,0x242528],[.198,.27,grey]]){
        const m=mesh(flight,new T.CylinderGeometry(radius,radius,width,20),paint(tint),x,.389,z)
        m.rotation.x=Math.PI/2
        structural(m)
      }
    }
    for(const x of [-9.81,-5.62]){
      parts.push([x,.311,z,.16,.61,.159,steel],[x,.062,z,.46,.09,.39,0x383833])
    }
    parts.push([-3.23,floorHeight+1.06,sign*.631,.138,2.19,.111,white])
  }
  // Entry sill, gasket, overhead jamb and the open plug door against the hull.
  const h=floorHeight
  parts.push([-3.165,h+2.132,0,.259,.106,1.41,0xbabbb7],
    [-3.16,h+.018,0,.337,.036,1.37,steel],[-3.291,h+2.043,0,.04,.06,1.29,0x282523])
  for(const sign of [-1,1]){
    parts.push([-3.274,h+1.035,sign*.614,.068,2.078,.059,0x282523],
      [-3.094,h+1.035,sign*.636,.276,2.086,.065,white])
    for(let i=0;i<4;i++)parts.push([-3.312,h+.44+i*.408,sign*.613,.046,.111,.061,grey])
  }
  const z=-1.404
  parts.push([-3.366,h+1.054,z,.171,2.09,1.19,0xb0aca4],
    [-3.454,h+1.071,z,.079,2.004,1.111,0xe7e0d3],
    [-3.522,h+.352,z,.24,.639,1.133,0xc6bfae],[-3.638,h+.419,z,.036,.378,.871,0xa69d90],
    [-3.523,h+1.066,z,.09,.25,.282,0x8b8277],[-3.602,h+1.069,z-.131,.069,.064,.466,0xbc392b])
  for(const y of [.179,.883,1.807])parts.push([-3.388,h+y,-.746,.124,.082,.394,steel])
  const pane=mesh(flight,new T.SphereGeometry(1,20,12),paint(0x3a5261),-3.49,h+1.475,z)
  pane.scale.set(.06,.147,.114)
  placard(flight,'EXIT',-3.505,h+1.874,z,.397,.126,-Math.PI/2,'#fbf4e8','#972717')
  structural(boxes(flight,new T.MeshStandardMaterial({roughness:.53,metalness:.23}),parts))
  tubing(flight,new T.MeshStandardMaterial({roughness:.39,metalness:.35}),bars)
  pools(flight,[[-7.81,0,13,3.63],[-10.34,0,2.87,3.35],[-4.94,0,2.87,3.35]])
}

// A walkable section behind the opening in the first terminal's end wall.
function waitingHall(scene,a,maps){
  const {side,z}=hallEntrance(a)
  const hall=group(scene,331*side,hallFloor,z)
  const sill=box(hall,paint(0x787b79),0,-.07,-.268,3.72,.054,.673)
  sill.rotation.x=-.145
  hall.rotation.y=side*Math.PI/2
  const parts=[],lights=[],seats=[],finish=surfaceBatch(),room=surfaceBatch(),paving=surfaceBatch()
  const glass=rect(.003,.502,.494,.496),slats=rect(.502,.502,.496,.496)
  const terrazzo=rect(.001,.001,.498,.498),ceiling=rect(.502,.001,.496,.497)
  for(let i=0;i<11;i++){
    const l=i*4-22,r=l+4
    room.quad([r,0,26.565],[l,0,26.565],[l,6.59,26.565],[r,6.59,26.565],0xffffff,
      i%4===1?slats:glass)
    for(let j=0;j<7;j++){
      const z=j*3.84,t=z+3.84
      if(i===0)for(const sign of [-1,1]){
        const x=21.734*sign
        room.quad([x,0,z],[x,0,t],[x,6.55,t],[x,6.55,z],0xffffff,j%3===1?slats:glass)
      }
      room.quad([l,6.56,z],[r,6.56,z],[r,6.56,t],[l,6.56,t],0xfff9e9,ceiling)
      paving.quad([l,.006,z],[l,.006,t],[r,.006,t],[r,.006,z],0xd3d3d5,terrazzo)
    }
    if(i<6)for(const sign of [-1,1]){
      const l=2.03+3.3*i,r=l+3.3
      room.quad([sign*l,0,.075],[sign*r,0,.075],[sign*r,6.5,.075],[sign*l,6.5,.075],
        0xffffff,i%3===1?slats:glass)
    }
  }
  const floor=textile(maps[2],.11)
  floor.roughness=.36
  floor.envMapIntensity=.52
  mesh(hall,paving.geometry(),floor)
  mesh(hall,room.geometry(),textile(maps[2],.44))
  const white=0xe1dfdb,silver=0xaab3bd,trim=0x383f46
  // The tessellated terrazzo is the floor. A second, nearly coplanar
  // 44-metre slab loses depth precision at walking eye height.
  parts.push([0,6.76,13.5,44,.23,27,0xcdc6b8],
    [0,3.29,26.76,44,6.58,.35,white],[0,.522,22.49,28.02,1.04,1.96,0x684837],
    [0,1.073,22.49,28.27,.073,2.13,0xece8d8],
    [0,2.731,22.51,28.44,.124,.58,0x30383e])
  for(const s of [-1,1]){
    parts.push([s*21.91,3.34,13.5,.27,6.67,27,white],
      [s*1.956,1.745,0,.137,3.49,.561,trim],[s*1.5,1.52,.061,.061,3.04,.13,silver])
  }
  parts.push([0,3.326,0,4.34,.33,.64,trim])
  for(let i=-5;i<=5;i++){
    parts.push([i*4,6.498,13.5,.054,.125,27,0x98968d])
    if(i%2===0)lights.push([i*4,6.431,13.5,.084,.02,26,0xffe8c6])
  }
  for(let i=-3;i<=3;i++){
    const x=i*4
    parts.push([x,3.346,22.51,3.85,1.078,.113,trim],
      [x+.81,1.379,22.13,.564,.348,.068,trim],[x+.81,1.217,22.14,.065,.236,.076,silver],
      [x-.31,1.151,21.75,.393,.077,.304,trim],[x+.12,1.134,21.94,.29,.052,.127,0xb6b5b4],
      [x,5.009,22.51,.071,3.008,.081,trim],[x,3.867,22.51,3.85,.052,.191,silver])
    const shut=i===2||i===-3
    placard(hall,'B'+(15-i)+'     |     '+(shut?'CLOSED':'DEPARTURES'),x,3.346,22.442,3.75,.998,Math.PI,
      shut?'#132334':'#0b243a',shut?'#b5baba':'#f8f9fc')
    finish.quad([x+2,.033,21.485],[x-2,.033,21.485],[x-2,1.032,21.485],[x+2,1.032,21.485],0xffffff,wood)
    lights.push([x,.991,21.46,3.93,.014,.028,0xffd79a])
  }
  for(const k of [-1,1])for(const d of [6,10,14]){
    parts.push([10.99*k,.309,d,12.08,.085,.14,trim])
    for(let j=0;j<18;j++){
      const u=k*(5.31+j*.667)
      seats.push([u,.459,d,.578,.135,.612,0,0xa2afc6],[u,.845,d+.289,.586,.693,.136,.14,0xb0bace])
      parts.push([u+.306,.59,d,.036,.35,.604,silver])
      if(j%3===0)parts.push([u,.176,d,.187,.354,.51,trim])
    }
  }
  parts.push([0,3.414,9.1,7.99,.839,.146,trim])
  placard(hall,'↑  B12 – B18     |     DEPARTURES',0,3.414,9.022,7.93,.794,Math.PI,'#172329','#fadb6e')
  placard(hall,'APRON   ↑',0,3.879,.421,4.12,.727)
  placard(hall,'DEPARTURES    ↑',0,2.701,-.297,3.7,.573,Math.PI,'#152333','#ffe199')
  for(const x of [-3.6,3.6])parts.push([x,5.08,9.1,.05,2.93,.049,trim])
  cushions(hall,seats,maps[0])
  mesh(hall,finish.geometry(),textile(maps[1]))
  boxes(hall,new T.MeshStandardMaterial({roughness:.47,metalness:.09,emissive:0x24201d}),parts).receiveShadow=true
  boxes(hall,new T.MeshBasicMaterial({toneMapped:false}),lights)
  pools(hall,[-1,1].flatMap(k=>[6,10,14].map(d=>[10.94*k,d,19.2,2.51])))
  pools(hall,[[0,22.14,39,5],[0,26.4,56,4]])
  return hall
}

export async function walkScene(scene,a,plane,disc,cabin,maps) {
  const pilot=await captain()
  const root=group(scene,a.x,0,-a.s)
  root.rotation.y=-a.yaw
  const hall=waitingHall(scene,a,maps)
  airstairs(root)
  const {model}=pilot
  root.add(model)
  const shade=mesh(root,new T.PlaneGeometry(1.12,.9),new T.MeshBasicMaterial({
    color:0x0a0e18,transparent:true,depthWrite:false,map:disc,opacity:.79,polygonOffset:true,polygonOffsetFactor:-1}))
  shade.rotation.x=-Math.PI/2
  const ray=new T.Vector3()
  // Sliver triangles on markings can get an unbounded slope bias with a
  // near plane of a few centimetres. Keep only the constant depth offset.
  const biases=new Map()
  scene.traverse(({material})=>{
    if(material?.polygonOffset&&material.polygonOffsetFactor)biases.set(material,material.polygonOffsetFactor)
  })
  let previous=0,elapsed=0
  function show(on){
    if(on){
      root.position.set(a.x,0,-a.s)
      root.rotation.y=-a.yaw
    }
    if(!!plane.door.value!==on)for(const [m,bias] of biases)m.polygonOffsetFactor=on?0:bias
    root.visible=hall.visible=on
    plane.door.value=+on
    if(on){
      cabin.position.copy(root.position);cabin.position.y+=floorHeight
      cabin.quaternion.copy(root.quaternion)
    }
  }
  function frame(camera,w){
    const {x,z,yaw,pitch,first,zone}=w
    const upper=zone==='upper',seated=zone==='cabin'||upper||zone==='internal',stairs=zone==='stairs'
    const height=w.height
    model.position.set(x,height,z)
    model.rotation.y=Math.PI-w.facing
    shade.position.set(x,height+.016,z)
    cabin.visible=seated||stairs||Math.hypot(x+3,z-doorZ)<28
    cabin.userData.fill.visible=seated||stairs
    // The wing-root fairing and sealant lines sit inside the visual shell.
    // From the aisle, keep the wings, engines and real exterior beyond the liners.
    plane.hull.visible=!seated
    pilot.pose(w)
    const eye=worldPoint(a,x,z)
    camera.position.set(eye.x,w.height+(first?1.646:seated?1.33:stairs?.871:1.07),eye.z)
    camera.rotation.set(pitch,-yaw-a.yaw,0,'YXZ')
    camera.getWorldDirection(ray)
    let length=first||zone==='internal'?0:seated?2.68:stairs?3.58:w.distance
    if(!first){
      // Retract the chase lens at bulkheads and when crossing the door.
      const side=-Math.sin(yaw)*Math.cos(pitch),along=Math.cos(yaw)*Math.cos(pitch)
      if(seated){
        for(let k=.06;k<=length;k+=.055){
          const u=x+side*k,v=z+along*k
          if(upper?(Math.abs(u)>.32||v< -29.84||v> -11.93):Math.abs(u)>2.84||v< -35.08||v>24.1||((v> -26.27||v< -28.41)&&v<23.94&&Math.abs(Math.abs(u)-1.24)>.28)){
            length=Math.max(0,k-.12);break
          }
        }
      }else if(zone==='hall'){
        const gate=hallEntrance(a)
        for(let k=.06;k<=length;k+=.085){
          const u=(eye.x-ray.x*k)*gate.side-331,t=eye.z-ray.z*k-gate.z
          if(u<.28||u>26.15||Math.abs(t)>21.45){length=Math.max(0,k-.12);break}
        }
      }else if(stairs&&side>0&&x+side*length> -3.47)length=Math.max(0,(-3.47-x)/side)
      if(zone==='apron'){
        // Clip the view ray to building, wheel, lamp and vehicle footprints.
        for(const [cx,cz,hx,hz] of scene.userData.barriers||[]){
          const dx=eye.x-cx,dz=eye.z-cz
          if(Math.abs(dx)>hx+length+.22||Math.abs(dz)>hz+length+.22)continue
          const u=ray.x||1e-9,v=ray.z||1e-9
          const left=(dx-hx-.18)/u,right=(dx+hx+.18)/u
          const front=(dz-hz-.18)/v,back=(dz+hz+.18)/v
          const t=Math.max(Math.min(left,right),Math.min(front,back))
          if(t>=0&&t<length&&t<=Math.min(Math.max(left,right),Math.max(front,back)))length=t
        }
        if(Math.abs(x)<12&&Math.abs(z)<47)for(let k=.1;k<length;k+=.12){
          const r=x+side*k,s=z+along*k,h=1.71-Math.sin(pitch)*k
          if((Math.abs(r)<3.32&&Math.abs(s)<34&&h>1.96)||
             (Math.abs(s-doorZ)<.95&&r>footX&&r< -3.16)){
            length=Math.max(0,k-.22);break
          }
        }
      }
      if(w.time>elapsed)length=Math.min(length,previous+6*(w.time-elapsed))
      if(length<.65)length=0
    }
    previous=length||.64
    elapsed=w.time
    model.visible=shade.visible=length>0
    camera.position.addScaledVector(ray,-length)
    const bob=Math.sin(w.phase*2)*w.blend
    if(length>0){
      camera.position.y=clamp(camera.position.y+(seated?.36:stairs?.48:.64)+bob*.026,w.height+.41,seated?w.height+2.22:25)
      camera.rotateX(seated?-.117:stairs?-.065:-.149)
    }else camera.position.y=w.height+1.643+bob*.029
    camera.fov=(seated?68:stairs?61:56)+(camera.aspect<1?12:0)
  }
  return {frame,show}
}
