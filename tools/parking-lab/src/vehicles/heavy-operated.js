import * as T from 'three'
import {kit} from '../scenes/city/people.js'
import {heroPeople} from '../scenes/city/hero-people.js'
import {beadsGLSL} from '../scenes/free/glass-film.js'
import {heavyDrivers} from './heavy-drivers.js'
import {heavyHalfTrack,heavySpec} from './heavy-spec.js'
import {coachBody,stakeBody} from './intercity.js'
import {heavyCab} from './heavy-cabin.js'
import {cabDisplays} from './heavy-displays.js'

const V=T.Vector3,sides=[-1,1],black=0x14181c,trim=0x313741,grey=0x6a7175
const coated=b=>new T.Mesh(b.geometry(),new T.MeshPhongMaterial({vertexColors:true,shininess:17,specular:0x1f2427}))
export const drivingLamps=id=>id==='coach'?[1.014,.807,-6.056]:[1.027,.752,-6.038]
export function lampPoints(id){
  const [x,y,z]=drivingLamps(id)
  return p=>sides.map(d=>{
    const v=new V(d*x,y,z).applyEuler(new T.Euler(p.gradeAngle||0,-p.yaw,p.bankAngle||0,'YXZ'))
    return [v.x+p.x,v.y+(p.y||0),v.z+p.z]
  })
}

// Keep droplets fixed to the actual windscreen and remove water only
// inside each swept sector. Side panes retain water after the wipe.
function windows(bus){
  const material=new T.MeshPhongMaterial({color:0x354858,specular:0x677888,shininess:62,
    transparent:true,opacity:.43,side:T.DoubleSide,depthWrite:false,forceSinglePass:true})
  const water=material.userData.water={value:new T.Vector3(0,0,0)}
  material.customProgramCacheKey=()=>bus?'coachRain':'truckRain'
  material.onBeforeCompile=s=>{
    s.uniforms.windowRain=water
    const fields='varying vec3 panePoint;\n'
    s.vertexShader=fields+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npanePoint=position;')
    s.fragmentShader=fields+beadsGLSL+'uniform vec3 windowRain;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float front=step(panePoint.z,-5.39);
      float wet=windowRain.x;
      float edge=1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);
      diffuseColor.a=opacity+.16*edge*edge;
      if(wet>.01){
        vec2 at=vec2(mix(panePoint.z,panePoint.x,front),panePoint.y);
        vec2 local=at-vec2(at.x<.04?-1.064:.021,${bus?'1.796':'1.855'});
        float angle=atan(local.y,local.x);
        float valid=step(.124,length(local))*step(length(local),1.02)*step(.028,angle)*step(angle,1.274);
        float swept=step(angle,.028+windowRain.y*1.253);
        wet*=1.-front*valid*max(swept,windowRain.z)*.991;
        vec3 lens=bead(at*vec2(48.,44.),wet);
        outgoingLight=mix(outgoingLight,vec3(.085,.11,.131)+beadLight(lens.xy),lens.z);
        diffuseColor.a+=lens.z*.72;
      }
      #include <opaque_fragment>`)
  }
  return material
}

function fitting(bus,body,hardware,leaves){
  const b=kit(),arms=[]
  for(const side of sides){
    const x=side<0?-1.064:.021
    const y=bus?1.796:1.855,z=bus?-5.971:-5.816
    const root=new T.Group(),blade=kit()
    root.position.set(x,y,z)
    root.rotation.x=bus?.14:.23
    for(const off of [-.013,.013])blade.tube([.024,off,.004],[.606,.021+off,0],.008,black)
    blade.box(.565,.018,-.016,.903,.023,.018,black)
    blade.box(.563,.022,-.022,.625,.008,.009,grey)
    blade.box(.554,.018,-.003,.078,.033,.043,trim)
    blade.cyl(0,0,.01,.024,.024,.054,black,0,Math.PI/2)
    const part=coated(blade)
    root.add(part);arms.push(part);body.add(root)
    const leaf=leaves[+(side>0)],door=kit()
    if(bus){
      const z=side<0?-4.877:.794
      const lo=side<0?.385:.493
      for(const dir of sides){
        door.box(1.248,(3.29+lo)/2,z+dir*.387,.063,3.29-lo,.044,black)
        b.box(1.223,(3.29+lo)/2,z+dir*.416,.068,3.29-lo,.034,trim)
      }
      for(const [y,h] of [[lo+.045,.099],[1.796,.115],[3.253,.083]])door.box(1.248,y,z,.067,h,.819,black)
      door.box(1.244,lo+.204,z,.069,.32,.798,trim)
      door.box(1.289,1.786,z+.211,.034,.046,.223,grey)
      door.tube([1.189,.932,z-.29],[1.189,2.044,z-.29],.018,0xe6a432,12)
      for(const y of [.932,1.786,2.044]){
        door.tube([1.189,y,z-.29],[1.239,y,z-.378],.021,black)
        door.cyl(1.189,y,z-.29,.023,.023,.045,black)
      }
      const glass=new T.Mesh(new T.PlaneGeometry(.773,3.17-lo),hardware)
      glass.rotation.y=Math.PI/2;glass.position.set(1.245,(3.17+lo)/2+.046,z)
      leaf.add(glass)
      for(let j=0;j<4;j++){
        const x=1.107-j*.201,h=lo+j*(side<0?.218:.314)
        b.box(x,h,z,.209,.115,.81,trim)
        b.box(x+.093,h+.061,z,.028,.016,.81,0xffbc30)
        b.box(x-.104,h+.103,z,.022,.245,.81,black)
      }
    }else{
      leaf.position.set(side*1.177,0,-5.257)
      // The textured exterior moves with this inner card and arm rest.
      for(const child of leaf.children)child.position.copy(leaf.position).negate()
      door.box(-side*.049,1.47,.672,.103,.642,1.314,trim)
      door.box(-side*.118,1.675,.701,.12,.065,.627,black)
      door.box(-side*.136,1.538,.812,.064,.094,.295,grey)
      door.box(-side*.069,1.889,.713,.078,.278,1.309,padColor,0,-.19)
      door.box(-side*.094,1.786,.713,.078,.242,1.309,trim)
      door.box(-side*.135,1.665,.512,.086,.019,.252,grey)
      for(let k=0;k<4;k++)door.box(-side*.135,1.678,.429+.055*k,.048,.013,.037,black)
      door.box(-side*.154,1.238,.779,.038,.151,.799,black)
      for(let k=0;k<6;k++)door.box(-side*.107,1.177+k*.028,.191,.036,.014,.169,black)
      door.tube([-side*.141,1.389,.487],[-side*.141,1.709,.634],.025,trim,14)
      b.box(side*1.049,1.632,-5.39,.127,.606,.445,trim)
      door.box(-side*.037,2.426,1.343,.07,.769,.039,black)
      door.box(-side*.028,2.316,.012,.052,.928,.019,black)
      for(let i=0;i<3;i++){
        b.box(side*1.122,.52+i*.251,-5.12,.179,.029,.422,grey)
        for(let k=-3;k<=3;k++)b.box(side*1.125,.538+i*.251,-5.12+.051*k,.157,.009,.018,black)
      }
    }
    leaf.add(coated(door))
    // Rolled aperture trims, visible when glancing sideways from the cab.
    if(bus){
      b.tube([side*1.177,1.59,-5.601],[side*1.133,3.254,-5.389],.05,0x6c7375,14)
      b.box(side*1.233,2.493,-5.288,.039,1.461,.041,black)
      b.box(side*1.222,1.892,-5.432,.045,.106,.306,trim)
      b.box(side*1.136,2.34,-4.434,.08,1.885,.105,trim)
    }else{
      b.tube([side*1.098,1.735,-5.55],[side*1.059,2.801,-5.287],.056,0x999994,14)
      b.box(side*1.064,2.37,-3.74,.098,1.062,.313,trim)
    }
  }
  if(bus){
    // Separate sealed baggage well. Opening the hatch exposes the bags.
    b.box(.948,.387,-1.185,.569,.059,3.102,black)
    b.box(.948,1.416,-1.185,.569,.041,3.102,black)
    b.box(.729,.902,-1.185,.044,1.035,3.123,trim)
    for(const z of [-2.736,.345])b.box(.966,.902,z,.536,1.061,.027,trim)
    b.box(-1.172,1.474,-4.814,.082,.847,.812,trim)
    b.box(-1.086,1.766,-4.841,.176,.071,.681,black)
    b.box(0,3.162,-5.186,2.253,.207,.32,0xaca99e)
    b.box(1.139,1.073,-5.485,.164,1.23,.345,trim)
    b.box(.825,1.059,-5.608,.676,1.298,.209,trim)
  }else{
    b.box(0,1.098,-4.485,2.273,.122,1.861,black)
    b.box(0,1.414,-5.337,2.223,.551,.177,trim)
    b.box(0,2.803,-5.113,2.149,.079,.491,0x737573)
    b.box(0,1.479,-3.864,2.143,.223,.579,0x24313b)
    b.box(0,1.608,-3.864,2.143,.087,.584,0x807967)
    b.egg(.813,1.742,-3.814,.269,.087,.211,0xb2b0a9)
    for(let i=0;i<3;i++){
      b.box((i-1)*.672,2.778,-5.082,.673,.244,.32,0x737573)
      b.box((i-1)*.672,2.716,-4.909,.157,.029,.018,trim)
    }
  }
  body.add(coated(b))
  return arms
}
const padColor=0x242831

// Cargo is built once on loading, strapping or uncovering. The canopy
// follows alternating ribs around a ridge instead of a flat lid.
function cargo(d){
  const b=kit()
  if(d.heavy==='coach'){
    const tints=[0x544767,0x805543,0x445761,0x343e4f,0x73533e,0x536553]
    for(let i=0;i<Math.min(22,d.baggage);i++){
      const y=.619+.412*Math.floor(i/11),z=-2.581+(i%11)*.265
      b.box(.999,y,z,.458,.381,.254,tints[i%tints.length])
      b.box(.999,y+.19,z,.162,.045,.028,black)
      for(const a of sides)b.box(1.233,y,z+a*.073,.011,.379,.01,grey)
    }
  }else{
    const steel=d.cargo==='steel',vegetables=d.cargo==='produce'
    if(steel){
      for(let j=0;j<4;j++)for(let i=0;i<8;i++){
        const x=-.936+i*.267,y=1.552+j*.24
        b.add(new T.CylinderGeometry(.127,.127,8.872,12),grey,x,y,1.251,0,Math.PI/2)
        b.cyl(x,y,5.691,.099,.099,.014,black,0,Math.PI/2)
      }
    }else for(let j=0;j<4;j++)for(let i=0;i<3;i++)for(let k=0;k<8;k++){
      const x=(i-1)*.703,y=1.58+j*.504,z=-2.607+k*1.094
      const c=vegetables?[0x2d613d,0x285448,0x38683a]:[0xad824f,0xb99561,0xb68757]
      b.box(x,y,z,.691,.491,1.075,c[(k+j+i)%3])
      if(vegetables){
        b.box(x,y+.212,z,.705,.056,1.088,0x193d2c)
        if(i!==1)b.box(x+Math.sign(x)*.347,y+.118,z,.012,.059,.288,0x132923)
      }else b.box(x,y,z,.696,.497,.067,0xd7bd86)
    }
    if(d.strapped)for(let k=0;k<5;k++){
      const z=-2.483+k*1.856,y=steel?2.403:3.351
      for(const side of sides){
        b.box(1.096*side,(1.28+y)/2,z,.035,y-1.28,.093,0xc55b19)
        b.box(1.128*side,1.842,z,.036,.174,.126,grey)
      }
      b.box(0,y,z,2.174,.027,.093,0xc55b19)
    }
    if(d.tarp){
      const g=new T.PlaneGeometry(1,1,20,36),p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)*2,v=p.getY(i)*2,z=1.285+v*4.74
        const h=3.914-.15*Math.abs(u)**2-.025*Math.sin(z*6.4)**2
        if(Math.abs(u)>.999)p.setXYZ(i,Math.sign(u)*(1.167+.023*Math.sin(17*z)),1.87,z)
        else if(Math.abs(v)>.999)p.setXYZ(i,u*1.227,2.,1.28+v*4.498)
        else p.setXYZ(i,u*1.276,h,z)
      }
      g.computeVertexNormals();b.add(g,0x1e5354,0,0,0)
    }
  }
  const mesh=coated(b)
  mesh.material.side=T.DoubleSide
  mesh.castShadow=true
  return mesh
}

// Dedicated instance streams use the same photographed skin, registration
// and rim atlas as through traffic. No duplicate traffic vehicle or wheel
// when the player takes the keys, and no second GPU copy of the maps.
export function operatedHeavy(id,parts,textures){
  const {surface,finish,shadow,rim,radius}=parts
  const spec=heavySpec(id),bus=id==='coach'
  const group=new T.Group(),body=new T.Group(),driver=new T.Group(),passengers=new T.Group()
  group.name=bus?'长途客车 · 玩家':'四轴高栏货车 · 玩家'
  group.add(body)
  body.add(driver,passengers)
  const solid=surface(),pane=surface(),glass=windows(bus)
  const leaves=[new T.Group(),new T.Group()]
  leaves[0].name=bus?'客车前门':'左门'
  leaves[1].name=bus?'客车中门':'右门'
  body.add(...leaves)
  solid.driving=true
  if(bus){solid.hatch=surface();coachBody(solid,pane,2)}
  else{
    solid.doors=leaves.map(()=>({...surface(),pane:surface()}))
    stakeBody(solid,2,pane)
  }
  const tint=new T.Color(bus?0x196080:0xa32b26),partsList=[]
  function install(parent,geometry,count=1){
    const shell=new T.InstancedMesh(geometry,finish,count)
    geometry.setAttribute('trafficState',new T.InstancedBufferAttribute(new Float32Array(count*4),4))
    geometry.setAttribute('trafficLight',new T.InstancedBufferAttribute(new Float32Array(count),1))
    for(let i=0;i<count;i++)shell.setColorAt(i,tint)
    shell.castShadow=shell.receiveShadow=true
    parent.add(shell)
    partsList.push(shell)
    return shell
  }
  install(body,solid.build())
  body.add(new T.Mesh(pane.build(),glass))
  let hatch
  if(bus){
    hatch=new T.Group()
    hatch.name='行李舱门'
    hatch.position.set(1.27,1.425,0)
    install(hatch,solid.hatch.build()).position.copy(hatch.position).negate()
    body.add(hatch)
  }else for(const [i,m] of solid.doors.entries()){
    install(leaves[i],m.build())
    leaves[i].add(new T.Mesh(m.pane.build(),glass))
  }
  const wheels=install(group,rim,bus?6:12)
  wheels.name='独立轮组'
  const {w,l,track,rearTrack,rear,axles,steering}=spec
  const a=w*1.54,b=l*1.25
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),shadow,1)
  shade.geometry.setAttribute('trafficState',new T.InstancedBufferAttribute(
    new Float32Array([-track*.5/a,axles[0]/b,rearTrack*.5/a,(l*.5-rear)/b]),4))
  shade.setMatrixAt(0,new T.Matrix4().makeScale(a,1,b));shade.position.y=.007
  group.add(shade)
  const arm=fitting(bus,body,glass,leaves)
  const cab=heavyCab(bus,textures)
  body.add(cab.frame)
  const back=new T.Group(),rearLight=new T.MeshBasicMaterial({color:0xfff8d7})
  for(const s of sides){
    const m=new T.Mesh(new T.BoxGeometry(bus?.11:.092,bus?.046:.058,.021),rearLight)
    m.position.set(s*(bus?1.11:.765),bus?1.165:.954,bus?5.874:5.951)
    back.add(m)
  }
  body.add(back)
  const displays=cabDisplays(body,cab,bus)
  const axle=new T.Object3D()
  const identity=new T.Matrix4()
  let payload,manifest,operator,seated,people,previous=-1,swept=0
  const eyes=new V(...cab.p.eye),look=new V(),up=new V()
  function passengersAt(models,d,now,show){
    passengers.visible=!!(bus&&show&&d.passengers&&models)
    if(!passengers.visible||now>=previous&&now-previous<.18)return
    previous=now
    seated??=heroPeople(passengers,models)
    seated.begin()
    const faces=['visitor','resident','mei','elder','casual','kenji']
    const rows=[1,2,4,5,7,10]
    for(let i=0;i<Math.min(6,d.passengers);i++){
      const z=-4.12+rows[i]*.853-.236
      seated.add(faces[i],80000+i,{x:(i%2?1:-1)*(i%3?.904:.476),y:1.632,z,yaw:0},0,now,0,false,
        .08*Math.sin(now+i),{sit:1,seatHeight:.454,scale:.958,phone:i===1})
    }
    seated.end()
    passengers.traverse(o=>{
      if(o.name==='Pedestrian contact')o.visible=false
      if(o.isMesh)o.receiveShadow=o.castShadow=false
    })
  }
  function update(d,q,models,exposure){
    const s=d.state,v=d.model,pose=s.pose
    group.position.set(pose.x,pose.y||0,pose.z)
    group.rotation.set(pose.gradeAngle||0,-pose.yaw,pose.bankAngle||0,'YXZ')
    body.position.y=s.roadRide?.heave||0
    body.rotation.set((s.pitchMotion||0)+(s.roadRide?.pitch||0),0,(s.rollMotion||0)+(s.roadRide?.bank||0),'YXZ')
    const k=v.steerCurve||0
    let n=0
    for(const [i,z] of axles.entries())for(const side of sides){
      const half=heavyHalfTrack(spec,i),turn=i<steering
      const angle=turn?Math.atan2((l/2-rear-z)*k,1-side*half*k):0
      const hub=2*i+ +(side>0)
      const theta=s.roll[hub]||0,lift=s.roadRide?.tyres[hub]||0
      for(let j=0;j<(turn?1:2);j++){
        const flat=d.fault==='tyre'&&i===0&&side===1
        axle.position.set((half-j*.306)*side,(flat?radius*.777:radius)+lift,z)
        axle.rotation.set(theta*side,(side<0?Math.PI:0)-angle,0,'YXZ')
        axle.scale.set(1,1,1)
        axle.updateMatrix()
        if(flat){
          const m=axle.matrix.elements
          m[1]*=.777;m[5]*=.777;m[9]*=.777
        }
        wheels.setMatrixAt(n++,axle.matrix)
      }
    }
    wheels.instanceMatrix.needsUpdate=true
    wheels.boundingSphere=null
    const signal=[0,-1,1,3][s.indicatorBits||0]||0
    const beam=s.headlampMode==='high'?2:s.headlampMode==='low'?1:0
    for(const mesh of partsList){
      const {trafficState,trafficLight}=mesh.geometry.attributes
      for(let i=0;i<mesh.count;i++){
        trafficState.setXYZW(i,signal,+!!(q.footBrake||d.serviceBrake),v.id%32,2+beam)
        trafficLight.setX(i,exposure)
      }
      trafficState.needsUpdate=trafficLight.needsUpdate=true
    }
    back.visible=s.gear==='R'
    cab.rotor.rotation.z=-s.wheel*Math.PI/180
    const stroke=s.wiperStroke||0
    for(const blade of arm)blade.rotation.z=.028+stroke*1.253
    swept=stroke>.92?1:Math.max(0,swept-(q.dt||0)*.54)
    glass.userData.water.value.set(q.rain||0,stroke,swept)
    for(const [i,leaf] of leaves.entries()){
      const name=i?'middle':'front'
      const a=Math.max(d[name]||0,d.walkDoor===name?d.walkOpening||0:0)
      if(bus)leaf.position.set(.143*Math.min(1,a*4),0,.891*Math.max(0,(a-.18)/.82))
      else leaf.rotation.y=(i?1:-1)*a*1.093
    }
    if(hatch)hatch.rotation.z=d.luggageOpen?1.39:0
    const next=bus?d.baggage:[d.cargo,d.load,d.strapped,d.tarp].join()
    if(next!==manifest){
      manifest=next
      if(payload){payload.removeFromParent();payload.geometry.dispose();payload.material.dispose();payload=null}
      if(bus?d.baggage:d.load){
        payload=cargo(d)
        payload.name=bus?'行李':'货物'
        body.add(payload)
      }
    }
    displays.group.visible=false
    people=models
  }
  function draw(s,d,q,config,aspect,paint,perspective,compact){
    const seated=!config.walk&&config.view===0
    driver.visible=!seated&&!config.walk&&!d.walking
    if(driver.visible&&people?.kenji){
      operator??=heavyDrivers(driver,people)
      operator.draw(d.model,identity,q.time,1)
      operator.finish()
    }
    passengersAt(people,d,q.time,!seated||Math.abs(config.look||0)>=.82||d.front||d.middle)
    glass.opacity=seated?.058:.47
    if(!seated)return false
    const yaw=config.look||0,pitch=(config.headPitch||0)-.285
    const showPassengers=passengers.visible
    // The heated mirrors and passenger camera can see the whole exterior.
    displays.update(s,d,q,paint,compact)
    const eye=eyes.fromArray(cab.p.eye)
    eye.y+=d.eyeHeight||0
    body.localToWorld(eye)
    look.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
    look.transformDirection(body.matrixWorld).add(eye)
    up.set(0,1,0).transformDirection(body.matrixWorld)
    const fov=Math.min(115,Math.max(78,2*Math.atan(.776*aspect)*180/Math.PI))
    const camera=perspective(eye,look,fov,aspect,up)
    if(Math.abs(yaw)<.82)passengers.visible=false
    try{paint(camera,null,true);displays.sight.project(camera)}
    finally{passengers.visible=showPassengers}
    return true
  }
  function dispose(){
    displays.dispose()
    operator?.dispose();seated?.dispose()
    group.removeFromParent()
    const local=new Set()
    group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose()
      if(o.isMesh){
        local.add(o.geometry)
        if(o.material!==finish&&o.material!==shadow){
          local.add(o.material)
          if(o.material.map)local.add(o.material.map)
        }
      }
    })
    for(const m of local)m.dispose()
    group.clear()
  }
  return {group,body,cab,displays,draw,dispose,update}
}
