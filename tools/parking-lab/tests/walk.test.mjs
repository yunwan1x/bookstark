import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {fleet,drivable} from '../src/vehicles/fleet.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {createCity} from '../src/scenes/city/city-sim.js'
import {bay,hingeX,hingeZ,taxiOffset} from '../src/scenes/city/taxi-boarding.js'
import {parkingBudget} from '../src/rendering/parking-budget.js'
import {walkInput} from '../src/walk/input.js'
import {updateTaxi} from '../src/scenes/city/street-traffic.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {GLTFLoader}=await import('../vendor-local/examples/jsm/loaders/GLTFLoader.js')
const {exteriorBody}=await import('../src/vehicles/cars.js')
const {walkSpace,localPoint,distance}=await import('../src/walk/space.js')
const {walkMotion,dismount}=await import('../src/walk/motion.js')
const {walkCamera}=await import('../src/walk/stage.js')
const {fittings}=await import('../src/walk/fittings.js')
const {clone}=await import('../vendor-local/examples/jsm/utils/SkeletonUtils.js')
const {frontDoor,doorFrame,splitShell,doorAngles,landingOffset}=await import('../src/walk/door.js')
const {driverActor}=await import('../src/walk/driver.js')
const {streetProps}=await import('../src/scenes/city/street-props.js')
const {Batch}=await import('../src/scenes/city/geom.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
const {pose}=await import('../src/scenes/city/route.js')
const {parkEntrance}=await import('../src/scenes/city/building-plan.js')
hooks.deregister()

const cars=fleet.filter(drivable),car=cars[0]
const origin={x:0,z:0,y:0,yaw:0}
const openSpace=()=>walkSpace({car,state:{pose:{...origin}},layout:{}})
const start=()=>{
  const space=openSpace(),q=walkMotion(space,space.exit(),car)
  for(let i=0;i<10;i++)q.advance(.24)
  assert.equal(q.phase,'walk')
  return q
}
const close=(a,b,r=1e-4)=>assert.ok(Math.abs(a-b)<r,a+' vs '+b)

test('all stock starts respect the actual door arc, opposite door and no-exit alley',()=>{
  for(const car of cars)for(let i=0;i<scenes.length;i++){
    const layout=makeLayout(i,car),before={...layout.start}
    const space=walkSpace({car,layout,state:{pose:layout.start}})
    const out=space.exit()
    if(i===20){assert.equal(out,null);continue}
    assert.equal(out.side,i===17?1:-1)
    assert.ok(space.open(out.door.x,out.door.z))
    assert.deepEqual(layout.start,before)
    const end=dismount(layout.start,car,out,1)
    close(end.x,out.door.x);close(end.z,out.door.z)
    close(end.yaw,layout.start.yaw);close(end.swing,0)
    const q=walkMotion(space,out,car)
    for(const u of [.12,.36,.67,1]){
      q.progress=u
      const view=walkCamera(q,q.actor(),1.776,16/9,!layout.outdoor)
      assert.ok(view.eye.distanceTo(view.aim)>.25)
      assert.ok(Number.isFinite(view.fov)&&view.show)
    }
  }
})

test('both front doors preserve the stock mesh, texture attributes and parked car geometry',()=>{
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  function area(g){
    const p=g.attributes.position,index=g.index.array
    let sum=0
    for(let i=0;i<index.length;i+=3){
      a.fromBufferAttribute(p,index[i])
      b.fromBufferAttribute(p,index[i+1]).sub(a)
      c.fromBufferAttribute(p,index[i+2]).sub(a)
      sum+=b.cross(c).length()*.5
    }
    return sum
  }
  for(const car of cars){
    const source=exteriorBody(car).body,parked=new T.Mesh(source),original=area(source)
    for(const side of [-1,1]){
      const player=new T.Group(),body=new T.Mesh(source)
      player.add(body)
      const hinge=frontDoor(car,player,doorFrame(car,side))
      assert.equal(body.geometry,source)
      hinge.swing(side*.93)
      const moving=player.getObjectByName('Front door').children[0].geometry
      assert.notEqual(body.geometry,source)
      assert.equal(parked.geometry,source)
      assert.ok(moving.index.count>800)
      assert.deepEqual(Object.keys(moving.attributes),Object.keys(source.attributes))
      close(area(body.geometry)+area(moving),original,1e-4)
      hinge.swing(0)
      assert.equal(body.geometry,source)
      hinge.swing(side*.81)
      hinge.dispose()
      assert.deepEqual(player.children,[body])
      assert.equal(body.geometry,source)
    }
  }
})

test('height samples include sloped kerbs and instances, movement slides without tunnelling',()=>{
  const world=new T.Group()
  const step=new T.Mesh(new T.BoxGeometry(3,.156,4))
  step.position.set(4,.078,0)
  const wall=new T.InstancedMesh(new T.BoxGeometry(.047,2.4,6),undefined,1)
  wall.setMatrixAt(0,new T.Matrix4().makeTranslation(5,1.2,0))
  world.add(step,wall)
  const space=walkSpace({world,car,layout:{outdoor:true},state:{pose:{...origin}}})
  const p={x:2,y:0,z:0}
  space.move(p,5,1)
  assert.ok(p.x>4.58&&p.x<4.718)
  close(p.z,1);close(p.y,.156)
  assert.ok(!space.eyeClear(5,1.58,0))
  assert.ok(space.eyeClear(5,2.69,0))
  space.move(p,-12,0)
  assert.ok(p.x>car.w/2+.28)
  assert.ok(!space.open(23,0))
  assert.ok(space.open(3,2))
  step.rotation.z=.036
  space.rebuild()
  assert.ok(space.height(4.4,0)>space.height(3.6,0))
})

test('free camera is detached, orbit is automatic, movement can be cancelled and the return walks around a parked car',()=>{
  const q=start(),{space,person}=q,before={...person}
  q.modeTo('free')
  q.advance(.21,{forward:1,rise:1})
  assert.deepEqual(person,before)
  assert.ok(q.fly.y>2)
  assert.equal(walkCamera(q,q.actor(),1.776,1.72,true).show,true)
  q.modeTo('orbit')
  const prev=q.azimuth
  q.advance(.2,{right:1})
  assert.notEqual(q.azimuth,prev)
  assert.deepEqual(person,before)
  q.modeTo('eyes')
  assert.equal(walkCamera(q,q.actor(),1.776,1.72,true).show,false)
  q.autoMove()
  q.advance(.2)
  assert.ok(q.auto&&distance(person,before)>.1)
  q.advance(.2,{right:-1})
  assert.ok(!q.auto)
  q.modeTo('follow')
  Object.assign(person,localPoint(space.anchor,car.w,0))
  q.back()
  assert.ok(q.trail.length>=2)
  q.advance(.08,{forward:1})
  assert.equal(q.trail,null)
  q.back()
  const phases=new Set()
  for(let i=0;i<460&&q.phase!=='done';i++){
    q.advance(1/45)
    phases.add(q.phase)
    assert.ok(space.open(person.x,person.z))
  }
  assert.equal(q.phase,'done')
  assert.deepEqual([...phases],['walk','align','in','done'])
  close(distance(person,before),0)
})

test('slow inspection recovers full resolution, automatic walk stops at a wall and distant return does not cross it',()=>{
  const q=start(),b=parkingBudget(),cfg={parkingQuality:1,view:2,walk:{q},expand:-1}
  q.turn(-q.azimuth,0);q.autoMove()
  q.advance(.12)
  assert.ok(b.plan({v:0},cfg,0,true).compact)
  for(let i=0;i<50;i++)q.advance(.2)
  assert.equal(q.auto,false)
  assert.ok(q.person.z< -8.6&&q.person.z> -9.1)
  assert.equal(b.plan({v:0},cfg,1,true),null)
  q.person.x=18
  q.back()
  assert.equal(q.phase,'return')
  for(let i=0;i<12;i++)q.advance(.2)
  assert.equal(q.phase,'done')
  const second=walkMotion(q.space,q.out,car)
  second.advance(.23)
  second.back()
  second.advance(.24)
  assert.equal(second.phase,'done')
})

test('the street remains active during observation without moving, grading or controlling the car',()=>{
  const sim=createCity(car)
  const space=walkSpace({layout:{city:true,outdoor:true},state:{highway:sim},car})
  const q=walkMotion(space,space.exit(),car)
  const before={...sim.ego},clock=sim.time,grades=JSON.stringify(sim.city.events)
  for(let i=0;i<90;i++)sim.observe(.1)
  close(sim.time-clock,9,.018)
  for(const k of ['x','y','z','yaw','wheel','s','v'])close(sim.ego[k],before[k])
  assert.equal(JSON.stringify(sim.city.events),grades)
  assert.ok(space.open(0,-16))
  assert.ok(!space.open(0,-96))
  const watcher=space.viewer(q)
  watcher.register({x:sim.origin.x-3,y:0,z:sim.origin.z-2},.27)
  assert.ok(!space.open(-3,-2))
  assert.ok(space.open(-3,-3))
  sim.begin(true)
  const exam=sim.time
  sim.observe(1)
  assert.equal(sim.time,exam)
})

const models={}
const {self,createImageBitmap}=globalThis
try{
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  const loader=new GLTFLoader()
  for(const name of ['jacket','knit','bakes','cup','chalkboard','geranium','basketbike','paystation','cart','apples','bench']){
    const driver=name==='jacket'||name==='knit'
    const bytes=await readFile(new URL('../assets/'+(driver?'drivers/':'city/')+name+'.glb',import.meta.url))
    assert.ok(bytes.byteLength<(driver?716800:163840))
    models[name]=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  }
}finally{Object.assign(globalThis,{self,createImageBitmap})}

test('the two driver meshes blink on elapsed time, with movement confined to both eyes',()=>{
  for(const key of ['jacket','knit']){
    const {body,pose}=driverActor(clone(models[key].scene))
    const lid=body.morphTargetDictionary.Blink
    assert.ok(Number.isInteger(lid))
    const influence=body.morphTargetInfluences
    const sample=(time,travel=0,motion=0)=>{
      pose({time,travel,motion})
      return influence[lid]
    }
    assert.equal(sample(0),0)
    const closing=sample(2.34)
    assert.ok(closing>0&&closing<1)
    assert.equal(sample(2.34,4.85,1),closing)
    assert.equal(sample(2.39),1)
    const opening=sample(2.45)
    assert.ok(opening>0&&opening<1)
    assert.equal(sample(2.55),0)
    const delta=body.geometry.morphAttributes.position[lid],point=new T.Vector3()
    const sides=[0,0]
    for(let i=0;i<delta.count;i++){
      if(point.fromBufferAttribute(delta,i).lengthSq()<1e-10)continue
      body.getVertexPosition(i,point)
      assert.ok(point.y>(key==='jacket'?1.57:1.47)&&Math.abs(point.x)<.083)
      sides[Number(point.x>0)]++
    }
    assert.ok(sides.every(n=>n>=16))
  }
})

test('both shipped skins remain grounded across a full stride and plant the first foot before leaving the seat',()=>{
  for(const key of ['jacket','knit']){
    const actor=driverActor(clone(models[key].scene))
    const {body,sides}=actor,point=new T.Vector3(),hips=actor.model.getObjectByName('hips')
    assert.equal(body.skeleton.bones.length,21)
    assert.ok(body.geometry.index.count/3<22000)
    for(let i=0;i<24;i++){
      const dy=actor.pose({time:i/24,travel:actor.cycle*i/24,motion:1})
      let lo=Infinity,hi=-Infinity
      for(let j=0;j<body.geometry.attributes.position.count;j++){
        body.getVertexPosition(j,point)
        lo=Math.min(lo,point.y+dy);hi=Math.max(hi,point.y+dy)
      }
      assert.ok(lo>-.006&&lo<.005)
      assert.ok(hi>actor.height-.095&&hi<actor.height+.04)
    }
    // A looping stride must recover the same joint roll after arbitrary
    // poses, including the frames between lifting the two feet.
    const frame={time:0,travel:0,motion:1}
    actor.pose(frame)
    const saved=body.skeleton.bones.map(b=>b.quaternion.clone())
    for(let i=1;i<=128;i++)actor.pose({...frame,travel:actor.cycle*i/32})
    body.skeleton.bones.forEach((b,i)=>close(b.quaternion.dot(saved[i]),1,1e-6))
    actor.pose({},x=>x>0?.153:0)
    const ankle=s=>point.setFromMatrixPosition(s.leg.tip.matrixWorld).y
    close(ankle(sides[1])-ankle(sides[0]),.153,.011)
    for(const side of [-1,1]){
      const space=openSpace(),out=space.exit(side)
      const contact=sides.find(s=>s.d===-side)
      const trailing=sides.find(s=>s.d===side)
      const p=dismount(origin,car,out,.41)
      actor.pose(p)
      close(ankle(contact),contact.leg.rest.y,.01)
      assert.ok(ankle(trailing)>ankle(contact)+.15)
      assert.ok(hips.position.y<.54)
      for(let i=0;i<=20;i++){
        actor.pose(dismount(origin,car,out,i/20))
        for(const b of body.skeleton.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite))
      }
    }
  }
})

test('在高低路缘上下车时先落地的脚独立承重，坐姿随车身横坡调整',()=>{
  const point=new T.Vector3()
  for(const key of ['jacket','knit']){
    const actor=driverActor(clone(models[key].scene))
    for(const car of cars)for(const side of [-1,1]){
      const frame=doorFrame(car,side),angle=doorAngles[0]
      const {leg}=actor.sides.find(s=>s.d===-side)
      for(const rise of [.16,.12,-.12]){
        const out={frame,side,angle,spread:landingOffset(frame,angle),door:{...origin,y:rise}}
        const tilted=dismount({...origin,bankAngle:Math.atan(.04)},car,out,0)
        close(tilted.y,tilted.x*.04)
        for(const u of [.41,.5,.58,.5,.41]){
          const p=dismount(origin,car,out,u)
          const height=(x,z)=>side*(p.x-x*Math.cos(p.yaw)+z*Math.sin(p.yaw))>car.w*.5+.07?rise:0
          const dy=actor.pose(p,(x,z)=>height(x,z)-p.y)
          const ankle=point.setFromMatrixPosition(leg.tip.matrixWorld).y
          close(ankle+dy+p.y,leg.rest.y+rise,.003)
        }
      }
    }
  }
})

test('both skins clear the sill and hold the inside face of each moving window',()=>{
  const up=new T.Vector3(0,1,0),ray=new T.Raycaster(),v=new T.Vector3(),dir=new T.Vector3()
  const glass=new T.MeshBasicMaterial({side:T.DoubleSide})
  const actors=['jacket','knit'].map(key=>driverActor(clone(models[key].scene)))
  for(const car of cars)for(const side of [-1,1]){
    const frame=doorFrame(car,side)
    const {door,shell}=splitShell(exteriorBody(car).body,frame)
    const mesh=new T.Mesh(door,glass)
    dir.set(-side,0,0)
    for(const actor of actors){
      const {body}=actor,{skinIndex}=body.geometry.attributes
      const shoes=[],hand=[]
      for(let i=0;i<skinIndex.count;i++){
        const {name}=body.skeleton.bones[skinIndex.getX(i)]
        if(/^(foot|toe)/.test(name))shoes.push(i)
        if(name===(side<0?'wristR':'wristL'))hand.push(i)
      }
      for(const angle of [doorAngles[0],doorAngles.at(-1)]){
        const out={frame,side,angle,spread:landingOffset(frame,angle),door:origin}
        for(const u of [.17,.22,.27,.31,.34,.55,.59,.62]){
          const p=dismount(origin,car,out,u),dy=actor.pose(p)
          const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
          const label=[car.id,side,actor.height,angle,u].join(' / ')
          let outer=-Infinity,finger=0
          for(const i of u<.5?shoes:hand){
            body.getVertexPosition(i,v)
            const x=p.x-c*v.x+s*v.z,y=v.y+dy+.003,z=p.z-s*v.x-c*v.z
            if(u<.5){
              if(Math.abs(side*x-car.w*.427)<.084)assert.ok(y>frame.sill+.045,label)
              continue
            }
            // Find the support point towards the raked window in the
            // hinge frame. Only cast one ray through the real triangles.
            v.set(x-frame.x,y,z-frame.z).applyAxisAngle(up,-p.swing)
            const towardGlass=side*v.x+.5*v.y
            if(towardGlass<=outer)continue
            outer=towardGlass
            finger=side*(frame.x+v.x)
            ray.ray.origin.set(side*1.5,v.y,v.z+frame.z)
          }
          if(u<.5)continue
          ray.ray.direction.copy(dir)
          const hit=ray.intersectObject(mesh,false)[0]
          assert.ok(hit,label)
          const gap=side*hit.point.x-finger
          assert.ok(gap>-.002&&gap<.075,label+' gap '+gap)
        }
      }
    }
    shell.dispose();door.dispose()
  }
  glass.dispose()
})

test('GLB props cover the walkable street in both directions and release temporary geometry',()=>{
  const world=new T.Group(),props=streetProps(world,models)
  props.update(0,true)
  for(const key of ['cup','bakes','geranium','chalkboard','basketbike']){
    assert.ok(world.getObjectByName(key)?.count>0,key)
  }
  props.update(115,true)
  assert.ok(world.getObjectByName('bakes').visible)
  assert.ok(world.getObjectByName('paystation').visible)
  props.update(115,false)
  assert.ok(!world.getObjectByName('bakes').visible)
  props.dispose()
  assert.equal(world.children.length,0)
  for(const layout of [makeLayout(0,car),{city:true,outdoor:true}]){
    const clear=fittings(world,layout,createCity(car))
    assert.ok(world.children.length>0&&world.children.length<=3)
    assert.ok(world.children.every(o=>o.isInstancedMesh&&o.count>0))
    clear()
    assert.equal(world.children.length,0)
  }
})

test('the fruit crates and cups are supported by the narrow serving board on the actual cart',()=>{
  const scene=new T.Group(),props=streetProps(scene,models)
  props.update(324,true)
  scene.updateMatrixWorld(true)
  const cart=scene.getObjectByName('cart')
  assert.equal(cart.count,1)
  for(const key of ['cup','apples']){
    const mesh=scene.getObjectByName(key),matrix=new T.Matrix4()
    let supported=0
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const box=new T.Box3(),pos=mesh.geometry.attributes.position,v=new T.Vector3()
      for(let j=0;j<pos.count;j++)box.expandByPoint(v.fromBufferAttribute(pos,j).applyMatrix4(matrix))
      const origin=box.getCenter(v)
      origin.y=box.min.y+.036
      const hit=new T.Raycaster(origin,new T.Vector3(0,-1,0),0,.065).intersectObject(cart,false)[0]
      if(!hit)continue
      assert.ok(Math.abs(hit.point.y-box.min.y)<.003)
      supported++
    }
    assert.equal(supported,2,key)
  }
  props.dispose()
})

test('walking and the free lens reach the park pergola without crossing its benches, beds or back wall',()=>{
  const {s,front}=parkEntrance,at=pose(s),material=new T.MeshBasicMaterial()
  const batch=new Batch(new Proxy({},{get:()=>material}))
  address(batch,parkEntrance)
  for(const _ of batch.bake()){}
  const world=batch.root,props=streetProps(world,models)
  props.update(s,true)
  world.position.set(-at.x,-at.y,-at.z)
  const highway={origin:at,ego:{...origin,yaw:at.yaw},city:{s},traffic:[]}
  const space=walkSpace({car,state:{highway},layout:{city:true,outdoor:true},world})
  const spot=(u,d)=>localPoint(highway.ego,front+d,u)
  const open=(u,d)=>{const {x,z}=spot(u,d);return space.open(x,z)}
  const p=spot(.99,-2),target=spot(.99,16.94)
  assert.ok(open(.99,-2))
  space.move(p,target.x-p.x,target.z-p.z)
  assert.ok(distance(p,target)<.01)
  assert.ok(p.y>.16&&p.y<.18)
  assert.ok(space.eyeClear(p.x,1.64,p.z))
  assert.ok(!open(1.19,18.4))
  assert.ok(!open(3.91,12.6))
  assert.ok(!open(0,21.2))
  assert.ok(!open(0,23))
  assert.ok(!open(-9.3,14))
  props.dispose()
  batch.dispose()
  material.dispose()
})

test('door selection considers approaching and receding traffic and riders on both sides',()=>{
  const sim=createCity(car)
  const state={highway:sim},layout={city:true,outdoor:true}
  const world=new T.Group()
  let rider=null
  world.userData.update=(_,v)=>{
    if(rider)v.register({x:sim.origin.x+rider.x,z:sim.origin.z+rider.z},.34,rider)
  }
  sim.traffic=[]
  const space=walkSpace({layout,world,state,car})
  const left=space.exit(),q=walkMotion(space,left,car)
  for(let i=0;i<10;i++)q.advance(.24)
  assert.equal(left.side,-1)
  const b={x:-2.28,z:12,y:0,l:4.67,w:1.862,h:1.5,yaw:0,v:7}
  sim.traffic=[b]
  assert.equal(space.exit().side,1)
  assert.equal(space.exit(-1),null)
  q.back()
  assert.equal(q.phase,'return','avoid reopening into the new traffic')
  b.x=0
  assert.equal(space.exit().side,-1,'a queue behind the car cannot continue through the driver')
  b.x=-2.28;b.yaw=Math.PI
  assert.equal(space.exit().side,-1,'a receding vehicle leaves the gap available')
  b.z=-11
  assert.equal(space.exit().side,1,'oncoming traffic sweeps the same gap')
  rider={x:1.573,z:7.3,l:1.87,w:.68,yaw:0,v:4.31}
  space.rebuild()
  assert.equal(space.exit(),null)
  sim.traffic=[]
  assert.equal(space.exit(1),null)
  rider.yaw=Math.PI;space.rebuild()
  assert.equal(space.exit(1).side,1)
  rider.v=0;rider.z=.08
  space.rebuild()
  assert.equal(space.exit(1),null)
})

test('a pedestrian can step clear of an overlapping rider but cannot walk through it',()=>{
  const sim=createCity(car)
  sim.traffic=[]
  const space=walkSpace({layout:{city:true},state:{highway:sim},car})
  const person={x:0,y:0,z:-5}
  const view=space.viewer({person})
  view.register({x:sim.origin.x+.482,z:sim.origin.z-5},.34,{l:1.7,w:.68,yaw:0,v:3})
  assert.ok(!space.open(person.x,person.z))
  space.move(person,.25,0)
  close(person.x,0)
  space.move(person,-.45,0)
  close(person.x,-.45)
  assert.ok(space.open(person.x,person.z))
  space.move(person,2,0)
  assert.ok(person.x<-.12)
})

test('looking down leans the lens ahead of the body without passing through a nearby wall',()=>{
  const q=start()
  q.modeTo('eyes')
  q.turn(-q.azimuth,-2)
  const a=walkCamera(q,q.actor(),1.776,1.8,true)
  assert.ok(a.inside&&q.person.z-a.eye.z>.32)
  q.person.z=-8.809
  const b=walkCamera(q,q.actor(),1.776,1.8,true)
  assert.ok(q.space.eyeClear(b.eye.x,b.eye.y,b.eye.z,.052))
  assert.ok(b.recede>.05)
  q.turn(Math.PI,0)
  close(q.actor().yaw,q.azimuth)
  q.modeTo('follow')
  assert.ok(!walkCamera(q,q.actor(),1.776,1.8,true).inside)
})

test('first-person steps track reverse and lateral movement with room for both shoes',()=>{
  for(const key of ['jacket','knit']){
    const driver=driverActor(clone(models[key].scene))
    for(const [forward,right] of [[-1,0],[0,1],[0,-1],[1,1],[-1,1]]){
      const q=start()
      q.modeTo('eyes')
      q.turn(-q.azimuth,0)
      q.person.x=0;q.person.z=-5
      for(let i=0;i<68;i++){
        q.advance(1/50,{forward,right})
        const p=q.actor()
        assert.equal(Math.abs(p.front)<1e-6?0:Math.sign(p.front),forward)
        assert.equal(Math.abs(p.strafe)<1e-6?0:-Math.sign(p.strafe),right)
        close(Math.hypot(p.front,p.strafe),1)
        const dy=driver.pose(p)
        assert.ok(Number.isFinite(dy))
        const [r,l]=driver.sides
        const lx=new T.Vector3().setFromMatrixPosition(l.leg.tip.matrixWorld).x
        const rx=new T.Vector3().setFromMatrixPosition(r.leg.tip.matrixWorld).x
        assert.ok(lx-rx>.104,key+' ankle separation '+(lx-rx))
      }
      if(right&&!forward)close(q.actor().travel*.39,q.travel)
    }
  }
})

test('the first forward press follows the car until the user deliberately changes heading',()=>{
  for(const side of [-1,1]){
    const space=openSpace()
    for(const view of ['follow','eyes','free']){
      const q=walkMotion(space,space.exit(side),car)
      for(let i=0;i<9;i++)q.advance(.245)
      if(view!=='follow')q.modeTo(view)
      const p=q.fly||q.person,start={...p}
      q.autoMove()
      for(let i=0;i<8;i++)q.advance(.19)
      close(p.x,start.x)
      assert.ok(p.z<start.z-1.87)
      close(q.azimuth,0,.001)
      q.turn(side*1.28,0)
      q.advance(.22)
      assert.ok((p.x-start.x)*side>.11)
    }
  }
  const q=start()
  q.turn(-1.39,0)
  const manual=q.azimuth
  q.advance(.23,{forward:1})
  close(q.azimuth,manual)
  assert.ok(q.person.x<q.out.door.x-.14)
})

test('AI cars and buses yield to the person on foot and ease forward when they clear the lane',()=>{
  for(const [s,visitor,k,speed] of [
    [5,{s:58,l:0},'scout','scoutV'],
    [737,{s:787,l:3.6},'busS','busV'],
    [954,{s:1007,l:6.5},'coachS','coachV']
  ]){
    const sim=createCity(car),q=sim.city
    q.s=s;sim.tick(0)
    sim.observe(10,visitor)
    close(q[k],visitor.s-(s===5?4.08:7.43),.02)
    close(q[speed],0)
    const wait=q[k]
    sim.observe(.6,visitor)
    close(q[k],wait)
    sim.observe(.6,{s:visitor.s,l:visitor.l+3.5})
    assert.ok(q[k]>wait&&q[speed]<1.3)
    close(q.s,s)
    assert.equal(q.events.length,0)
  }
  const sim=createCity(car),q=sim.city
  q.s=5814;sim.tick(0)
  sim.observe(10,{s:5850,l:5.54})
  close(q.resident.x,9.62);close(q.resident.v,0)
  assert.ok(q.resident.brake)
  assert.equal(q.starts.residentLook,undefined)
  sim.observe(3,{s:5853,l:5.54})
  assert.ok(q.resident.x<7)
  const taxi={s:6180,v:7.2,brake:false}
  for(let i=0;i<500;i++)updateTaxi(q,taxi,1/60,{s:6205,l:0})
  close(taxi.s,6205-4.08,.01)
  assert.ok(taxi.brake)
  assert.equal(q.starts.taxiStop,undefined)
  for(let i=0;i<30;i++)updateTaxi(q,taxi,1/60)
  assert.ok(taxi.v>0&&taxi.v<.7)
})

test('the opening rear taxi door blocks the walking driver until it closes',()=>{
  const sim=createCity(car),q=sim.city
  q.s=6231;q.starts.taxiStop=0;q.t=2.7
  Object.assign(q.homeCars.at(-1),{s:bay,offset:taxiOffset,heading:0,v:0})
  sim.tick(0)
  const space=walkSpace({layout:{city:true,outdoor:true},state:{highway:sim},car})
  const taxi=sim.traffic.find(v=>v.taxi),angle=taxi.rearDoor
  assert.ok(angle>1)
  const tip=localPoint(taxi,hingeX+.81*Math.sin(angle),hingeZ+.81*Math.cos(angle))
  assert.ok(!space.open(tip.x,tip.z))
  assert.ok(!space.eyeClear(tip.x,taxi.y+.92,tip.z))
  const p=localPoint(taxi,2.42,hingeZ+.81*Math.cos(angle))
  assert.ok(space.open(p.x,p.z))
  space.move(p,tip.x-p.x,tip.z-p.z)
  assert.ok(distance(p,tip)>.3)
  q.t=5.2;sim.tick(0)
  assert.ok(space.open(tip.x,tip.z))
  space.move(p,tip.x-p.x,tip.z-p.z)
  assert.ok(distance(p,tip)<.001)
})

test('automatic walking anticipates cross traffic, ignores a receding car and waits on return',()=>{
  const sim=createCity(car)
  sim.traffic=[]
  const space=walkSpace({layout:{city:true},state:{highway:sim},car})
  const q=walkMotion(space,space.exit(),car)
  for(let i=0;i<9;i++)q.advance(.24)
  const start={...q.person}
  const carAt=z=>({x:start.x-6.2,y:0,z,yaw:Math.PI/2,w:1.82,l:4.7,h:1.56,v:6.8})
  const other=carAt(start.z-2.13)
  sim.traffic.push(other)
  q.autoMove()
  q.advance(.07)
  assert.ok(!q.auto&&q.notice.includes('来车'))
  close(distance(q.person,start),0)
  other.yaw=-Math.PI/2
  q.autoMove()
  for(let i=0;i<11;i++)q.advance(.24)
  assert.ok(q.auto&&distance(q.person,start)>3.5)
  sim.traffic=[carAt(q.person.z+2.09)]
  q.back()
  const wait={...q.person}
  q.advance(.24)
  close(distance(wait,q.person),0)
  assert.ok(q.trail)
  sim.traffic=[]
  for(let i=0;i<29&&q.phase!=='done';i++)q.advance(.24)
  assert.equal(q.phase,'done')
})

test('revisiting an evicted walking cell uses the original per-instance transformation',()=>{
  const world=new T.Group()
  const tiles=new T.InstancedMesh(new T.PlaneGeometry(1.07,1.12,40,40).rotateX(-Math.PI/2),undefined,10)
  for(let i=0;i<10;i++)tiles.setMatrixAt(i,new T.Matrix4().makeTranslation(i*4-19,.061+i*.016,-5))
  world.add(tiles)
  const space=walkSpace({layout:{outdoor:true},state:{pose:{...origin}},world,car})
  for(let j=0;j<3;j++)for(let i=0;i<10;i++){
    close(space.height(i*4-19,-5),.061+i*.016)
    close(space.height(i*4-18,-5),0)
  }
  tiles.geometry.dispose();tiles.dispose()
})

test('releasing a motion key while a modifier is held cannot leave movement latched',()=>{
  const events={},old=globalThis.window,actions=[]
  try{
    globalThis.window={addEventListener(k,fn){events[k]=fn}}
    const root={querySelector(){return {firstElementChild:{style:{}}}}}
    const input=walkInput(root,()=>({}),k=>actions.push(k))
    function key(type,key,props={}){
      events[type]({key,type,target:{},stopImmediatePropagation(){},preventDefault(){},...props})
    }
    key('keydown','w')
    assert.equal(input.values().forward,1)
    key('keyup','w',{ctrlKey:true})
    assert.equal(input.values().forward,0)
    key('keydown','r');key('keydown','r',{repeat:true})
    key('keydown','d');key('keydown','Shift')
    assert.equal(input.values().right,1)
    assert.ok(input.values().fast)
    input.release()
    assert.deepEqual(input.values(),{right:0,forward:0,rise:0,fast:false})
    assert.deepEqual(actions,['auto'])
  }finally{if(old)globalThis.window=old;else delete globalThis.window}
})

test('the follow camera retracts at a wall, eases back out, and yields instantly to a new obstruction',()=>{
  const q=start(),boom={offset:new T.Vector3()}
  let wall=2.41
  q.space.eyeClear=(_x,_y,z)=>z<wall
  q.azimuth=0;q.pitch=0;q.zoom=4.5
  function view(){
    q.time+=1/60
    const {eye,aim}=walkCamera(q,origin,1.776,1.8,true,boom)
    assert.ok(eye.z<wall)
    return eye.distanceTo(aim)
  }
  const near=view()
  assert.ok(near>2.25&&near<2.41)
  wall=Infinity
  const first=view()
  assert.ok(first>near&&first<near+.48)
  for(let i=0;i<45;i++)view()
  close(view(),q.zoom)
  wall=2
  assert.ok(view()<2)
  q.mode='free';q.fly={x:8,y:1.2,z:1}
  const free=walkCamera(q,origin,1.776,1.8,true,boom)
  close(free.eye.x,8)
  wall=Infinity;q.mode='follow'
  close(view(),q.zoom)
})
