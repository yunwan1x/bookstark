import test from 'node:test'
import assert from 'node:assert/strict'
import * as modules from 'node:module'
import {createFlight} from '../src/sim/flight.js'
import {instruments,bindInstrumentAtlas} from '../src/ui/instruments.js'

function canvas(){
  const commands=[],listeners={}
  const c=new Proxy({getImageData:()=>({data:[]}),createLinearGradient:()=>c,createRadialGradient:()=>c,addColorStop(){}},
    {get:(o,k)=>k in o?o[k]:(...args)=>commands.push([k,...args])})
  return {commands,listeners,addEventListener(type,fn){listeners[type]=fn},getContext(){return c}}
}

test('each visible display uses the latest full-precision frame, including power restoration',()=>{
  for(const model of ['b748','a380']){
    const a=createFlight('final',{model}),target=canvas(),reference=canvas()
    const request=instruments(target),draw=instruments(reference),consume=bindInstrumentAtlas(target)
    assert.deepEqual([target.width,target.height],[2130,404])
    assert.equal(consume(),false)
    for(let i=0;i<12;i++){
      reference.commands.length=target.commands.length=0
      request(a)
      a.bank+=.000001
      a.ap.heading+=.0001
      a.air.ias+=.0001
      a.spool[0]+=.00001
      a.system.instruments.nd=i%3
      a.system.instruments.sysPage=i%4
      a.system.instruments.n1Page=i%2
      request(a)
      assert.equal(target.commands.length,0)
      assert.equal(consume(),true)
      draw(a)
      assert.deepEqual(target.commands,reference.commands)
      assert.equal(consume(),false)
    }
    a.system.bus=false
    request(a)
    assert.equal(consume(),true)
    request(a)
    assert.equal(consume(),false)
    target.listeners.contextrestored()
    request(a)
    assert.equal(consume(),true)
    a.system.bus=true
    request(a)
    assert.equal(consume(),true)
  }
})

// Resolve the bundled Three runtime directly, without building an app.
test('active station alone participates in matrix updates, and all screens share one upload',
  {skip:!modules.registerHooks&&'requires Node 22.15+ module hooks'},async t=>{
  const hooks=modules.registerHooks({resolve(id,ctx,next){
    if(id==='three')return {url:new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href,shortCircuit:true}
    if(/\.(webp|svg)$/.test(id))return {url:'data:text/javascript,export default 0',shortCircuit:true}
    return next(id,ctx)
  }})
  const previous=globalThis.document
  t.after(()=>{hooks.deregister();globalThis.document=previous})
  globalThis.document={createElement:canvas}
  const T=await import('three')
  const {flightdeck}=await import('../src/render/flightdeck.js')
  const target=canvas(),display=instruments(target)
  const bind={hide(){},register:()=>()=>{},project(){}}
  const deck=flightdeck(target,{}, {},bind,(_,opts)=>new T.MeshStandardMaterial(opts))
  const a=createFlight('takeoff')
  const metrics={}
  const renderer={domElement:{clientWidth:1920,clientHeight:1080},clearDepth(){},render(scene,camera){
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let nodes=0,faces=0,visible=0
    scene.traverse(part=>{
      nodes++
      const map=part.material?.map
      if(map?.image!==target)return
      faces++
      metrics.map=map
      if(!frustum.intersectsObject(part))return
      visible++
      part.onBeforeRender(renderer,scene,camera,part.geometry,part.material,null)
    })
    Object.assign(metrics,{nodes,faces,visible})
  }}
  function frame(mode){
    target.commands.length=0
    deck.select(mode)
    deck.optics(renderer.domElement)
    display(a)
    deck.draw(renderer,a)
    return metrics.map.version
  }
  // The early depth pass must use the exact same lining as the final
  // cockpit. A failed draw must not leak depth or clear state into other views.
  const world=new T.Scene(),eye=new T.PerspectiveCamera()
  const events=[]
  const outside={autoClear:true,getContext:()=>({depthRange:(a,b)=>events.push([a,b])}),
    render(node,camera){events.push([node,camera,this.autoClear])}}
  function checkCover(mode){
    deck.select(mode)
    deck.optics(renderer.domElement)
    events.length=0
    deck.outside(outside,world,eye)
    assert.deepEqual(events[0],[0,0])
    const [cover,lens,clear]=events[1]
    assert.ok(cover.isMesh&&cover.material.alphaTest>0&&!cover.material.transparent)
    assert.ok(lens.isPerspectiveCamera&&clear)
    assert.deepEqual(events[2],[0,1])
    assert.deepEqual(events[3],[world,eye,false])
    assert.equal(outside.autoClear,true)
    return cover
  }
  const captain=checkCover('pilot')
  assert.notEqual(captain,checkCover('wide'))
  assert.equal(captain,checkCover('pilot'))
  for(const failInWorld of [false,true]){
    events.length=0
    const failed={...outside,render(node){
      if((node===world)===failInWorld)throw Error('test draw failure')
    }}
    assert.throws(()=>deck.outside(failed,world,eye),/test draw failure/)
    assert.equal(failed.autoClear,true)
    assert.deepEqual(events.at(-1),[0,1])
  }
  // A second mask must never leak into the colour pass. Check the real
  // camera rays, including the extreme seat offsets, against both the
  // blocked pixels and the conservative bounds of the glass openings.
  const ray=new T.Raycaster()
  for(const mode of ['pilot','wide']){
    const wide=mode==='wide'
    deck.select(mode)
    deck.lighting('night','b748')
    for(const [w,h] of [[1366,768],[390,778],[320,508],[844,373]]){
      for(const d of [-1,0,1]){
        renderer.domElement={clientWidth:w,clientHeight:h}
        const f=deck.optics(renderer.domElement,{x:.035*d,y:.093*d,forward:.059*d})
        const portrait=w<h
        let mask,lens
        const pass={...outside,render(root,camera){
          if(root===world)return
          lens=camera
          mask=root.getObjectByName('Cockpit margin depth mask')
          assert.equal(mask.visible,portrait)
          assert.equal(mask.geometry.index.count,12)
          assert.ok(!mask.material.colorWrite&&mask.material.depthWrite&&!mask.material.transparent)
        }}
        deck.outside(pass,world,eye)
        assert.equal(mask.visible,false)
        if(!portrait)continue
        lens.updateMatrixWorld(true)
        mask.updateWorldMatrix(true,true)
        for(const z of [-120,0,130])for(const y of [wide?92:-334,590])for(const x of [-622,836,2294]){
          const at=1-z/1150
          const p=new T.Vector3((x-836)*at,(470.5-y)*at,z).project(lens)
          ray.setFromCamera(p,lens)
          assert.equal(ray.intersectObject(mask,false).length,0,mode+' blocked glass at '+[x,y,z])
        }
        let hits=0
        for(let i=0;i<100;i++){
          ray.setFromCamera({x:0,y:1-(i+.5)/50},lens)
          if(ray.intersectObject(mask,false).length)hits++
        }
        if(!d){
          const area=(Math.max(0,(wide?-72:-392)-f.oy)+Math.max(0,f.oy+f.h-980))/f.h
          assert.ok(Math.abs(area-hits/100)<.011)
          assert.ok(area>(wide?.47:.02))
          t.diagnostic(mode+' '+w+'x'+h+' blocked exterior area '+(area*100).toFixed(1)+'%')
        }
        const failed={...pass,render(){throw Error('interrupted prepass')}}
        assert.throws(()=>deck.outside(failed,world,eye),/interrupted prepass/)
        assert.equal(mask.visible,false)
      }
    }
  }
  renderer.domElement={clientWidth:1920,clientHeight:1080}
  const first=frame('pilot')
  assert.equal(metrics.faces,4)
  assert.equal(metrics.visible,4)
  assert.equal(metrics.map.generateMipmaps,true)
  assert.equal(metrics.map.minFilter,T.LinearMipmapLinearFilter)
  const pilot=metrics.nodes
  assert.equal(frame('ceiling'),first)
  assert.equal(metrics.faces,6)
  assert.equal(metrics.visible,0)
  assert.equal(target.commands.length,0)
  assert.equal(frame('wide'),first+1)
  assert.equal(metrics.visible,6)
  t.diagnostic('scene nodes pilot '+pilot+', wide '+metrics.nodes)
  assert.equal(frame('pilot'),first+2)
  assert.equal(metrics.nodes,pilot)

  const {modePanel}=await import('../src/render/deck-equipment.js')
  const root=new T.Group()
  root.userData.finish=(_,opts)=>new T.MeshStandardMaterial(opts)
  const refresh=modePanel(root,()=>{})
  const knob=root.children.filter(part=>part.userData.knob)[1].children[0]
  const map=root.children.find(part=>part.material?.map)?.material.map
  const before=map.version
  for(let i=0;i<100;i++){
    a.ap.heading=(359.5+i*.01)%360
    refresh(a,1)
    assert.equal(knob.rotation.z,-a.ap.heading*.12)
    assert.equal(map.version,before+1)
  }
  a.ap.heading=.5
  refresh(a,1)
  assert.equal(map.version,before+2)
  // With FD and CMD off, the FMA remains blank but TO/GA still lights.
  a.ap.fd=a.ap.cmd=false
  a.ap.vertical='ALT'
  refresh(a,1)
  const normal=map.version
  a.ap.vertical='GA'
  refresh(a,1)
  assert.equal(map.version,normal+1)
})
