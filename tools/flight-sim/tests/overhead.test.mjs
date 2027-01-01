import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight,step} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {movePanel,stepPanel,alertState,panelInfo} from '../src/sim/panel.js'
const run=(a,seconds)=>{for(let i=0;i<seconds*120;i++)step(a)}
const air=(a,seconds)=>{for(let i=0;i<seconds*10;i++)stepPanel(a,.1)}

for(const model of ['b748','a380']){
  test(model+' individual generators and automatic disconnection of ground power',()=>{
    const a=createFlight('takeoff',{model}),s=a.system,o=s.overhead
    assert.deepEqual(o.hz,Array(4).fill(model==='a380'?370:400))
    a.spool[1]=.5
    assert.match(movePanel(a,'external'),/驻车/)
    command(a,'battery')
    assert.equal(o.hz[1],model==='a380'?570:400)
    for(let i=1;i<=4;i++){
      movePanel(a,'gen'+i)
      assert.equal(o.online.filter(Boolean).length,4-i)
      assert.equal(s.bus,i<4)
    }
    command(a,'parking')
    movePanel(a,'external')
    assert.ok(o.external&&s.bus)
    command(a,'parking')
    assert.ok(!o.external&&!s.bus)
    movePanel(a,'gen2')
    assert.ok(o.online[1]&&s.bus)
    command(a,'feed',1)
    assert.ok(!s.bus&&!o.online[1]&&!o.flow[1])
  })
  test(model+' APU electrical and pneumatic sources have separate interlocks and restart',()=>{
    const a=createFlight('start',{model}),s=a.system,o=s.overhead
    movePanel(a,'external')
    command(a,'apu')
    run(a,11)
    assert.equal(s.apuSpeed,1)
    movePanel(a,'external')
    assert.ok(s.bus&&o.active.every(Boolean))
    movePanel(a,'apuGen')
    assert.ok(!s.bus&&!o.active.some(Boolean))
    command(a,'battery')
    movePanel(a,'crossfeed')
    assert.match(command(a,'engine',3),/交输/)
    assert.equal(command(a,'engine',0),'')
    assert.ok(s.start[0]&&!o.active.some(Boolean))
    movePanel(a,'apuBleed')
    assert.ok(!s.start[0]&&!o.left&&!o.right)
    assert.match(command(a,'engine',0),/APU 引气/)
    command(a,'startup')
    run(a,35)
    assert.ok(s.idle.every(n=>n===1)&&!s.apu&&!a.ground.sequence)
    assert.ok(o.active.every(Boolean)&&o.online.every(Boolean))
  })
  test(model+' towing requires independent onboard power',()=>{
    const a=createFlight('circuit',{model})
    movePanel(a,'external')
    run(a,2)
    assert.match(command(a,'push'),/外接电源/)
    assert.ok(!a.ground.tug)
    command(a,'battery')
    assert.equal(command(a,'push'),'')
    assert.ok(a.ground.tug&&!a.system.overhead.external&&a.system.bus)
    assert.match(movePanel(a,'gen1'),/牵引车/)
  })
  test(model+' isolated manifolds, thermal inertia, cabin pressure loss and recovery',()=>{
    const a=createFlight('cruise',{model}),o=a.system.overhead
    assert.equal(o.active.length,model==='a380'?2:3)
    assert.ok(o.delta>6&&o.delta<8.8)
    movePanel(a,'crossfeed')
    for(const key of ['bleed1','bleed2'])movePanel(a,key)
    assert.deepEqual(o.active,model==='a380'?[false,true]:[false,true,true])
    movePanel(a,'crossfeed')
    assert.ok(o.active.every(Boolean))
    movePanel(a,'cockpitSet',99)
    movePanel(a,'cabinSet',-99)
    assert.equal(o.cockpitSet,30)
    assert.equal(o.cabinSet,16)
    assert.equal(o.cabinTemp,22)
    air(a,60)
    assert.ok(o.cockpitTemp>28&&o.cabinTemp<18&&a.system.instruments.tempR>27)
    const start=o.delta
    o.packs.forEach((_,i)=>movePanel(a,'pack'+(i+1)))
    assert.equal(alertState(a),'PACK')
    air(a,65)
    assert.equal(alertState(a),'CAB ALT')
    assert.ok(o.delta<start&&o.rate>0)
    movePanel(a,'pack1')
    air(a,410)
    assert.ok(o.delta>start-.1&&alertState(a)==='')
    assert.match(movePanel(a,'outflow'),/自动增压/)
    movePanel(a,'automatic')
    movePanel(a,'outflow',-99)
    air(a,500)
    assert.ok(o.delta<=8.801&&o.delta>8.79)
    movePanel(a,'outflow',99)
    air(a,5)
    assert.ok(o.delta<8.8&&o.rate>0)
  })
}

test('each overhead control has a Chinese hint and clear sightline in each ceiling frame',async()=>{
  const result=await build({stdin:{contents:`export * as T from 'three'
    export {flightdeck} from './src/render/flightdeck.js'`,resolveDir:resolve('.')},
    alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
    bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty'}})
  const {T,flightdeck}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
  const gradient=()=>({addColorStop(){}})
  const canvas=()=>new Proxy({getImageData:()=>({data:[]}),createLinearGradient:gradient,createRadialGradient:gradient},
    {get:(o,k)=>k in o?o[k]:(()=>{})})
  globalThis.document={createElement:()=>({getContext:canvas})}
  try{
    const controls=[]
    const input={hide(){},register:wide=> (obj,x,y,z,w,h,key)=>controls.push({obj,x,y,z,w,h,key,wide}),project(){}}
    const deck=flightdeck({}, {}, {},input,(_,opts)=>new T.MeshStandardMaterial(opts))
    const ray=new T.Raycaster()
    let camera,visible
    const renderer={clearDepth(){},render(scene,cam){
      camera=cam
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld(true)
      visible=[]
      scene.traverseVisible(node=>{if(node.isMesh&&!node.material.transparent)visible.push(node)})
    }}
    const lineage=obj=>{
      const family=[]
      for(;obj;obj=obj.parent)family.push(obj)
      return family
    }
    for(const model of ['b748','a380']){
      const a=createFlight('takeoff',{model})
      deck.lighting('day',model)
      for(const [clientWidth,clientHeight] of [[1366,768],[844,390],[390,844]]){
        renderer.domElement={clientWidth,clientHeight}
        deck.select('ceiling')
        const frame=deck.optics(renderer.domElement)
        assert.ok(frame.oy<=-490&&frame.oy+frame.h>205)
        deck.draw(renderer,a)
        const items=controls.filter(t=>/^(aux|rot):(gen\d|pack\d|bleed\d|apuGen|external|crossfeed|automatic|apuBleed|outflow|cockpitSet|cabinSet)$/.test(t.key)&&lineage(t.obj).every(n=>n.visible))
        assert.equal(items.length,model==='a380'?18:19)
        for(const t of items){
          assert.match(panelInfo(a,t.key.split(':')[1])[0],/[一-龥]/)
          const p=t.obj.localToWorld(new T.Vector3(t.x,t.y,t.z)).project(camera)
          assert.ok(Math.abs(p.x)<.89&&Math.abs(p.y)<.8,t.key+' near viewport edge')
          ray.setFromCamera(p,camera)
          const hit=ray.intersectObjects(visible,false)[0]?.object
          assert.ok(lineage(hit).includes(t.obj),t.key+' occluded')
        }
        // Framing just the electrical rack can strand the outer lamps,
        // engine start switches and windshield heat on a narrow phone.
        const edges=controls.filter(t=>t.wide&&/^(aux:(taskLamp[LR]|windowHeat|defog)|engine:[03]|rot:dome|rot:wiper[LR])$/.test(t.key))
        assert.equal(edges.length,9)
        for(const t of edges){
          assert.ok(lineage(t.obj).every(n=>n.visible),t.key+' hidden')
          const p=t.obj.localToWorld(new T.Vector3(t.x,t.y,t.z)).project(camera)
          assert.ok(Math.abs(p.x)<.97&&Math.abs(p.y)<.9,t.key+' outside overhead')
          ray.setFromCamera(p,camera)
          const hit=ray.intersectObjects(visible,false)[0]?.object
          assert.ok(lineage(hit).includes(t.obj),t.key+' lower row obstructed')
        }
        deck.pan(0,-1)
        assert.ok(deck.optics(renderer.domElement).oy>frame.oy)
        deck.select('wide')
        const wide=deck.optics(renderer.domElement)
        const portrait=clientHeight>clientWidth
        const h=portrait?(model==='a380'?1530:1400)*clientHeight/clientWidth:
          Math.max(940,1672*clientHeight/clientWidth)
        const y=h<941?(941-h)/2:941+.36*Math.max(0,h-1700)-h
        assert.ok(Math.abs(wide.h-h)<1e-7&&Math.abs(wide.oy-y)<1e-7)
        for(const f of [frame,wide])assert.ok(Math.abs(f.w/f.h-clientWidth/clientHeight)<1e-9)
        deck.draw(renderer,a)
        assert.ok(items.every(t=>lineage(t.obj).every(n=>n.visible)===(clientHeight>clientWidth)))
      }
    }
  }finally{delete globalThis.document}
})
