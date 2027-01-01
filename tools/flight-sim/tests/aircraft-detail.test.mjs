import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {trucks,wheelRadius} from '../src/sim/runway.js'
import {jet} from '../src/sim/aero.js'
import {createFlight} from '../src/sim/flight.js'
import {park,travel} from '../src/sim/wipers.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {fuselage} from './src/render/fuselage.js'
    export {aircraftMaterials} from './src/render/skin.js'
    export {makeTurbofan} from './src/render/turbofan.js'
    export {makeGear} from './src/render/undercarriage.js'
    export {makeWing,bending} from './src/render/wings.js'
    export {airframe} from './src/render/aircraft.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty'}
})
const {T,fuselage,aircraftMaterials,makeTurbofan,makeGear,makeWing,bending,airframe}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const mats=new Proxy({},{get:(o,key)=>o[key]??=new T.MeshBasicMaterial()})
const points=mesh=>Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>
  new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i))

test('raised windshield wipers follow both front panes without entering the glass',()=>{
  const body=fuselage(new T.Group(),mats)
  const angle=park+travel*.78
  body.userData.wipers({system:{wiperDrive:{motors:[{angle},{angle}]}}})
  const glass=body.children.find(o=>o.material===mats.glass)
  const arms=body.getObjectByName('Exterior windshield wipers')
  const ray=new T.Raycaster(),matrix=new T.Matrix4()
  const gaps=[]
  for(const first of [0,arms.count/2])for(let k=0;k<arms.userData.stripCount;k++){
    arms.getMatrixAt(first+k,matrix)
    const direction=new T.Vector3().setFromMatrixColumn(matrix,2).normalize().negate()
    for(const v of [-.5,0,.5]){
      const p=new T.Vector3(0,v,0).applyMatrix4(matrix)
      ray.set(p,direction)
      const hit=ray.intersectObject(glass)[0]
      assert.ok(hit)
      gaps.push(hit.distance)
    }
  }
  assert.ok(gaps.length>40&&Math.min(...gaps)>0&&Math.max(...gaps)<.018)
})

test('wiper rubber, painted backing and pivot pins keep separate wet responses in one draw',()=>{
  const body=fuselage(new T.Group(),mats)
  const arms=body.getObjectByName('Exterior windshield wipers')
  const finish=arms.geometry.getAttribute('bladeFinish')
  assert.equal(finish.isInstancedBufferAttribute,true)
  assert.equal(finish.normalized,true)
  assert.equal(finish.count,arms.count)
  assert.equal(finish.array.byteLength,96*3)
  const totals=[0,0,0]
  for(let i=0;i<arms.count;i++){
    const [dry,wet,metal]=new T.Vector3().fromBufferAttribute(finish,i).toArray()
    assert.ok(wet>.2&&wet<dry&&dry<.9)
    totals[metal===0?0:metal<.1?1:2]++
  }
  assert.deepEqual(totals,[40,50,6])
  const shader={...T.ShaderLib.standard,uniforms:{}}
  arms.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/mix\(bladeFinish\.x,bladeFinish\.y,bladeFilm\)/)
  assert.match(shader.fragmentShader,/float roughnessFactor=bladeSurface\.x;/)
  assert.match(shader.fragmentShader,/float metalnessFactor=bladeSurface\.y;/)
  const a=createFlight('takeoff',{wet:true})
  const version=arms.instanceMatrix.version
  for(const rainFilm of [0,.1,.76,1,0]){
    a.system.instruments.rainFilm=rainFilm
    body.userData.wipers(a)
    assert.equal(shader.uniforms.bladeFilm.value,rainFilm)
    assert.equal(finish.version,0)
    assert.equal(arms.instanceMatrix.version,version)
  }
})

function canvasStub(t){
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  globalThis.document={createElement(){
    const lines=[],panels=[]
    let start
    const grad=()=>({addColorStop(){}})
    const ctx=new Proxy({createLinearGradient:grad,createRadialGradient:grad,
      moveTo(x,y){start=[x,y]},lineTo(x,y){lines.push([...start,x,y])},
      roundRect(...args){panels.push(args)}
    },{get:(o,k)=>o[k]??(()=>{})})
    return {getContext:()=>ctx,lines,panels}
  }}
}

test('longitudinal seams stop at the radome gasket',async t=>{
  canvasStub(t)
  const m=aircraftMaterials()
  await m.ready
  const lines=m.body.map.image.lines.filter(([x,y,u,v])=>u===4096&&y===v)
  assert.equal(lines.length,7)
  for(const [x] of lines)assert.ok(Math.abs((x/4096-.5)*jet.length+36.43)<.001)
})

test('main-deck apertures align with cabin bays and stop before the galley',async t=>{
  canvasStub(t)
  const m=aircraftMaterials()
  await m.ready
  const panes=m.body.map.image.panels.filter(([,y,w,h])=>w===15&&h===23)
  const stations=panes.map(([x])=>((x+7.5)/4096-.5)*jet.length)
  assert.equal(stations.length,77)
  for(const z of stations){
    const index=z< -29.3?(z+35.08)/.68:(z+26.617)/.666
    assert.ok(Math.abs(index-Math.round(index))<1e-6&&z<24)
    assert.ok([-27.7,-13.94,.82,13.54,25.31].every(d=>Math.abs(d-z)>.97))
  }
})

test('the full blade root sits on a continuous rotating hub and clears the duct',()=>{
  const {blades,assembly}=makeTurbofan(mats)(new T.Group(),0,0,0)
  const group=material=>points(blades.children.find(o=>o.material===material))
  const blade=group(mats.fan),hub=group(mats.spin)
  assert.equal(blade.length,18*8*17)
  const r=p=>Math.hypot(p.x,p.y)
  const roots=blade.filter(p=>r(p)<.36)
  assert.ok(Math.max(...blade.map(r))<1.4)
  const vanes=points(assembly.children.find(o=>o.material===mats.titanium)).filter(p=>p.z>-.95&&p.z<-.74&&r(p)<1.401)
  assert.equal(vanes.length,36*12)
  assert.ok(Math.min(...vanes.map(p=>p.z))>blades.position.z+Math.max(...blade.map(p=>p.z)))
  assert.ok(Math.max(...hub.filter(p=>r(p)>.36).map(p=>p.z))>=Math.max(...roots.map(p=>p.z)))
})

test('auxiliary oleo rods move with their truck and stay inside their glands',()=>{
  const make=makeGear(mats),a=createFlight()
  for(const [i,[x,z]] of trucks.entries()){
    const root=new T.Group(),update=make(root,x,z,!x)
    const rods=[]
    root.traverse(o=>{if(o.material===mats.chrome)rods.push(o)})
    const dx=x?.203:.129
    for(const extension of [-.15,0,.18]){
      update(a,i,extension)
      root.updateMatrixWorld(true)
      const base=-5.5+wheelRadius(!x)
      for(const s of [-1,1]){
        const rod=rods.flatMap(o=>points(o).map(p=>o.localToWorld(p)))
          .filter(p=>Math.abs(p.x-x-s*dx)<.046&&Math.abs(p.z-z-.129)<.046)
        assert.ok(Math.max(...rod.map(p=>p.y))>base+.831)
        assert.ok(Math.abs(Math.min(...rod.map(p=>p.y))-(base+.523-extension))<1e-5)
      }
    }
  }
})

test('deployed spoilers have a closed tapered rim with one mesh per panel',()=>{
  for(const side of [-1,1]){
    const root=new T.Group(),update=makeWing(root,mats,side),a=createFlight()
    a.system.spoiler=1
    update(a,1.96)
    root.updateMatrixWorld()
    let count=0
    root.traverse(o=>{
      if(o.material!==mats.spoiler)return
      count++
      const p=points(o),index=o.geometry.index.array,edges=new Map()
      const key=i=>p[i].toArray().join(',')
      for(let j=0;j<index.length;j++){
        const edge=[key(index[j]),key(index[j%3===2?j-2:j+1])].sort().join('/')
        edges.set(edge,(edges.get(edge)||0)+1)
      }
      assert.ok([...edges.values()].every(n=>n===2))
      const depth=i=>p[i].y-Math.min(...p.filter(v=>v.x===p[i].x&&v.z===p[i].z).map(v=>v.y))
      assert.ok(Math.abs(depth(0)-.053)<1e-5&&Math.abs(depth(4)-.014)<1e-5)
    })
    assert.equal(count,6)
  }
})

test('beacons meet the shell and the aft light reappears on reversing the view',async t=>{
  canvasStub(t)
  const previous=globalThis.DOMParser
  globalThis.DOMParser=class {parseFromString(){return {querySelectorAll:()=>[]}}}
  t.after(()=>{if(previous)globalThis.DOMParser=previous;else delete globalThis.DOMParser})
  const model=airframe({}),a=createFlight(),camera=new T.PerspectiveCamera()
  await model.ready
  const skin=model.hull.children.find(o=>o.material?.isMeshPhysicalMaterial&&o.material.map)
  const lamps=model.root.children.filter(o=>o.geometry?.type==='SphereGeometry')
  assert.equal(lamps.length,3)
  for(const lamp of lamps){
    const {y,z}=lamp.position,side=Math.sign(y)
    const ray=new T.Raycaster(new T.Vector3(.001,side*10,z),new T.Vector3(0,-side,0))
    const hit=ray.intersectObject(skin)[0]
    const exposed=side*(y-hit.point.y)
    assert.ok(exposed>0&&exposed<lamp.geometry.parameters.radius)
  }
  // Independent flex must survive the shared mirrored mesh buffers.
  a.wings.tip=[.35,1.65]
  a.air.airspeed=80
  model.update(a,true,true)
  const port=model.root.children.find(o=>o.position.x===-21.8&&o.position.z===model.outerEngine.position.z)
  assert.ok(Math.abs(port.position.y-(-1.78+.35*bending(21.8)))<.0001)
  assert.ok(Math.abs(model.outerEngine.position.y-(-1.78+1.65*bending(21.8)))<.0001)
  const lines=[]
  model.root.traverse(o=>{if(o.isLine&&o.userData.bend)lines.push(o)})
  assert.equal(lines.length,26)
  for(const line of lines){
    const side=line.geometry.attributes.position.getX(0)<0?0:1
    assert.equal(line.position.y,a.wings.tip[side]*line.userData.bend)
  }
  a.wings.tip.fill(0)
  a.system.bus=a.system.nav=true
  model.update(a,false,false)
  const tail=lamps.find(o=>o.position.z>30)
  for(const sign of [-1,1]){
    camera.position.copy(model.root.localToWorld(new T.Vector3(0,0,sign*85)))
    model.view(camera)
    assert.equal(tail.visible,sign>0)
  }
})

test('tip position lights clear the outer rib and follow the flexed tip',()=>{
  for(const side of [-1,1]){
    const root=new T.Group(),update=makeWing(root,mats,side),a=createFlight()
    a.system.bus=a.system.nav=true
    const lamps=root.children[0].children.find(o=>o.isGroup&&o.position.x>34)
    const nav=lamps.children[0],base=lamps.position.y
    assert.ok(lamps.position.x+nav.children[0].geometry.parameters.radius>jet.span/2)
    for(const load of [-.5,1.96,3.23]){
      update(a,load)
      assert.ok(Math.abs(lamps.position.y-base-load*bending(lamps.position.x))<.001)
      update.view({x:-side,z:0})
      assert.equal(nav.visible,false)
      update.view({x:side,z:0})
      assert.equal(nav.visible,true)
    }
  }
})
