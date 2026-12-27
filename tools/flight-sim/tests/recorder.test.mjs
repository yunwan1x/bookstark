import test from 'node:test'
import assert from 'node:assert/strict'
import {atTick,flightTrack,readTrack,recordStep} from '../src/sim/recorder.js'
import {createFlight} from '../src/sim/flight.js'
import {projection,regions,rad,chartRegion} from '../src/sim/regions.js'

const sample=[[0,-150,0,500,148,359,7,-444,0],[120,150,700,0,146,1,8,-350,12],[240,200,1310,0,136,12,8,0,0]]
const log={name:'测试',track:{region:'hk',points:sample}}
test('reject malformed records, interpolate true time and wrap through north',()=>{
  const valid=readTrack(log.track)
  assert.deepEqual(atTick(valid.points,60),[60,0,350,250,147,0,7,-397,6])
  assert.equal(atTick(valid.points,120)[6],8)
  assert.equal(atTick(valid.points,260),sample[2])
  for(const bad of [undefined,{}, {region:'__proto__',points:sample},{region:'hk',points:[...sample,...sample]}])assert.equal(readTrack(bad),undefined)
  for(const v of [NaN,null,1e12,{},'5',undefined]){
    const copy=structuredClone(log.track)
    if(v===undefined)delete copy.points[1][2]
    else copy.points[1][2]=v
    assert.equal(readTrack(copy),undefined)
  }
})
test('preserve touchdown rate, endpoints and phase on a 5000 second flight',()=>{
  const a=createFlight('final')
  for(let i=0;i<5000;i++){a.time=i;recordStep(a)}
  Object.assign(a,{time:5000,grounded:true,vh:0,touch:{time:5000,rate:-2}})
  recordStep(a)
  a.time=5000.25
  const {points}=readTrack(flightTrack(a))
  assert.ok(points.length<=768)
  assert.equal(points[0][0],0)
  assert.deepEqual(points.at(-2).slice(6,8),[8,-394])
  assert.equal(points.at(-1)[0],600030)
  assert.equal(points.at(-1)[7],0)
})

import {build} from 'esbuild'
import {resolve} from 'node:path'
const bundle=await build({entryPoints:['src/ui/debrief.js'],alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',plugins:[{name:'mock-tiles',setup(api){
    api.onLoad({filter:/geo-tiles\.js$/},()=>({contents:'export async function openTiles(){return {tiles:new Set(),dispose(){}}}'}))
    api.onLoad({filter:/terrain\.js$/},()=>({contents:'export const readTiles=r=>globalThis.tiles(r)'}))
  }}]})
const ui=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
test('north-up plot matches tile coordinates and corrects magnetic heading on both fields',()=>{
  for(const r of Object.values(regions)){
    const pr=projection(r),[a,b]=pr.uv(0,0)
    for(const [w,h] of [[320,210],[1280,470]]){
      const pts=[[0,-3000,2260],[1,0,r.threshold*10],[2,0,35000],[3,71000,-135000]]
      const frame=ui.trackFrame(r,pts,w,h)
      for(const p of pts){
        const [x,y]=frame.position(p),[u,v]=pr.uv(p[1]/10,p[2]/10)
        assert.ok(Math.abs(x-frame.x-(u-a)*pr.width*frame.scale)<1e-8)
        assert.ok(Math.abs(y-frame.y-(v-b)*pr.height*frame.scale)<1e-8)
        assert.ok(x>=45&&x<w-45&&y>=34&&y<h-34)
      }
      assert.ok(Math.abs(frame.rotation([0,0,0,0,0,r.magnetic])-(r.bearing-90)*rad)<1e-9)
    }
  }
})

function drawing(){
  const ops=[]
  const c=new Proxy({},{get:(o,k)=>o[k]??((...args)=>ops.push([k,...args]))})
  return {w:510,h:300,ops,c}
}
test('map paints without tiles then pins satellite origin and rotates just the plane',()=>{
  const base=drawing(),fg=drawing(),r=regions.hk,photo={}
  ui.drawChart(base,r,sample)
  assert.ok(!base.ops.some(o=>o[0]==='drawImage'))
  const f=ui.drawChart(base,r,sample,photo)
  assert.equal(base.ops.find(o=>o[0]==='drawImage')[1],photo)
  const p=atTick(sample,60)
  ui.drawPlane(fg,f,sample,p)
  assert.deepEqual(fg.ops.find(o=>o[0]==='translate'),['translate',...f.position(p)])
  assert.deepEqual(fg.ops.find(o=>o[0]==='rotate'),['rotate',f.rotation(p)])
  assert.equal(fg.ops.findIndex(o=>o[0]==='drawImage'),-1)
})

test('time series cursor maps elapsed time rather than sparse sample index',()=>{
  const chart=drawing(),pts=structuredClone(sample)
  pts[0][0]=55;pts[2][0]=120055
  const {tick,x,curves}=ui.plotSeries(chart,pts)
  assert.equal(tick(-100),55);assert.equal(tick(550),120055)
  assert.ok(Math.abs(tick(x(120))-120)<1e-8)
  assert.equal(curves[0].y(500),10)
  assert.equal(curves[1].y(148),10)
  assert.ok(curves[0].y(250)>curves[1].y(140))
  const flat=ui.plotSeries(chart,[[0,0,0,0,0,0,1],[2,0,0,0,0,0,2]])
  for(const curve of flat.curves)assert.equal(curve.y(0),flat.baseline)
})

test('playback pauses, scrubs, speeds up, stops at end and starts over',t=>{
  const queue=new Map()
  let id=0,now=0,p,playing
  t.mock.method(performance,'now',()=>now)
  globalThis.requestAnimationFrame=f=>{queue.set(++id,f);return id}
  globalThis.cancelAnimationFrame=n=>queue.delete(n)
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame})
  const step=ms=>{const f=queue.get(id);queue.delete(id);now+=ms;f(now)}
  const clock=ui.transport(sample,(point,on)=>{p=point;playing=on})
  clock.toggle();step(500);assert.equal(p[0],60)
  clock.toggle();assert.equal(queue.size,0)
  clock.seek(96);assert.equal(p[6],7)
  clock.rate(4);clock.toggle();step(100)
  assert.equal(p[0],144);assert.equal(p[6],8)
  step(600);assert.equal(p[0],240);assert.equal(playing,false)
  clock.toggle();assert.equal(p[0],0);assert.equal(playing,true)
  clock.seek(300);assert.equal(queue.size,0)
  clock.seek(-20);assert.equal(p[0],0)
})

test('panel ignores stale images, falls back on failure and handles malformed logs',async t=>{
  const loads=[],fields=new Map(),ops=drawing()
  function node(){
    return {clientWidth:510,clientHeight:300,children:[],textContent:'',hidden:false,
      setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},focus(){},
      getContext(){return ops.c},append(el){this.children.push(el)},replaceChildren(){this.children=[]}}
  }
  const root=node()
  root.hidden=true
  const get=key=>root.querySelector('.db-'+key)
  root.querySelector=k=>{
    if(!fields.has(k))fields.set(k,node())
    return fields.get(k)
  }
  globalThis.tiles=r=>new Promise((resolve,reject)=>loads.push({r,resolve,reject}))
  globalThis.window={devicePixelRatio:1}
  const history=node()
  globalThis.document={createElement:node,getElementById:()=>history}
  globalThis.ResizeObserver=class {observe(){} disconnect(){}}
  t.after(()=>{for(const key of ['window','tiles','document','ResizeObserver'])delete globalThis[key]})
  const panel=ui.replayPanel(root)
  panel.open({})
  assert.equal(get('error').hidden,false)
  assert.equal(history.inert,true)
  panel.open(log)
  assert.equal(get('hdg').textContent,'359°')
  assert.equal(get('phases').children.length,2)
  get('phases').children[1].onclick()
  assert.equal(get('phase').textContent,'接地')
  get('seek').value=60;get('seek').oninput()
  assert.equal(get('hdg').textContent,'000°')
  panel.open({...log,track:{...log.track,region:'tokyo'}})
  loads[0].resolve({photo:'hk'});await Promise.resolve()
  assert.equal(ops.ops.some(o=>o[0]==='drawImage'),false)
  loads[1].resolve({photo:'tokyo'});await Promise.resolve()
  assert.equal(ops.ops.find(o=>o[0]==='drawImage')[1],'tokyo')
  panel.open(log)
  loads[2].reject(new Error());await Promise.resolve()
  assert.match(get('status').textContent,/不可用/)
  panel.open(log)
  get('back').onclick()
  loads[3].resolve({photo:'hk'});await Promise.resolve()
  assert.equal(root.hidden,true)
  assert.equal(history.inert,false)
  assert.equal(ops.ops.filter(o=>o[0]==='drawImage').length,1)
  const route={region:'tokyo',route:true,points:sample.map(p=>[...p,p[5]])}
  panel.open({track:{...route,msl:true}})
  assert.equal(get('datum').textContent,'海拔高度 · FT')
  panel.open({track:route})
  assert.equal(get('datum').textContent,'相对高度 · FT')
  panel.close()
})

test('replay restores the selected model and the correct stop line while accepting legacy tracks',()=>{
  for(const [model,end] of [['a380',-356.395],['b748',-352],[undefined,-352],['unknown',-352]]){
    const track=readTrack({...log.track,model})
    const layer=drawing()
    ui.drawChart(layer,regions.hk,sample,null,track)
    assert.ok(layer.ops.some(([op,s,x])=>op==='lineTo'&&s===226&&Math.abs(x-end)<.001),model)
  }
})

test('wide and detailed chart tiles agree at the runway and cover both circuit turns',()=>{
  for(const region of Object.values(regions)){
    const wider=chartRegion(region)
    const map=projection(wider),detail=projection(region)
    for(const [x,s] of [[0,0],[0,region.length],[-9000,-21000],[9000,21000]]){
      const [u,v]=map.uv(x,s)
      assert.ok(u>0&&u<1&&v>0&&v<1)
      const [x0,y0]=detail.uv(x,s)
      assert.ok(Math.abs((u*wider.cols+wider.col)*2**(region.zoom-wider.zoom)-x0*region.cols-region.col)<1e-8)
      assert.ok(Math.abs((v*wider.rows+wider.row)*2**(region.zoom-wider.zoom)-y0*region.rows-region.row)<1e-8)
    }
    const canvas=drawing()
    ui.drawChart(canvas,region,sample,'detail',null,'overview')
    assert.deepEqual(canvas.ops.filter(v=>v[0]==='drawImage').map(v=>v[1]),['overview','detail'])
  }
})

test('cross-airport replay projects real positions and rotates by true heading',()=>{
  const pts=[regions.hk,regions.tokyo].map((r,i)=>[i*120,Math.round(r.lon*1e6),Math.round(r.lat*1e6),0,0,5,4,0,0,i?1:359])
  const base=drawing(),atlas={images:[{image:'globe',x:0,y:0,z:0}]}
  const frame=ui.drawChart(base,regions.tokyo,pts,atlas,{route:true})
  assert.equal(base.ops.find(o=>o[0]==='drawImage')[1],'globe')
  const p=atTick(pts,60)
  assert.equal(frame.rotation(p),-Math.PI/2)
  const [x,y]=frame.position(p)
  assert.ok(frame.route[0][0]<x&&x<frame.route[1][0])
  assert.ok(frame.route[0][1]>y&&y>frame.route[1][1])
})

test('date line replay wraps longitude, neighbouring tiles and cursor on the same arc',()=>{
  for(const sign of [-1,1]){
    const pts=[179999000,-179999000].map((lon,i)=>[i*120,sign*lon,31000000,30000,280,90,5,0,0,90])
    const base=drawing(),atlas={images:[{image:'west',z:1,x:0,y:0},{image:'east',z:1,x:1,y:0}]}
    const frame=ui.drawChart(base,regions.hk,pts,atlas,{route:true})
    const p=atTick(pts,60)
    assert.equal(Math.abs(p[1]),180e6)
    const [[x],[end]]=frame.route
    assert.ok(sign*(end-x)>0&&Math.abs(end-x)<5)
    assert.ok(Math.abs(frame.position(p)[0]-(x+end)/2)<1e-6)
    assert.equal(base.ops.filter(op=>op[0]==='drawImage').length,2)
  }
})
