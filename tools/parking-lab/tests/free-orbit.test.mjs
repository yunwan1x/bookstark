import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {createState} from '../src/physics/motor.js'
import {coachSpec} from '../src/scenes/free/bus-duty.js'
import {heavySpec} from '../src/vehicles/heavy-spec.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {roadOrbit}=await import('../src/mirrors/optics.js')
const {StreetBatch}=await import('../src/scenes/free/finishes.js')
const {streetBlocks}=await import('../src/scenes/free/blocks.js')
const {entrance}=await import('../src/scenes/free/entrance.js')
hooks.deregister()
const car=driverCars.find(c=>c.id==='sealdmi')
const layout=freeLayout(car,false,[],{getItem:()=>'{"seed":7}'})
const {net,session}=layout
function place(id,s,x){
  const state=createState(layout,car)
  if(id)state.pose={...net.get(id).pose(s,x),bankAngle:0}
  layout.advance(state,0)
  return state.pose
}
function view(p,a,c=car,aspect=16/9){
  return roadOrbit(p,a,c,session.traffic.obstacles,session.info,aspect,false,layout)
}
function camera(v,c,aspect){
  const fov=Math.max(v.fov,c.heavy||c===coachSpec?
    Math.max(66,Math.min(91,aspect*49)):Math.max(58,Math.min(93,aspect*47)))
  const camera=new T.PerspectiveCamera(2*Math.atan(Math.tan(fov*Math.PI/360)/aspect)*180/Math.PI,aspect,.045,200)
  camera.position.copy(v.eye)
  camera.up.copy(v.up)
  camera.lookAt(v.aim)
  camera.updateMatrixWorld(true)
  return camera
}

test('Mingzhu crossing at station 333 keeps the pedestrian signal out of the car silhouette',()=>{
  const p=place('school',333,5.55),angle=-.88
  const pole=layout.obstacles.find(o=>o.kind==='signal'&&o.w===.13&&Math.abs(o.z+789.87)<.01)
  assert.ok(pole)
  const before=roadOrbit(p,angle,car),after=view(p,angle)
  const along=v=>Math.hypot(v.eye.x-p.x,v.eye.z-p.z)
  const depth=Math.hypot(pole.x-p.x,pole.z-p.z)
  assert.ok(along(before)>depth&&along(after)<depth-.4)
  const cam=camera(after,car,16/9)
  const lamp=new T.Vector3(pole.x-.18,2.19,pole.z).project(cam)
  assert.ok(lamp.z>1||Math.abs(lamp.x)>1||Math.abs(lamp.y)>1)
  assert.ok(layout.obstacles.includes(pole))
  let prev
  for(let i=0;i<=260;i++){
    const q=net.get('school').pose(317+i*.1,5.55)
    layout.contacts(q)
    const {eye}=view(q,angle)
    if(prev)assert.ok(prev.distanceTo(eye)<.36)
    prev=eye
  }
})

test('walk-only trees, angled walls and parked cars use the current deck without mutating contact data',()=>{
  const p={x:0,z:0,y:0,gradeAngle:0,bankAngle:0,yaw:0}
  const plain=roadOrbit(p,0,car)
  function solve(o){
    const obstacles=Object.freeze(o.walkOnly?[]:[o])
    const scene={obstacles,net:{nearby:()=>[o]}}
    return roadOrbit(p,0,car,[],null,16/9,false,scene)
  }
  const tree=Object.freeze({name:'行道树',x:0,z:5.5,y:0,w:.34,l:.34,h:3,walkOnly:true})
  assert.ok(solve(tree).eye.z<4)
  assert.ok(solve({x:0,z:5.5,w:26,l:.18,yaw:.21,h:10}).eye.z<5.5)
  assert.ok(solve({x:0,z:4.5,w:4.5,l:1.8,h:1.8}).eye.y>plain.eye.y)
  for(const o of [{...tree,y:-5},{...tree,x:5},{...tree,z:-4}])
    assert.deepEqual(solve(o).eye,plain.eye)
})

test('the street frontage stops a side orbit beyond the kerb even without a building collider',()=>{
  const p=place('school',459,8),angle=-Math.PI/2
  const face=net.get('school').pose(459,net.get('school').edge(459,1)+3.65)
  assert.ok(roadOrbit(p,angle,car).eye.x>face.x)
  const v=view(p,angle)
  assert.ok(v.eye.x<face.x-.2&&v.eye.x>p.x+3.5)
})

test('门廊前的空地能从侧面看清车轮和前方路面',()=>{
  const road=net.get('ramp')
  for(const side of [-1,1])for(const offset of [.68,1.79]){
    const p=place('ramp',79-side*8,side*offset)
    if(side<0)p.yaw+=Math.PI
    for(const angle of [-1.55,Math.PI/2]){
      const v=view(p,angle)
      const why=[side,offset,angle].join(' ')
      // Even at an oblique kerb the post is still beyond the sight
      // line. Keep at least one car length between the lens and pivot.
      assert.ok(Math.abs(v.eye.z-p.z)>=car.l,why)
      assert.ok(v.fov<=93,why)
      assert.ok(road.portico.length/2<Math.abs(v.eye.x-road.portico.x),why)
    }
  }
})

test('进出小区时车外镜头沿门廊通行，标牌、屋面和立柱不会挡住整车',()=>{
  const world=freeLayout(car,false,[],{getItem:()=>'{"seed":7}'})
  const gate=new T.Group(),mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  const update=entrance(gate,new Proxy({},{get:()=>mat}))
  const road=world.net.get('ramp')
  const ray=new T.Raycaster(),target=new T.Vector3()
  const actual=world.session
  const pose=(side,s)=>{
    const p=road.pose(s,side*1.79)
    if(side<0)p.yaw+=Math.PI
    world.contacts(p)
    actual.info=world.net.nearest(p.x,p.z,p.y)
    return p
  }
  const sight=(p,a,c,aspect)=>{
    const v=roadOrbit(p,a,c,actual.traffic.obstacles,actual.info,aspect,false,world)
    return camera(v,c,aspect)
  }
  try{
    const state=createState(world,car)
    for(const side of [-1,1]){
      state.pose=pose(side,79)
      for(const g of actual.gates)g.angle=+(g.side===side)
      world.advance(state,0)
      update(actual,state.pose)
      gate.updateMatrixWorld(true)
      for(const a of [-1,1]){
        let prior
        for(let i=0;i<=260;i++){
          const p=pose(side,79+side*(i*.1-13)),cam=sight(p,a,car,16/9)
          const why=[side,a,i].join(' ')
          if(prior){
            assert.ok(cam.position.distanceTo(prior.position)<.42,why)
            assert.ok(cam.quaternion.angleTo(prior.quaternion)<.11,why)
            assert.ok(Math.abs(cam.fov-prior.fov)<4.5,why)
          }
          prior=cam
          if(i%5)continue
          // Test the real entrance, including the sign below the beams.
          target.set(p.x,p.y+car.h*.51,p.z)
          ray.ray.origin.copy(cam.position)
          ray.ray.direction.copy(target).sub(cam.position).normalize()
          ray.far=target.distanceTo(cam.position)-.02
          assert.equal(ray.intersectObject(gate,true).length,0,why)
        }
      }
      for(const c of driverCars)for(const aspect of [.67,16/9]){
        for(const s of [76,79,82]){
          const p=pose(side,s)
          let prior
          for(let turn=0;turn<=360;turn++){
            const cam=sight(p,turn*Math.PI/180,c,aspect)
            const why=[c.id,side,aspect,s,turn].join(' ')
            assert.ok(cam.position.y<3.15,why)
            if(prior){
              assert.ok(cam.position.distanceTo(prior.position)<.75,why)
              assert.ok(cam.quaternion.angleTo(prior.quaternion)<.19,why)
            }
            prior=cam
            for(const x of [-c.l/2,c.l/2])for(const z of [-c.w/2,c.w/2])for(const y of [0,c.h]){
              const q=target.set(p.x+x,p.y+y,p.z+z).project(cam)
              assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1&&Math.abs(q.z)<1,why)
            }
          }
        }
      }
    }
  }finally{
    gate.traverse(o=>o.geometry?.dispose())
    mat.dispose()
  }
})

test('a complete orbit fits all body corners at walls, ramps, stations, tunnels and crossings',()=>{
  for(const [c,...args] of [[car],[car,'ramp',36,1.86],[car,'school',333,5.55],
    [coachSpec,'school',512,6.5],[heavySpec('coach'),'avenue',370,14.8],
    [heavySpec('stake'),'school',333,5.55],[heavySpec('stake'),'G3',660,7.4],[coachSpec,'G3',805,2.5]]){
    const p=place(...args),centre=new T.Vector3(p.x,p.y,p.z)
    const attitude=new T.Euler(p.gradeAngle,-p.yaw,p.bankAngle,'YXZ')
    const corners=[]
    for(const x of [-c.w/2,c.w/2])for(const y of [0,c.h])for(const z of [-c.l/2,c.l/2])
      corners.push(new T.Vector3(x,y,z).applyEuler(attitude).add(centre))
    for(const aspect of [.67,16/9]){
      let prev
      for(let i=0;i<=360;i++){
        const v=view(p,i*Math.PI/180,c,aspect),cam=camera(v,c,aspect)
        const why=[c.id,args,aspect,i].join(' ')
        if(prev){
          assert.ok(prev.position.distanceTo(cam.position)<.75,why)
          assert.ok(prev.quaternion.angleTo(cam.quaternion)<.19,why)
        }
        prev=cam
        for(const a of corners){
          const q=a.clone().project(cam)
          assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1&&Math.abs(q.z)<1,why)
        }
        const e=v.eye
        if(!args.length)assert.ok(e.y-p.y<2.8&&e.z<9.1,why)
        if(args[0]==='ramp')assert.ok(Math.abs(e.z)<3.65&&e.y-net.nearest(e.x,e.z,e.y).y<3.3,why)
        if(args[0]==='G3'){
          const info=net.nearest(e.x,e.z,e.y)
          assert.ok(info.offset>.55&&info.offset<9.2&&e.y-info.y<5.2,why)
        }
      }
    }
  }
})

const lots=[
  ['parkLot',214,1.58,-1.12],['mallLot',268,1.5,1.15],
  ['homesLot',175,1.52,1.07],['parkLot',214,2.48,-1.12]
]

test('the shopping, riverside and residential views retain the street below the canopy',()=>{
  for(const [id,s,x,a] of lots){
    const p=place(id,s,x)
    for(const body of driverCars){
      const v=view(p,a,body),e=v.eye
      assert.ok(e.y-p.y<3.2&&Math.hypot(e.x-p.x,e.z-p.z)>body.l*.75,id)
      assert.ok(v.fov<98,id)
    }
    // Approach and leave the trunk at the requested angle. Neither
    // the camera nor its framing should jump.
    let prev
    for(let i=-80;i<=80;i++){
      const q=place(id,s+i*.1,x),v=view(q,a),cam=camera(v,car,16/9)
      if(prev){
        assert.ok(cam.position.distanceTo(prev.position)<.42,id)
        assert.ok(cam.quaternion.angleTo(prev.quaternion)<.11,id)
        assert.ok(Math.abs(cam.fov-prev.fov)<4.5,id)
      }
      prev=cam
    }
  }
})

test('rotating and moving past actual branches and foliage keeps the entire car in view',()=>{
  const ray=new T.Ray(),point=new T.Vector3(),up=new T.Vector3(0,1,0)
  for(const [id,s,x] of lots){
    const b=new StreetBatch({}),triangles=[]
    streetBlocks(b,net.get(id),s-22,s+23)
    // Use the streamed branch and leaf geometry. Treat all alpha cards
    // as opaque, even where the leaf texture would leave a hole.
    for(const name of ['blockPhoto','blockLeaf']){
      const {p,idx}=b.parts.get(name)
      for(let i=0;i<idx.length;i+=3){
        const vs=idx.slice(i,i+3).map(k=>new T.Vector3().fromArray(p,k*3))
        const box=new T.Box3().setFromPoints(vs)
        if(box.max.y>.2)triangles.push({box,vs,name})
      }
    }
    assert.ok(triangles.some(t=>t.name==='blockLeaf'))
    for(const j of [-6,-3,-1,0,1,3,6]){
      const p=place(id,s+j,x),centre=new T.Vector3(p.x,p.y,p.z),targets=[]
      for(const u of [-car.w/2,0,car.w/2])for(const y of [0,car.h])for(const z of [-car.l/2,0,car.l/2])
        targets.push(new T.Vector3(u,y,z).applyAxisAngle(up,-p.yaw).add(centre))
      const bounds=new T.Box3().setFromPoints(targets)
      const nearby=triangles.filter(t=>t.box.distanceToPoint(centre)<10)
      let prev
      for(let i=-180;i<=180;i+=2){
        const v=view(p,i*Math.PI/180),cam=camera(v,car,16/9)
        const why=[id,s+j,x,i].join(' ')
        if(prev){
          assert.ok(cam.position.distanceTo(prev.position)<.95,why)
          assert.ok(cam.quaternion.angleTo(prev.quaternion)<.18,why)
        }
        prev=cam
        const box=bounds.clone().expandByPoint(v.eye)
        const candidates=nearby.filter(t=>t.box.intersectsBox(box))
        for(const q of targets){
          const ndc=point.copy(q).project(cam)
          assert.ok(Math.abs(ndc.x)<1&&Math.abs(ndc.y)<1&&Math.abs(ndc.z)<1,why)
          ray.origin.copy(v.eye)
          ray.direction.subVectors(q,v.eye).normalize()
          for(const t of candidates)if(ray.intersectTriangle(...t.vs,false,point))
            assert.ok(point.distanceToSquared(v.eye)>=q.distanceToSquared(v.eye),why+' '+t.name)
        }
      }
    }
  }
})
