import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {enter} from '../src/sim/fmc.js'
import {cduPage,position,progress} from '../src/render/cdu-pages.js'
import {describeControl} from '../src/ui/explain.js'
import {takeoffSpeeds} from '../src/sim/runway.js'
import {rad} from '../src/sim/regions.js'

const tap=(flight,...keys)=>keys.map(key=>enter(flight,key)).at(-1)
const models=['b748','a380']

test('route identifier is staged, copied, edited and deleted without coupling to AP',()=>{
  for(const model of models){
    const a=createFlight('takeoff',{model}),ap={...a.ap}
    tap(a,...'3U8876','L3')
    assert.equal(a.fmc.flightNo,'')
    assert.deepEqual(a.fmc.pending,['flightNo','3U8876'])
    tap(a,'EXEC')
    assert.equal(a.fmc.flightNo,'3U8876')
    tap(a,'L3','DEL','2','L3','EXEC')
    assert.equal(a.fmc.flightNo,'3U8872')
    tap(a,'DEL','L3','CLR','EXEC')
    assert.equal(a.fmc.flightNo,'3U8872')
    tap(a,'DEL','L3','EXEC')
    assert.equal(a.fmc.flightNo,'')
    assert.deepEqual(a.ap,ap)
  }
})

test('invalid, overlong or cancelled edits never apply truncated values',()=>{
  const a=createFlight('bay'),heading=a.ap.heading
  for(const input of ['AB','1234','AB1234567']){
    tap(a,'CLR',...input,'L3','EXEC')
    assert.equal(a.fmc.flightNo,'')
  }
  tap(a,'CLR',...'1E2','L1','EXEC')
  assert.equal(a.ap.heading,heading)
  tap(a,'CLR',...'AB123456','L3','POS','EXEC')
  assert.equal(a.fmc.flightNo,'')
  tap(a,'RTE','CLR',...'CA123','L3')
  a.system.bus=false
  const f={...a.fmc}
  assert.match(enter(a,'EXEC'),/通电/)
  tap(a,'CLR','NAV','DEL','A')
  assert.deepEqual(a.fmc,f)
})

test('existing plan loop and direct, altitude and performance selections stay independent',()=>{
  const a=createFlight('bay')
  for(const [key,page] of [['PREV','PROG'],['NEXT','RTE'],['NEXT','PERF'],['PREV','RTE']]){
    enter(a,key)
    assert.equal(a.fmc.page,page)
  }
  tap(a,...'270','L1','EXEC',...'12000','L2','EXEC')
  assert.equal(a.ap.heading,270)
  assert.equal(a.ap.altitude,12000)
  tap(a,'PERF',...'152','L2','EXEC')
  assert.equal(a.ap.vref,152)
  tap(a,'DIR','EXEC')
  assert.equal(a.ap.mode,'DIR')
  assert.equal(a.ap.heading,270)
})

test('magnetic track, threshold bearing and closing estimate follow the live velocity',()=>{
  const a=createFlight('final',{crosswind:8})
  assert.equal(progress(a).bearing,'337°')
  assert.equal(progress(a).ete,'0:39')
  assert.equal(progress(a).eteLabel,'ETE M:S')
  enter(a,'NAV')
  assert.equal(cduPage(a)[2][1][1],'337°')
  a.vs=-40
  assert.equal(progress(a).ete,'--:--')
  assert.equal(cduPage(a)[2][1][1],'157°')
  a.s=a.region.threshold
  assert.equal(progress(a).bearing,'---')
  assert.equal(position(a).lat,a.region.lat)
  assert.equal(position(a).lon,a.region.lon)
  a.x=500
  assert.equal(progress(a).bearing,'247°')
  assert.ok(Math.abs(position(a).lat-(a.region.lat-500*Math.sin(a.region.bearing*rad)*360/40075016.686))<1e-8)
})

test('live reference pages use indicated fuel flow and the simulator takeoff schedule',()=>{
  for(const model of models){
    const a=createFlight('takeoff',{model})
    enter(a,'NAV')
    for(const page of ['POS','FUEL','TO','NAV']){
      enter(a,'NEXT')
      assert.equal(a.fmc.page,page)
      const input=a.fmc.input
      enter(a,'L1')
      assert.equal(a.fmc.input,input)
      assert.match(a.fmc.error,/READ ONLY/)
    }
    enter(a,'TO')
    const {v1,vr,v2}=takeoffSpeeds(a)
    assert.deepEqual(cduPage(a)[2].map(r=>r[1]),[v1,vr,v2])
    a.wet=true
    assert.equal(cduPage(a)[2][0][1],v1-6)
    a.grounded=false
    assert.equal(cduPage(a)[2][0][1],'---')
    enter(a,'FUEL')
    if(model==='b748')assert.equal(cduPage(a)[2][0][3],2448)
    a.system.feed.fill(false)
    assert.equal(cduPage(a)[2][2][1],'--:--')
  }
})

// Capture the instrument's own draw calls without a renderer, browser or GPU.
test('all keys have separate targets, Chinese tooltips and functioning legends on both types',async t=>{
  const result=await build({stdin:{contents:`
    export * as T from 'three'
    export {computer} from './src/render/cdu.js'`,resolveDir:resolve('.')},
    alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
    bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty'}})
  const {T,computer}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
  const text=[],gradient=()=>({addColorStop(){}})
  const ctx=()=>new Proxy({fillText:s=>text.push(s),getImageData:()=>({data:[]}),
    createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>k in o?o[k]:()=>{}})
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const root=new T.Group(),input=[]
  root.userData.finish=(_,options)=>new T.MeshStandardMaterial(options)
  const display=computer(root,(...args)=>input.push(args))
  const monitor=computer(root,()=>{},true)
  const keys=input.filter(r=>r[6].startsWith('fmc:'))
  assert.equal(new Set(keys.map(r=>r[6])).size,keys.length)
  for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')assert.ok(keys.some(r=>r[6]==='fmc:'+ch))
  for(const [i,[,x,y,,w,h]] of keys.entries()){
    for(const [,u,v,,W,H] of keys.slice(i+1))assert.ok(Math.abs(x-u)>=(w+W)/2||Math.abs(y-v)>=(h+H)/2)
  }
  for(const model of models){
    const a=createFlight('takeoff',{model})
    for(const [, , , , , ,code] of keys){
      assert.match(describeControl(a,code)[0],/[一-龥]/)
      const b=createFlight('takeoff',{model})
      if(code==='fmc:RTE')b.fmc.page='PERF'
      if(code==='fmc:L3'||code==='fmc:DEL'||code==='fmc:CLR')b.fmc.input='CA110'
      if(code==='fmc:EXEC')b.fmc.pending=['heading',120]
      const before=JSON.stringify(b.fmc)
      enter(b,code.slice(4))
      assert.notEqual(JSON.stringify(b.fmc),before,code)
      assert.equal(b.fmc.error,'',code)
    }
    text.length=0
    display(a,1)
    assert.ok(text.includes(model==='a380'?'F-PLN':'ACT RTE 1'))
    assert.ok(text.includes(model==='a380'?'INSERT':'EXEC'))
    tap(a,...'123','L1')
    display(a,1)
    assert.ok(text.includes((model==='a380'?'TMPY':'MOD')+' HEADING 123'))
    tap(a,'CLR',...'CZ380','L3','EXEC')
    monitor(a,1)
    assert.ok(text.includes('CZ380'))
    for(const key of ['NAV','POS','FUEL','TO','RTE','PERF','PROG']){
      enter(a,key)
      for(const line of ['L1','L2','L3'])assert.ok(describeControl(a,'fmc:'+line)[2])
      display(a,1)
    }
    assert.ok(!text.some(s=>/NaN|undefined/.test(s)))
  }
})
