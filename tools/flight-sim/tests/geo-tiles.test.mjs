import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {sourceURL,tileXY,rad} from '../src/render/geo-source.js'
import {regions} from '../src/sim/regions.js'

const {outputFiles}=await build({entryPoints:['src/render/geo-tiles.js'],bundle:true,write:false,
  format:'esm',loader:{'.bin':'binary'}})
const {openTiles,planTiles}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('Mercator wrapping, latitude limits, WMTS row order and Terrarium XYZ',()=>{
  assert.deepEqual(tileXY(0,-180,2),[0,2])
  assert.deepEqual(tileXY(0,540,2),[0,2])
  assert.ok(tileXY(-90,0,2)[1]<4)
  assert.equal(tileXY(90,0,2)[1],0)
  const [x,y]=tileXY(regions.hk.lat,regions.hk.lon,7).map(Math.floor)
  assert.deepEqual([x,y],[104,55])
  assert.ok(sourceURL('rgb',7,x,y).endsWith('/7/55/104.jpg'))
  assert.ok(sourceURL('dem',7,x,y).endsWith('/7/104/55.png'))
})

test('prefetch follows course and altitude, even at the dateline',()=>{
  const plan=(alt,bearing)=>planTiles(22.3,179.999,alt,bearing)
  const near=plan(100,90)
  assert.equal(new Set(near.map(t=>t.id)).size,near.length)
  assert.ok(near.some(t=>t.z===14&&t.x===0))
  assert.ok(near.every(t=>t.x>=0&&t.x<2**t.z&&t.y>=0&&t.y<2**t.z))
  assert.ok(plan(11000,90).every(t=>t.z<=12))
  const eastOfDateLine=b=>plan(100,b).filter(t=>t.x<4).length
  assert.ok(eastOfDateLine(90)>eastOfDateLine(270))
  for(const lat of [-90,90]){
    const polar=planTiles(lat,16,11000,0)
    assert.ok(polar.length>0&&polar.every(t=>t.y>=0&&t.y<2**t.z))
  }
})

test('charts and flight share the atlas until the last close, without sharing a mutable Set',async t=>{
  let decoded=0
  globalThis.createImageBitmap=async()=>{
    decoded++
    return {width:256,height:256,close(){}}
  }
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}})})}
  t.after(()=>{
    delete globalThis.createImageBitmap
    delete globalThis.document
  })
  const [flight,chart]=await Promise.all([openTiles(),openTiles()])
  const count=flight.tiles.size
  const image=[...flight.tiles][0].image
  assert.equal(decoded,count)
  assert.notEqual(flight.tiles,chart.tiles)
  assert.equal([...chart.tiles][0].image,image)
  chart.dispose()
  chart.dispose()
  assert.equal(flight.tiles.size,count)
  assert.equal(image.width,256)
  assert.ok(flight.sample(35.3606,138.7274)>3000)
  const replay=await openTiles()
  assert.equal(decoded,count)
  flight.dispose()
  assert.equal(image.width,256)
  replay.dispose()
  assert.equal(image.width,0)
})

test('real offline atlas covers the globe and both sides of VHHH–RJTT without network',async t=>{
  const atlas=await readFile('assets/globe.bin')
  assert.ok(atlas.length<650*1024)
  let calls=0
  const original=globalThis.fetch
  t.after(()=>{
    delete globalThis.createImageBitmap
    delete globalThis.document
    globalThis.fetch=original
  })
  globalThis.fetch=()=>{calls++;throw Error('unexpected network access')}
  globalThis.createImageBitmap=async blob=>{
    const bytes=Buffer.from(await blob.arrayBuffer())
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    return {width:256,height:256,close(){}}
  }
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}})})}
  const tiles=await openTiles()
  const keys=new Set([...tiles.tiles].map(tile=>tile.key))
  assert.equal(keys.size,tiles.tiles.size)
  for(let x=0;x<4;x++)for(let y=0;y<4;y++)assert.ok(keys.has([2,x,y].join('/')))
  // Independent spherical direct solution at 1% intervals. Test a 150 km
  // circle around each point, including the arrival and departure fields.
  const {hk:a,tokyo:b}=regions
  const lat=a.lat*rad,lon=a.lon*rad,delta=(b.lon-a.lon)*rad
  const angle=Math.acos(Math.sin(lat)*Math.sin(b.lat*rad)+Math.cos(lat)*Math.cos(b.lat*rad)*Math.cos(delta))
  const course=Math.atan2(Math.sin(delta),Math.cos(lat)*Math.tan(b.lat*rad)-Math.sin(lat)*Math.cos(delta))
  function direct(phi,lambda,d,brg){
    const p=Math.asin(Math.sin(phi)*Math.cos(d)+Math.cos(phi)*Math.sin(d)*Math.cos(brg))
    return [p,lambda+Math.atan2(Math.sin(brg)*Math.sin(d)*Math.cos(phi),Math.cos(d)-Math.sin(phi)*Math.sin(p))]
  }
  for(let i=0;i<=100;i++){
    const [phi,lambda]=direct(lat,lon,i*angle/100,course)
    for(let j=0;j<360;j+=15){
      const [p,l]=direct(phi,lambda,150/6371,j*rad)
      assert.ok(keys.has([7,...tileXY(p/rad,l/rad,7).map(Math.floor)].join('/')))
    }
  }
  for(const r of [a,b])assert.ok(Math.abs(tiles.sample(r.lat,r.lon)-r.elevation)<10)
  const fuji=tiles.sample(35.3606,138.7274)
  assert.ok(fuji>3000&&fuji<3800)
  const frozen=tiles.snapshot()
  for(const [lat,lon] of [[35.3606,138.7274],[a.lat,a.lon],[b.lat,b.lon],[29,126],
    [32,-180],[45,180],[90,30],[-90,0],[46,-110.25],[51,7.375]]){
    const [u,v]=tileXY(lat,lon,0)
    const expected=tiles.sample(lat,lon)
    assert.equal(tiles.sampleUV(u,v),expected)
    assert.equal(frozen.sampleUV(u,v),expected)
    for(const shift of [-1,1])assert.ok(Math.abs(frozen.sampleUV(u+shift,v)-expected)<1e-6)
  }
  assert.equal(frozen.sampleUV(.5,1.05),tiles.sample(-90,0))
  assert.equal(frozen.sampleUV(.5,-.05),tiles.sample(90,0))
  assert.equal(tiles.sample(29,126),0)
  assert.equal(tiles.sample(0,180),tiles.sample(0,-180))
  tiles.update(22,113,100,45)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(tiles.status().pending,0)
  assert.equal(calls,0)
  tiles.dispose()
  assert.equal(tiles.tiles.size,0)
  assert.equal(tiles.sample(35.3606,138.7274),0)
  assert.equal(frozen.sampleUV(...tileXY(35.3606,138.7274,0)),fuji)
})

test('inspection streaming budgets image tiles for the viewport and idles in space or at the poles',()=>{
  const plan=(lat,alt)=>planTiles(lat,179.999,alt,84,true)
  for(const alt of [90,12000,32000,220000,880000]){
    const list=plan(8,alt)
    assert.ok(list.length>0&&list.length<50)
    assert.equal(list.length,new Set(list.map(t=>t.id)).size)
    assert.ok(list.every(t=>t.x>=0&&t.y>=0&&t.x<2**t.z&&t.y<2**t.z))
    assert.ok(list.some(t=>t.x===0&&t.kind==='rgb'))
    assert.ok(list.every(t=>t.z<=14))
  }
  assert.ok(plan(8,600).some(t=>t.z===14))
  assert.ok(plan(8,880000).every(t=>t.z<9))
  for(const lat of [-90,90])assert.deepEqual(plan(lat,100),[])
  assert.deepEqual(plan(22,12400000),[])
})
