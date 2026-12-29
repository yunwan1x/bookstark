import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {a380} from '../src/sim/models.js'
import {catalogue} from '../src/sim/brands.js'
import {createFlight} from '../src/sim/flight.js'
import {jet} from '../src/sim/aero.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {engineInstallation,airframe} from './src/render/aircraft.js'
    export {superWing,wing380,flex380} from './src/render/a380-wing.js'
    export {makeGear} from './src/render/undercarriage.js'
    export {empennage} from './src/render/wings.js'
    export {doubleDeck} from './src/render/a380-body.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty'}
})
const {T,makeGear,empennage,engineInstallation,airframe,doubleDeck,superWing,wing380,flex380}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const m=new Proxy({},{get:(o,key)=>o[key]??=new T.MeshBasicMaterial()})
const nearly=(a,b,tol=.0001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const points=o=>Array.from({length:o.geometry.attributes.position.count},(_,i)=>new T.Vector3().fromBufferAttribute(o.geometry.attributes.position,i))

test('A380 double-deck loft maintains full crown height and the shared paint coordinates',()=>{
  const body=doubleDeck(new T.Group(),m)
  const mesh=body.children.find(o=>o.material===m.body),uv=mesh.geometry.attributes.uv
  const p=points(mesh)
  nearly(new T.Box3().setFromPoints(p).getSize(new T.Vector3()).z,72.73)
  const shell=p.filter(q=>Math.abs(q.z+25.46)<.0001)
  const size=new T.Box3().setFromPoints(shell).getSize(new T.Vector3())
  nearly(size.x,7.14);nearly(size.y,8.41)
  for(const z of [-20,0,14]){
    const ray=new T.Raycaster(new T.Vector3(.001,10,z),new T.Vector3(0,-1,0))
    nearly(ray.intersectObject(mesh)[0].point.y,5.17,.002)
  }
  for(let i=0;i<p.length;i++){
    nearly(uv.getX(i),.5+p[i].z/jet.length)
    nearly(uv.getY(i),1-(5.5-p[i].y)/9.5)
  }
})

test('six symmetrical cockpit panes below the upper deck clear the forward window bays',()=>{
  const body=doubleDeck(new T.Group(),m)
  const glass=body.children.find(o=>o.material===m.glass)
  const vertices=points(glass)
  assert.equal(vertices.length,6*77)
  for(let i=0;i<3*77;i++){
    const p=vertices[i],other=vertices[i+3*77]
    nearly(p.x,-other.x);nearly(p.y,other.y);nearly(p.z,other.z)
    assert.ok(p.y>1.25&&p.y<2.3&&p.z< -31&&p.z> -34.9)
    assert.ok(glass.geometry.attributes.normal.getZ(i)<.11)
  }
})

test('swept A380 wings span 79.75 m with a bidirectional tip fence',()=>{
  const root=new T.Group()
  for(const s of [-1,1])superWing(root,m,s)
  root.updateMatrixWorld(true)
  const bounds=new T.Box3()
  root.traverse(o=>{
    if(!o.isMesh||o.parent.parent!==root)return
    const p=points(o).map(v=>v.applyMatrix4(o.matrixWorld))
    for(const v of p)bounds.expandByPoint(v)
    if(o.material===m.fin){
      const b=new T.Box3().setFromPoints(p)
      assert.ok(b.min.y<1.8&&b.max.y>4.3)
    }
  })
  nearly(bounds.getSize(new T.Vector3()).x,a380.span)
  const area=wing380.slice(1).reduce((sum,row,i)=>sum+(row[0]-wing380[i][0])*(row[3]+wing380[i][3]),0)
  nearly(area,a380.area,.025)
})

test('A380 flap tracks, slats, ailerons and eight spoilers per wing follow flex',()=>{
  for(const side of [-1,1]){
    const root=new T.Group(),a=createFlight(),update=superWing(root,m,side)
    const groups=root.children[0].children.filter(o=>o.isGroup)
    const controls=groups.slice(0,8),brakes=groups.slice(8,16),slats=groups.slice(16,24)
    a.flaps=0;a.system.spoiler=0;a.system.aileron=0
    update(a,0)
    assert.ok([...brakes,...slats].every(o=>!o.visible))
    a.flaps=30;a.system.spoiler=1;a.system.aileron=.71
    const sample=load=>{
      update(a,load)
      root.updateMatrixWorld()
      return [...controls,...brakes,...slats].map(group=>{
        assert.ok(group.visible)
        const mesh=group.children[0],p=mesh.getVertexPosition(0,new T.Vector3())
        return {x:mesh.geometry.attributes.position.getX(0),p:mesh.localToWorld(p)}
      })
    }
    const baseline=sample(0),loaded=sample(2.5)
    baseline.forEach(({p,x},i)=>{
      p.y+=flex380(x)*2.5
      nearly(p.distanceTo(loaded[i].p),0)
    })
    assert.ok(controls.slice(0,5).every(g=>g.quaternion.x>0))
    assert.ok(controls.slice(5).every(g=>g.quaternion.x*side<0))
    assert.ok(brakes.every(g=>g.quaternion.x<0))
  }
})

test('A380 fan diameters, pylon overlap and inboard reverse sleeves',()=>{
  const root=new T.Group(),motors=engineInstallation(root,m,true)
  for(const s of [-1,1])superWing(root,m,s)
  root.updateMatrixWorld(true)
  assert.deepEqual(motors.map(o=>o.assembly.position.x),[-25.7,-14.8,14.8,25.7])
  for(const [i,engine] of motors.entries()){
    const {assembly,blades,reverse,sleeve}=engine
    const blade=points(blades.children.find(o=>o.material===m.fan))
    assert.equal(blade.length,24*8*17)
    nearly(2*assembly.scale.x*Math.max(...blade.map(p=>Math.hypot(p.x,p.y))),116*.0254)
    const pylon=assembly.children.find(o=>o.material===m.pylon)
    const wing=root.children[i<2?4:5].children.find(o=>o.material===m.wing)
    const top=points(pylon).map(p=>p.applyMatrix4(assembly.matrixWorld))
    const ray=new T.Raycaster()
    assert.ok(top.some(p=>{
      ray.set(p,new T.Vector3(0,-1,0))
      const back=wing.material.side
      wing.material.side=T.DoubleSide
      const hit=ray.intersectObject(wing)
      wing.material.side=back
      return hit.length===1
    }))
    for(const power of [0,.5,1]){
      reverse(power)
      nearly(sleeve.position.z,i===1||i===2?.74*power:0)
    }
  }
})

test('A380 tail span, overall height, logo clearance and moving surfaces',()=>{
  const root=new T.Group(),update=empennage(root,m,true)
  const bounds=new T.Box3().setFromObject(root,true)
  nearly(bounds.max.x-bounds.min.x,30.37)
  nearly(bounds.max.y+5.5,24.09)
  const a=createFlight()
  a.system.rudder=a.system.elevator=.8
  update(a)
  for(const side of root.children){
    const [elevator,rudder]=side.children
    assert.ok(elevator.quaternion.x<0)
    assert.ok(rudder.quaternion.y*side.scale.x>0)
  }
  m.fin.side=T.DoubleSide
  for(let i=0;i<36;i++){
    const angle=i*Math.PI/18
    const ray=new T.Raycaster(new T.Vector3(5,11.45+3.2*Math.sin(angle),28.25+3.2*Math.cos(angle)),new T.Vector3(-1,0,0))
    assert.ok(ray.intersectObject(root).some(hit=>hit.object.material===m.fin))
  }
})

test('A380 rolls on 22 tyres with body steering restricted to the rear axle',()=>{
  const a=createFlight('takeoff',{model:'a380'}),gear=makeGear(m,true)
  a.ground.steer=.245
  a.ground.bodySteer=-.15
  let tyres=0
  for(const [i,[x,z]] of a380.trucks.entries()){
    const root=new T.Group(),update=gear(root,x,z,!x)
    update(a,i,0)
    const [hinge,bay]=root.children,bogie=hinge.children[0]
    root.updateMatrixWorld(true)
    const axles=bogie.children.filter(o=>o.isGroup)
    const stations=!x?[0]:Math.abs(x)>4?[-.85,.85]:[-1.7,0,1.7]
    assert.deepEqual(axles.map(axle=>axle.position.z),stations)
    nearly(bogie.rotation.y,x?0:-.245)
    for(const axle of axles){
      nearly(axle.rotation.y,axle.position.z>1?.15:0)
      const tyre=axle.children.find(p=>p.material===m.rubber)
      const bounds=new T.Box3().setFromObject(tyre,true)
      nearly(bounds.min.y,-5.5)
      tyre.geometry.computeBoundingBox()
      nearly(tyre.geometry.boundingBox.max.x,x?1.03:.779)
      tyres+=2
    }
    a.gear=.5
    update(a,i,0)
    assert.ok(Math.abs(hinge.rotation.z||hinge.rotation.x)>.7)
    a.gear=0
    update(a,i,0)
    assert.ok(!hinge.visible&&!bay.visible)
    a.gear=1
  }
  assert.equal(tyres,22)
})

test('A380 assembled model paints in place, lamps touch the skin and tyres meet the ground',async t=>{
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const grad=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:grad,createRadialGradient:grad},{get:(o,k)=>o[k]??(()=>{})})
  const globals={DOMParser:class {parseFromString(){return {querySelectorAll:()=>[]}}},
    document:{createElement:()=>({getContext:()=>ctx})}}
  for(const [key,stub] of Object.entries(globals)){
    const old=globalThis[key]
    t.after(()=>{if(old)globalThis[key]=old;else delete globalThis[key]})
    globalThis[key]=stub
  }
  const model=airframe({model:'a380'}),a=createFlight('takeoff',{model:'a380'})
  await model.ready
  const skin=model.hull.children.find(o=>o.material?.isMeshPhysicalMaterial&&o.material.map)
  const paint=skin.material.map,version=paint.version
  model.repaint(catalogue[0])
  assert.equal(skin.material.map,paint)
  assert.ok(paint.version>version)
  const lamps=model.root.children.filter(o=>o.geometry?.type==='SphereGeometry')
  assert.equal(lamps.length,3)
  for(const lamp of lamps){
    const {y,z}=lamp.position,side=Math.sign(y)
    const ray=new T.Raycaster(new T.Vector3(.001,side*10,z),new T.Vector3(0,-side,0))
    const hit=ray.intersectObject(skin)[0]
    const exposed=side*(y-hit.point.y)
    assert.ok(exposed>0&&exposed<lamp.geometry.parameters.radius,String(exposed))
  }
  // Independent flex must survive the shared mirrored mesh buffers.
  a.wings.tip=[.35,1.65]
  a.air.airspeed=80
  model.update(a,true,true)
  const port=model.root.children.find(o=>o.position.x===-25.7&&o.position.z===model.outerEngine.position.z)
  assert.ok(Math.abs(port.position.y-(-1.64+.35*flex380(25.7)))<.0001)
  assert.ok(Math.abs(model.outerEngine.position.y-(-1.64+1.65*flex380(25.7)))<.0001)
  const lines=[]
  model.root.traverse(o=>{if(o.isLine&&o.userData.bend)lines.push(o)})
  assert.equal(lines.length,26)
  for(const line of lines){
    const side=line.geometry.attributes.position.getX(0)<0?0:1
    assert.equal(line.position.y,a.wings.tip[side]*line.userData.bend)
  }
  a.wings.tip.fill(0)
  a.system.bus=a.system.nav=true
  a.air.airspeed=80
  model.update(a,true,true)
  model.root.updateMatrixWorld(true)
  const bounds=new T.Box3()
  model.root.traverse(o=>{
    assert.ok(o.matrixWorld.elements.every(Number.isFinite))
    if(o.isMesh&&o.material.name==='aircraft-tyre'){
      assert.ok(o.material.map.isDataTexture)
      bounds.expandByObject(o,true)
    }
  })
  assert.ok(!bounds.isEmpty())
  nearly(bounds.min.y,0)
  for(const sign of [-1,1]){
    model.view({position:model.root.localToWorld(new T.Vector3(0,0,sign*80))})
    assert.equal(lamps.find(o=>o.position.z>30).visible,sign>0)
  }
})
