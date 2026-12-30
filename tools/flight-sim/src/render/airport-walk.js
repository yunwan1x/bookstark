import {airportVisit} from './airport-visit.js'
import {parkedStairs,playerTurn} from './player-turn.js'
import * as T from 'three'
import {clamp} from '../sim/aero.js'
import {undercarriage,doorZ,footX,floorHeight,hallFloor,hallEntrance,hallPost,worldPoint,gateAlignment,walkerPosition} from '../sim/walk.js'
import {group,boxes,mesh,box,paint} from './primitives.js'
import {structural,surfaceBatch} from './structures.js'
import {pools} from './apron.js'
import {gateOpen,bridgeOpen,entranceOpen,boardingHeight} from '../sim/boarding.js'
import {gateReflection} from './gate-reflection.js'
import {gateHall} from './gate-hall.js'
import {gateStairs} from './gate-stairs.js'
import {jetway,bridgeFitter} from './jetway.js'
import {terminal} from './terminal.js'
import {levels,terminalOpen} from '../sim/terminal.js'
import {party} from '../sim/cabin-riders.js'
import {travellers} from './travellers.js'
import {captain,captainLight} from './captain.js'
import {cabinReference} from './cabin-daylight.js'
import {cabinCamera,stairPose} from './cabin-walk.js'
import {placard,wood,textile,cushions,rect} from './cabin-finishes.js'

export function airstairs(root,wide=false){
  const flight=group(root,0,0,doorZ),parts=[]
  const shift=wide?.296:0
  const grey=0xa4a6a3,white=0xdad9d2,steel=0x647078
  // Entry sill, gasket, overhead jamb and the open plug door against the hull.
  const h=floorHeight
  parts.push([-3.165,h+2.132,0,.259,.106,1.41,0xbabbb7],
    [-3.16,h+.018,0,.337,.036,1.37,steel],[-3.291,h+2.043,0,.04,.06,1.29,0x282523])
  for(const sign of [-1,1]){
    parts.push([-3.274,h+1.035,sign*.614,.068,2.078,.059,0x282523],
      [-3.094,h+1.035,sign*.636,.276,2.086,.065,white])
    for(let i=0;i<4;i++)parts.push([-3.312,h+.44+i*.408,sign*.613,.046,.111,.061,grey])
  }
  const moving=parts.length
  const z=-1.404
  parts.push([-3.366,h+1.054,z,.171,2.09,1.19,0xb0aca4],
    [-3.454,h+1.071,z,.079,2.004,1.111,0xe7e0d3],
    [-3.522,h+.352,z,.24,.639,1.133,0xc6bfae],[-3.638,h+.419,z,.036,.378,.871,0xa69d90],
    [-3.523,h+1.066,z,.09,.25,.282,0x8b8277],[-3.602,h+1.069,z-.131,.069,.064,.466,0xbc392b])
  for(const y of [.179,.883,1.807])parts.push([-3.388,h+y,-.746,.124,.082,.394,steel])
  // The A380 shell is wider at the L1 opening. Bring the jamb and open
  // plug door out as a unit, leaving the landing flush with both floors.
  if(wide){
    for(let i=0;i<parts.length;i++)parts[i][0]-=shift
    for(const side of [-1,1])
      parts.push([-3.236,h+1.035,side*.619,.503,2.07,.061,white])
    parts.push([-3.267,h+2.106,0,.557,.086,1.27,white])
    // Bridge the offset between the wider A380 jamb and the carpet edge.
    parts.push([-3.16,h-.026,0,.384,.061,1.29,steel])
    for(let i=0;i<6;i++)parts.push([-3.062-i*.039,h+.006,0,.016,.004,1.18,grey])
  }
  const plug=group(flight)
  const pane=mesh(plug,new T.SphereGeometry(1,20,12),paint(0x3a5261),-3.49-shift,h+1.475,z)
  pane.scale.set(.06,.147,.114)
  placard(plug,'EXIT',-3.505-shift,h+1.874,z,.397,.126,-Math.PI/2,'#fbf4e8','#972717')
  const mat=new T.MeshStandardMaterial({roughness:.53,metalness:.23})
  structural(boxes(plug,mat,parts.splice(moving,9)))
  structural(boxes(flight,mat,parts))
  return fraction=>{
    plug.position.z=1.404*(1-T.MathUtils.smoothstep(fraction,.16,1))
    plug.position.x=-.14*Math.sin(Math.PI*fraction)
  }
}

// A walkable section behind the opening in the first terminal's end wall.
export function waitingHall(scene,a,maps){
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
  // Trace only the five ceiling strips and the continuous counter light
  // on the polished stone, without another camera or reflection texture.
  floor.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 tilePoint,hallRay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      tilePoint=position;
      hallRay=(-mvPosition.xyz)*mat3(modelViewMatrix);`)
    shader.fragmentShader='varying vec3 tilePoint,hallRay;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 slope=hallRay.xz/max(.05,hallRay.y);
      vec2 roofHit=tilePoint.xz-slope*6.425;
      float lampX=abs(mod(roofHit.x+4.,8.)-4.);
      float streak=(1.-smoothstep(.045,.86,lampX))*
        (1.-smoothstep(15.6,16.9,abs(roofHit.x)))*
        (1.-smoothstep(12.3,13.5,abs(roofHit.y-13.5)));
      vec2 deskHit=tilePoint.xz-slope*.985;
      float footlight=(1.-smoothstep(.02,.63,abs(deskHit.y-21.46)))*
        (1.-smoothstep(13.7,14.1,abs(deskHit.x)))*step(tilePoint.z,21.46);
      float stone=clamp(diffuseColor.r*2.1,.23,1.);
      outgoingLight+=stone*(vec3(.093,.079,.058)*streak+vec3(.17,.111,.051)*footlight);
      #include <opaque_fragment>`)
  }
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
      [s*1.956,1.745,0,.137,3.49,.561,trim],[s*hallPost.offset,1.52,.061,hallPost.width,3.04,.13,silver])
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
    // Passport reader on the passenger edge and a monitor on a swivel foot.
    parts.push([x-.31,1.193,21.75,.327,.009,.232,0x202b31],
      [x+.81,1.117,22.13,.316,.018,.193,silver],
      [x+.81,1.394,22.09,.452,.169,.025,0x2b3034],
      [x+.12,1.164,21.94,.201,.009,.023,trim])
    if(!shut)lights.push([x-.31,1.182,21.594,.119,.011,.012,0x92d7bc])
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
      // A shared open armrest between cushions and a matching end pair.
      for(const direction of j?[1]:[-1,1]){
        const x=u+k*direction*.3335
        parts.push([x,.512,d+.159,.044,.368,.074,silver],
          [x,.676,d-.041,.046,.044,.469,silver],
          [x,.712,d-.063,.059,.034,.427,trim],
          [x,.389,d+.079,.036,.135,.195,trim])
      }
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

export function apronLens(wide,x,z,side,along,pitch,length){
  if(Math.abs(x)>29+length||Math.abs(z)>36+length)return length
  for(let k=.1;k<length;k+=.12){
    const r=x+side*k,s=z+along*k,h=1.71-Math.sin(pitch)*k
    if(undercarriage(wide,r,s)||
       (Math.abs(r)<(wide?3.57:3.32)&&Math.abs(s)<(wide?35.6:34)&&h>1.96)||
       (Math.abs(s-doorZ)<.95&&r>footX&&r< -3.16))return Math.max(0,k-.22)
  }
  return length
}

export function walkScene(scene,a,plane,disc,cabin,maps,fields=[]){
  const reserve={fields,shared:[disc,...maps]}
  return airportVisit(scene,a.region,reserve,(mount,own)=>
    prepareVisit(scene,a,plane,disc,cabin,maps,mount,own))
}

async function prepareVisit(scene,a,plane,disc,cabin,maps,mount,own){
  const pilot=await captain()
  const root=group(mount,a.x,0,-a.s)
  root.add(pilot.model)
  root.rotation.y=-a.yaw
  const hall=waitingHall(mount,a,maps)
  const wide=a.model==='a380'
  const mobile=group(root),connected=group(root)
  airstairs(mobile,wide)
  let parked=false
  const station=group(mount),people=group(mount)
  station.visible=false
  const cabinDay=cabinReference(scene)
  let board,reflection,building,usedGate=false,fit,dock
  let lastX,lastS,lastYaw,lastStand
  function align(){
    if(lastX===a.x&&lastS===a.s&&lastYaw===a.yaw&&lastStand===a.ground.stand)return
    lastX=a.x;lastS=a.s;lastYaw=a.yaw;lastStand=a.ground.stand
    dock=gateAlignment(a)
    station.position.set(dock.x,0,-dock.s)
    station.rotation.y=-dock.yaw
    fit(dock)
  }
  if(a.full){
    const concourse=gateHall(station,a,maps)
    gateStairs(station)
    fit=bridgeFitter(jetway(connected,a,maps))
    airstairs(connected,wide)
    board=await travellers(people,disc,cabin)
    reflection=own(gateReflection(scene,concourse,people,pilot.model,!!a.wet))
    building=own(terminal(scene,station,concourse,pilot.model,board.sources,disc,a,maps[3]))
    await building.ready
  }
  // Looking in through L1 only requires the cross-aisle. Keep the upper
  // cabin and aft partitions inside the tapering outside shell.
  const vestibule=wide&&boxes(root,new T.MeshLambertMaterial(),[
    [-.07,floorHeight-.04,doorZ,6,.08,2.94,0x40495b],
    [0,floorHeight+2.17,doorZ,5.98,.12,2.94,0xebe4d8],
    [2.91,floorHeight+1.046,doorZ,.12,2.092,2.94,0xdbd7ce],
    [2.826,floorHeight+1.05,doorZ,.075,.054,.435,0x646667],
    ...[-1,1].map(side=>[0,floorHeight+1.04,doorZ+side*1.42,5.95,2.08,.08,0xd2cabd])
  ])
  // Non-circuit arrivals can also taxi to a stand. They do not build the terminal.
  const sources=board?.sources??await Promise.all([...party.map(([id])=>id),7].map(id=>captain(id)))
  if(!board){
    const wardrobe=group(root)
    wardrobe.visible=false
    for(const subject of sources)wardrobe.add(subject.model)
  }
  const {model}=pilot
  const pilotLight=captainLight(cabin,model,cabinDay)
  const shade=mesh(root,new T.PlaneGeometry(1.12,.9),new T.MeshBasicMaterial({
    color:0x0a0e18,transparent:true,depthWrite:false,map:disc,opacity:.79,polygonOffset:true,polygonOffsetFactor:-1}))
  shade.rotation.x=-Math.PI/2
  shade.layers.enable(5)
  const ray=new T.Vector3()
  // Sliver triangles on markings can get an unbounded slope bias with a
  // near plane of a few centimetres. Keep only the constant depth offset.
  const biases=new Map()
  const remember=({material})=>{
    if(material?.polygonOffset&&material.polygonOffsetFactor)biases.set(material,material.polygonOffsetFactor)
  }
  // The previous airport still exists until this one is fully ready. A
  // reference in the new bias map would keep the old materials alive.
  for(const child of scene.children)if(!child.userData.visit)child.traverse(remember)
  mount.traverse(remember)
  const cabinLens=cabinCamera()
  let previous=0,elapsed=0
  let operation,updateTurn,hatch,openHatch
  function show(on,guest,turn){
    if(operation)operation.visible=!!turn
    plane.hold.value=0
    if(turn){
      if(!operation){
        operation=group(root)
        hatch=group(operation)
        openHatch=airstairs(hatch,wide)
        updateTurn=playerTurn(operation,a,plane,sources,!!a.wet)
      }
      hatch.visible=!!turn.transfer?.door
      openHatch(turn.transfer?.door??0)
      updateTurn(turn)
    }
    people.visible=false
    station.visible=false
    if(on){
      root.position.set(a.x,0,-a.s)
      root.rotation.y=-a.yaw
    }
    if(!!plane.door.value!==on)for(const [m,bias] of biases)m.polygonOffsetFactor=on?0:bias
    root.visible=hall.visible=on
    plane.door.value=turn?+hatch.visible:+on
    if(on){
      cabin.position.copy(root.position);cabin.position.y+=floorHeight
      cabin.quaternion.copy(root.quaternion)
    }else if(guest&&usedGate){
      people.visible=true
      people.quaternion.copy(plane.root.quaternion)
      people.position.set(0,-5.5,0).applyQuaternion(people.quaternion).add(plane.root.position)
      board({airborne:true,flight:a,daylight:cabinDay,boardTime:72+a.time,x:0,z:0})
    }
  }
  function ensureMobile(){
    if(parked)return
    parkedStairs(mobile,wide,sources,!!a.wet)
    parked=true
  }
  function frame(camera,w){
    const {x,z,yaw,pitch,first,zone}=w
    const upper=zone==='upper',seated=zone==='cabin'||upper||zone==='internal',stairs=zone==='stairs'
    const bridge=zone==='bridge',gate=zone==='gate',entrance=zone==='entrance'
    const height=w.height
    mobile.visible=!w.jetway
    if(mobile.visible)ensureMobile()
    connected.visible=!!w.jetway
    station.visible=people.visible=usedGate=connected.visible
    if(usedGate){
      align()
      people.position.copy(root.position)
      people.quaternion.copy(root.quaternion)
      board(w,dock,a,cabinDay)
      building.frame(camera,w)
    }
    const local=walkerPosition(a,w,dock)
    model.position.set(local.x,height,local.z)
    model.rotation.y=Math.PI-w.facing+local.angle
    pilotLight(a,w)
    shade.position.set(local.x,height+.016,local.z)
    const atDoor=bridge&&x> -10&&z> -30
    cabin.visible=seated||atDoor||!wide&&(stairs||Math.hypot(x+3,z-doorZ)<28)
    if(vestibule)vestibule.visible=!seated&&!atDoor
    // The wing-root fairing and sealant lines sit inside the visual shell.
    // From the aisle, keep the wings, engines and real exterior beyond the liners.
    plane.hull.visible=!seated
    if(seated){
      model.visible=cabinLens.look(camera,w,cabin)>0
      shade.visible=model.visible&&zone!=='internal'
      if(model.visible){
        if(zone==='internal'){
          stairPose(pilot,w,model)
          model.position.y+=floorHeight
        }else pilot.pose(w)
      }
      return
    }
    cabinLens.reset()
    pilot.pose(w)
    const eye=worldPoint(a,local.x,local.z)
    camera.position.set(eye.x,w.height+(first?1.646:stairs?.871:1.07),eye.z)
    camera.rotation.set(pitch,local.angle-yaw-a.yaw,0,'YXZ')
    camera.getWorldDirection(ray)
    let length=first?0:stairs?3.58:w.distance
    let slope=0
    if(!first){
      // Retract the chase lens at bulkheads and when crossing the door.
      const side=-Math.sin(yaw)*Math.cos(pitch),along=Math.cos(yaw)*Math.cos(pitch)
      if(bridge||gate||entrance){
        const open=gate?gateOpen:bridge?bridgeOpen:entranceOpen
        for(let k=.03;k<=length;k+=.06){
          const v=z+along*k
          const h=height+1.71-Math.sin(pitch)*k-boardingHeight(zone,v)
          if(!open(x+side*k,v)||h<.23||bridge&&h>2.26){
            length=Math.max(0,k-.08)
            break
          }
        }
      }else if(zone==='terminal'){
        if(w.ride){
          // Stay inside the moving lift car, even while passing a floor.
          const [u,d]=w.ride.lift
          length=Math.abs(x+12-u)<.11&&Math.abs(z+92+d)<.11?.91:0
        }else if(w.ramp){
          const [,start,top]=w.ramp
          length=Math.min(length,2)
          for(let k=.03;k<=length;k+=.05){
            const d=-92-z-along*k
            if(Math.abs(x+12+side*k-w.track)>.66||d<start-.23||d>start+12.23){
              length=Math.max(0,k-.07);break
            }
          }
          slope=Math.atan2(-along*(levels[top]-levels[top-1]),12)
        }else for(let k=.03;k<=length;k+=.06){
          if(!terminalOpen(w.level,x+12+side*k,-92-z-along*k)){length=Math.max(0,k-.08);break}
        }
      }else if(zone==='hall'){
        const gate=hallEntrance(a)
        for(let k=.06;k<=length;k+=.085){
          const u=(eye.x-ray.x*k)*gate.side-331,t=eye.z-ray.z*k-gate.z
          if(u<.28||u>26.15||Math.abs(t)>21.45){length=Math.max(0,k-.12);break}
        }
      }else if(stairs&&side>0){
        const sill=wide?-3.79:-3.47
        length=Math.min(length,Math.max(0,(sill-x)/side))
      }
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
        const bearing=yaw-local.angle
        length=apronLens(wide,local.x,local.z,-Math.sin(bearing)*Math.cos(pitch),Math.cos(bearing)*Math.cos(pitch),pitch,length)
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
      camera.position.y=clamp(camera.position.y+(stairs?.48:.64)+bob*.026,w.height+.41,25)
      if(w.ramp||w.ride)camera.position.y=w.height+1.811-Math.tan(slope)*length+bob*.014
      camera.rotateX(w.ramp||w.ride?slope-.19-.5*pitch:stairs?-.065:-.149)
    }else camera.position.y=w.height+1.643+bob*.029
    camera.fov=(bridge?69:gate||zone==='terminal'?63:stairs?61:56)+(camera.aspect<1?12:0)
  }
  function exterior(w){
    // Keep the ramp, crew and bridge in their parked positions. The cabin
    // cutaway, layer 5 and indoor reflections belong to the walking camera.
    station.visible=false
    if(w?.turn){
      model.visible=shade.visible=mobile.visible=connected.visible=false
      if(vestibule)vestibule.visible=false
    }else if(w){
      mobile.visible=!w.jetway
      if(mobile.visible)ensureMobile()
      connected.visible=!!w.jetway
      if(w.jetway)align()
      model.visible=shade.visible=w.zone==='apron'||w.zone==='stairs'
    }
  }
  return {frame,show,exterior,reflection,terminal:building,sources,aboard:()=>usedGate}
}
