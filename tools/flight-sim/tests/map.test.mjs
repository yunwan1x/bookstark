import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {scenarios} from '../src/sim/flight.js'
import {projection,rad} from '../src/sim/regions.js'
import {stands} from '../src/sim/taxiways.js'

const result=await build({
  entryPoints:['src/ui/map.js'],bundle:true,write:false,format:'esm',
  banner:{js:'const window={devicePixelRatio:2},ResizeObserver=class {constructor(callback){this.callback=callback} observe(el){el.resize=this.callback} disconnect(){}}'},
  plugins:[{name:'mock-satellite',setup(build){
    build.onLoad({filter:/geo-tiles\.js$/},()=>({contents:'export async function openTiles(){return {tiles:new Set([{x:0,y:0,z:0,image:{}}]),dispose(){}}}'}))
    build.onLoad({filter:/terrain\.js$/},()=>({contents:'export async function readTiles(r,kind){if(kind!=="plan")throw Error("Unnecessary map layers");r.onRead?.();if(r.offlineFailure)throw Error("No tiles");return {photo:{width:32,height:32}}}'}))
  }}]
})
const {planner}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

// The chart uses uniform scaling, so track one angle and a scale per state.
function chart(clientWidth,clientHeight){
  const events={},stack=[],labels=new Map(),dashes=[],dots=[],attrs={}
  let state,photo,source
  const point=(x,y)=>{
    const {u,v,angle,k}=state,c=k*Math.cos(angle),s=k*Math.sin(angle)
    return {u:u+x*c-y*s,v:v+x*s+y*c,angle,k}
  }
  const c=new Proxy({
    setLineDash(a){if(a.length)dashes.push(a)},
    save(){stack.push(state)},restore(){state=stack.pop()},
    scale(n){state={...state,k:state.k*n}},
    translate(x,y){state=point(x,y)},rotate(n){state={...state,angle:state.angle+n}},
    measureText(){return {width:140}},
    drawImage(img,x,y){photo=point(x,y);source=img},
    arc(x,y,r){if(r===6)dots.push(point(x,y))},
    fillText(text,x,y){labels.set(text,point(x,y))}
  },{get:(target,key)=>target[key]??(()=>{})})
  const canvas={clientWidth,clientHeight,setAttribute(k,v){attrs[k]=v},setPointerCapture(){},
    addEventListener(key,fn){events[key]=fn},
    getContext(){dashes.length=dots.length=0;state={u:0,v:0,k:.5,angle:0};photo=null;labels.clear();return c}
  }
  return {show:planner(canvas),canvas,dots,attrs,events,dashes,press:key=>events.keydown({key}),labels,photo:()=>photo,source:()=>source}
}

test('a new plan owns map readiness even when the previous atlas resolves late',async()=>{
  const map=chart(320,171)
  const first=map.show(scenarios.final)
  assert.ok(map.labels.has(scenarios.final.name)&&!map.photo(),'airport diagram precedes the photo')
  const route=map.show({...scenarios.circuit,route:true})
  assert.equal(map.attrs['aria-busy'],'true')
  await first
  assert.equal(map.attrs['aria-busy'],'true')
  await route
  assert.equal(map.attrs['aria-busy'],'false')
  assert.ok(map.photo())
  const back=map.show(scenarios.final)
  assert.equal(map.attrs['aria-busy'],'true')
  assert.ok(map.labels.has(scenarios.final.name)&&!map.photo(),'previous route bitmap replaced')
  map.show.clear()
  assert.equal(map.canvas.width*map.canvas.height,1)
  await back
  assert.equal(map.attrs['aria-busy'],'false')
  map.show.dispose()
})

test('airport charts keep labels upright and aircraft aligned with imagery across zoom and stand changes',async()=>{
  for(const [width,height] of [[640,840],[970,420]]){
    const map=chart(width,height)
    for(const scenario of Object.values(scenarios))for(const {s} of scenario.full?stands:[scenario]){
      const {region:r,x,yaw=0}=scenario,proj=projection(r)
      const [u,v]=proj.uv(x,s)
      await map.show({...scenario,s})
      for(const key of ['0','-','+','+','+','+','+','0']){
        map.press(key)
        const photo=map.photo(),plane=map.labels.get('✈︎')
        const heading=(r.bearing-90+yaw)*rad
        assert.ok(Math.abs(plane.angle-heading)<1e-8)
        const px=plane.u+11*Math.sin(heading),py=plane.v-11*Math.cos(heading)
        assert.ok(Math.abs(px-photo.u-u*proj.width*photo.k)<1e-6)
        assert.ok(Math.abs(py-photo.v-v*proj.height*photo.k)<1e-6)
        const label=map.labels.get(scenario.h?scenario.name:r.airport+' · '+r.runway)
        for(const item of [label,map.labels.get('P1'),map.labels.get('P2')])assert.ok(Math.abs(item.angle)<1e-8)
        assert.ok(label.u>=81&&label.u<=width-81&&label.v>18&&py<height-12,scenario.name)
      }
    }
  }
})

test('the hidden local planner reads once on rotation, shares pending work and frees both canvases',async()=>{
  const map=chart(0,0)
  let reads=0
  const region={...scenarios.circuit.region,onRead(){reads++}}
  const hidden=map.show({...scenarios.circuit,region})
  assert.equal(reads,0)
  map.show.clear()
  await hidden
  assert.equal(reads,0)
  const visible=map.show({...scenarios.circuit,region})
  await map.show({...scenarios.takeoff,region})
  assert.equal(reads,0)
  Object.assign(map.canvas,{clientWidth:524,clientHeight:348})
  map.canvas.resize()
  await visible
  assert.equal(reads,1)
  assert.ok(map.photo()&&map.source().width===32)
  const image=map.source()
  map.show.clear()
  assert.equal(image.width*image.height,1)
  assert.equal(map.canvas.width*map.canvas.height,1)
})

test('abandoned tile failures are silent and current failures keep the selected runway diagram',async()=>{
  const map=chart(640,540)
  const missing={...scenarios.final,region:{...scenarios.final.region,offlineFailure:true}}
  const stale=map.show(missing)
  await map.show(scenarios.takeoff)
  await stale
  assert.ok(map.labels.has('VHHH · 07R')&&map.photo())
  await assert.rejects(map.show(missing),/No tiles/)
  assert.equal(map.attrs['aria-busy'],'false')
  assert.ok(map.labels.has(scenarios.final.name)&&!map.photo())
  await map.show(scenarios.final)
  assert.ok(map.photo())
})

test('flight plan overview keeps both airport rings out of the zoom controls',async()=>{
  for(const [width,height] of [[248,278],[270,278],[320,154],[320,171],[524,344]]){
    const map=chart(width,height)
    await map.show({...scenarios.circuit,route:true})
    const [start,end]=map.dots
    assert.equal(map.dots.length,2)
    assert.ok(start.u>=12&&end.u>start.u&&end.u<=width-70,'airport obscured at '+width)
    assert.ok(start.v<height-10&&end.v>10)
  }
})

test('first zoom on a compact plan keeps both endpoints clear of the rail, title and credits',async()=>{
  for(const [width,height] of [[240,278],[248,278],[270,278],[320,154],[320,171],[390,211],[524,344]]){
    const map=chart(width,height)
    await map.show({...scenarios.circuit,route:true})
    const initial=map.photo(),distances=[]
    for(let i=0;i<2;i++){
      if(i)map.press('+')
      assert.equal(map.dots.length,2)
      const [origin,end]=map.dots
      distances.push(Math.hypot(end.u-origin.u,origin.v-end.v))
      for(const {u,v} of map.dots){
        assert.ok(u>=12&&u<=width-69&&v>=12&&v<=height-28,'ring clearance at '+width+'x'+height)
      }
      for(const id of ['VHHH','RJTT']){
        const {u,v}=map.labels.get(id)
        assert.ok(u-28>=0&&u+28<=width-(height<170?42:58),id+' under buttons at '+width)
        assert.ok(u-28>=178||v-19>=50,id+' under distance at '+width+'x'+height)
      }
    }
    assert.ok(Math.abs(distances[1]/distances[0]-1.6)<1e-6,'geography moved independently of the chart')
    map.press('0')
    assert.deepEqual(map.photo(),initial)
    map.show.dispose()
  }
})

test('inter-airport chart keeps aircraft fixed under zoom, restores the overview and reverts to local tiles',async()=>{
  const map=chart(840,520),r=scenarios.circuit.region
  await map.show({...scenarios.circuit,route:true})
  assert.ok(map.labels.get('VHHH  香港国际').u<map.labels.get('RJTT  东京羽田').u)
  const current={region:r,route:{lat:29,lon:126,remaining:1500000},yaw:(59-r.bearing)*rad}
  await map.show(current)
  const photo=map.photo(),plane=map.labels.get('✈︎')
  assert.ok(Math.abs(plane.angle+31*rad)<1e-8)
  map.press('+')
  assert.ok(map.photo().u<photo.u)
  await map.show(current)
  assert.ok(Math.abs(map.labels.get('✈︎').u-plane.u)<1e-8)
  map.press('0')
  assert.deepEqual(map.photo(),photo)
  await map.show(scenarios.circuit)
  assert.ok(map.labels.has('P1'))
  map.show.dispose()
})

test('manual pan holds the selected area and reset restores aircraft following',async()=>{
  const map=chart(600,350),e=map.events
  const move=lon=>map.show({route:{lat:34,lon,remaining:1400000},region:scenarios.circuit.region,yaw:0})
  await move(125)
  assert.ok(map.dashes.length,'off-route flight has a dashed intercept')
  map.press('+')
  const a=map.photo()
  e.pointerdown({clientX:100,clientY:100,pointerId:1})
  e.pointermove({clientX:154,clientY:130,pointerId:1})
  e.lostpointercapture({pointerId:1})
  const b=map.photo()
  assert.ok(Math.abs(b.u-a.u-54)<1e-6&&Math.abs(b.v-a.v-30)<1e-6)
  assert.ok(map.labels.has('复位'))
  await move(126)
  assert.deepEqual(map.photo(),b)
  map.press('0')
  assert.ok(!map.labels.has('复位'))
  const overview=map.photo()
  e.wheel({deltaY:-1,offsetX:150,offsetY:120,preventDefault(){}})
  const wheel=map.photo()
  assert.ok(Math.abs((wheel.u-150)-1.6*(overview.u-150))<1e-6)
  assert.ok(Math.abs((wheel.v-120)-1.6*(overview.v-120))<1e-6)
  map.press('0')
  map.press('+')
  const before=map.photo()
  await move(127)
  assert.ok(map.photo().u<before.u)
  map.show.dispose()
})

test('date line crossings keep the plane and the active zoom continuous',async()=>{
  const map=chart(600,350)
  const move=lon=>map.show({route:{lat:31,lon,remaining:3750000},region:scenarios.circuit.region,yaw:0})
  await move(179.999)
  map.press('+')
  const before=map.labels.get('✈︎')
  await move(-179.999)
  const after=map.labels.get('✈︎')
  assert.ok(Math.hypot(before.u-after.u,before.v-after.v)<.1)
  map.show.dispose()
})
