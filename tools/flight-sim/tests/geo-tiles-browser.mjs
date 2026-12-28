// Exercise real browser decoders and IndexedDB. All remote tiles are mocked.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import assert from 'node:assert/strict'

const {outputFiles}=await build({entryPoints:['src/render/geo-tiles.js'],bundle:true,write:false,
  format:'iife',globalName:'geo',loader:{'.bin':'binary'}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url()==='https://flight.invalid/'
    ?route.fulfill({contentType:'text/html',body:'<!doctype html>'}):route.abort())
  await page.goto('https://flight.invalid/')
  await page.addScriptTag({content:outputFiles[0].text})
  const result=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const context=canvas.getContext('2d')
    context.fillStyle='rgb(129,44,128)' // 300.5 m in Terrarium
    context.fillRect(0,0,256,256)
    const dem=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    const rgb=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'))
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
    let peak=0,running=0,calls=0,fail=false,policy=true
    window.fetch=async(url,options)=>{
      calls++
      policy&&=options.credentials==='omit'&&options.mode==='cors'&&options.referrerPolicy==='no-referrer'
      peak=Math.max(peak,++running)
      await sleep(3)
      running--
      if(fail===true||fail==='dem'&&url.endsWith('.png'))throw Error('Network unavailable')
      return new Response(url.endsWith('.png')?dem:rgb)
    }
    const location=[22.3,113.9,500,50]
    async function load(db,position=location){
      db.update(...position)
      const start=performance.now()
      while(db.status().pending){
        if(performance.now()-start>12000)throw Error('Request queue stalled')
        await sleep(5)
      }
      return {...db.status(),height:db.sample(...position),calls}
    }
    const read=IDBObjectStore.prototype.get
    let reads=0
    IDBObjectStore.prototype.get=function(key){reads++;return read.call(this,key)}
    const first=await geo.openTiles()
    const fresh=await load(first)
    const other=[35.5,139.7,250,160]
    await load(first,other)
    if(reads||calls)throw Error('Empty offline cache read or fetched missing tiles')
    const bitmaps=[...first.tiles].map(t=>t.image)
    const valid=bitmaps.every(img=>img.width===256&&img.height===256)
    first.dispose()
    const released=bitmaps.every(img=>img.width===0)

    const service=await geo.openTiles(true)
    const base=service.snapshot()
    const online=await load(service)
    const uv=geo.tileXY(location[0],location[1],0)
    if(base.sample(...location)!==fresh.height||service.snapshot().sample(...location)!==300.5||
      base.sampleUV(...uv)!==fresh.height||service.snapshot().sampleUV(...uv)!==300.5)
      throw Error('DEM published through a retained terrain snapshot')
    service.dispose()
    const saved=await geo.openTiles(false)
    const offline=await load(saved)
    const readsBefore=reads
    const outside=await load(saved,other)
    if(reads!==readsBefore||outside.available||outside.unavailable||outside.fromCache||calls!==offline.calls)
      throw Error('Offline cache reported stale hits or queried missing keys')
    saved.dispose()
    IDBObjectStore.prototype.get=read

    // A valid 256x256 JPEG is still an invalid Terrarium tile. An offline
    // flight should drop it, then an online pass should repair only that tile.
    const key=geo.planTiles(...location).find(task=>task.kind==='dem').id
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open('flight-sim-eox2016-terrarium')
      open.onerror=reject
      open.onsuccess=()=>{
        const db=open.result
        const tx=db.transaction('tiles','readwrite')
        tx.objectStore('tiles').put({blob:rgb,used:Date.now()},key)
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=reject
      }
    })
    const damaged=await geo.openTiles(false)
    const partial=await load(damaged)
    damaged.dispose()
    const repair=await geo.openTiles(true)
    const repaired=await load(repair)
    repair.dispose()

    // The observer's optional LODs use the same persistent cache,
    // but keep their own live requests and immutable collision snapshots.
    const observer=await geo.openTiles(true)
    const city=[48.858,2.338,9500,0,true]
    const space=[48.858,2.338,14000000,0,true]
    const before=calls
    const farAway=await load(observer,space)
    if(calls!==before||farAway.available)throw Error('Space issued a request')
    const urban=await load(observer,city)
    if(urban.height!==300.5||!urban.available)throw Error('No surface detail')
    const idle=await load(observer,space)
    if(idle.pending||idle.available)throw Error('Space retained a visible tile')
    observer.dispose()
    const cachedObserver=await geo.openTiles(false)
    const offlineCity=await load(cachedObserver,city)
    if(offlineCity.available!==urban.available||offlineCity.available!==offlineCity.fromCache||
        offlineCity.calls!==urban.calls)throw Error('Camera cached tiles did not survive reopening offline')
    cachedObserver.dispose()

    // Disable storage to isolate retries and the in-memory LRU.
    Object.defineProperty(globalThis,'indexedDB',{get(){throw Error('blocked')}})
    const memory=await geo.openTiles(true)
    const warm=await load(memory)
    const away=await load(memory,[22.3,113.93,500,50])
    const turn=await load(memory)
    const far=await load(memory,other)
    memory.dispose()

    // A → B → A within one turn of the event loop. Cancelled requests
    // must be rescheduled without registering source failures.
    const fetchTile=window.fetch
    let started=0
    const back=await geo.openTiles(true)
    window.fetch=(url,options)=>{
      if(++started>3)return fetchTile(url,options)
      return new Promise((resolve,reject)=>{
        options.signal.addEventListener('abort',()=>reject(new Error('Cancelled')))
      })
    }
    back.update(...location)
    await sleep(0)
    if(started!==3)throw Error('Expected three active requests')
    back.update(...other)
    const revisit=await load(back)
    back.dispose()
    window.fetch=fetchTile

    fail=true
    const retry=await geo.openTiles(true)
    const broken=await load(retry)
    fail=false
    let now=Date.now()+61000
    Date.now=()=>now
    const restored=await load(retry)
    retry.dispose()

    // A failing elevation source must not suppress working imagery, and
    // network retries must wait until the per-source cooldown expires.
    fail='dem'
    const mixed=await geo.openTiles(true)
    const degraded=await load(mixed)
    now+=16000
    fail=false
    const paused=await load(mixed)
    now+=45000
    const resumed=await load(mixed)
    mixed.dispose()
    if(!degraded.available||!degraded.unavailable||degraded.available+degraded.unavailable!==warm.available||
      degraded.height!==fresh.height||paused.calls!==degraded.calls||paused.retryIn!==44||
      resumed.unavailable||resumed.available!==warm.available||resumed.height!==300.5)
      throw Error('Partial source failure did not isolate or recover correctly')

    let aborted=0
    window.fetch=(_,options)=>new Promise((resolve,reject)=>{
      options.signal.addEventListener('abort',()=>{
        aborted++
        reject(new Error('Cancelled'))
      })
    })
    const cancel=await geo.openTiles(true)
    cancel.update(...location)
    await sleep(10)
    cancel.dispose()
    await sleep(5)
    if(aborted!==3||cancel.status().pending||cancel.tiles.size)throw Error('Disposal left requests active')
    return {fresh,valid,released,online,offline,partial,repaired,revisit,warm,away,turn,far,broken,restored,peak,policy}
  })
  const {fresh,valid,released,online,offline,partial,repaired,revisit,warm,away,turn,far,broken,restored,peak,policy}=result
  assert.deepEqual(errors,[])
  assert.ok(valid&&released&&policy)
  assert.equal(peak,3)
  assert.equal(fresh.calls,0)
  assert.ok(online.loaded>0&&online.failed===0&&online.demRevision>1)
  assert.equal(online.height,300.5)
  assert.equal(offline.height,online.height)
  assert.equal(offline.calls,online.calls)
  assert.equal(offline.cached,online.loaded)
  assert.equal(offline.available,offline.fromCache)
  assert.equal(offline.fromCache,online.loaded)
  assert.equal(partial.calls,offline.calls)
  assert.equal(partial.available,offline.available-1)
  assert.equal(repaired.loaded,1)
  assert.equal(repaired.fromCache,partial.available)
  assert.equal(repaired.height,300.5)
  assert.equal(revisit.available,online.loaded)
  assert.equal(revisit.failed,0)
  assert.equal(revisit.backoff,false)
  assert.ok(warm.loaded>0&&away.loaded>warm.loaded)
  assert.equal(turn.calls,away.calls)
  assert.equal(turn.fromCache,away.loaded-warm.loaded)
  assert.ok(far.resident<=96&&far.loaded>96)
  assert.ok(broken.failed>=6&&broken.failed<=10&&broken.backoff)
  assert.equal(broken.unavailable,warm.available)
  assert.equal(broken.available,0)
  assert.ok(broken.retryIn>=59&&broken.retryIn<=60)
  assert.equal(restored.unavailable,0)
  assert.equal(restored.retryIn,0)
  assert.ok(restored.loaded>0&&!restored.backoff)
  console.log('Offline imagery, Terrarium, cache, concurrency and backoff OK',result)
}finally{await browser.close()}
