import archive from '../../assets/globe.bin'
import {rad,sourceURL,tileXY} from './geo-source.js'
import {tileCache} from './geo-cache.js'
export {tileXY}

const keyOf=(z,x,y)=>z+'/'+x+'/'+y
const wrap=(x,n)=>(x+n)%n

// Store ordinary canvases so both Three.js (with flipY) and the 2D chart
// draw these exactly like the existing airport atlases.
async function decode(blob,dem=false){
  // Lossy imagery can decode successfully but cannot represent Terrarium
  // byte values. Reject a mislabelled cache or provider response.
  if(dem&&blob.type.startsWith('image/')&&blob.type!=='image/png')throw Error('Invalid terrain format')
  const bitmap=await createImageBitmap(blob,{colorSpaceConversion:'none'})
  try{
    if(bitmap.width!==256||bitmap.height!==256)throw Error('Invalid map tile size')
    const image=document.createElement('canvas')
    image.width=image.height=256
    const ctx=image.getContext('2d',{willReadFrequently:dem})
    ctx.drawImage(bitmap,0,0)
    if(!dem)return image
    const pixels=ctx.getImageData(0,0,256,256).data
    const grid=new Float32Array(256*256)
    for(let i=0;i<grid.length;i++){
      const p=i*4
      grid[i]=Math.max(0,pixels[p]*256+pixels[p+1]+pixels[p+2]/256-32768)
    }
    image.width=0
    return {grid,size:256}
  }finally{bitmap.close()}
}

async function readAtlas(tiles,levels){
  const data=new DataView(archive.buffer,archive.byteOffset,archive.byteLength)
  const records=[]
  let offset=1
  for(let i=0;i<archive[0];i++){
    const z=archive[offset],size=archive[offset+1]
    const x=data.getUint16(offset+2,true),y=data.getUint16(offset+4,true)
    const length=data.getUint32(offset+6,true)
    offset+=10
    records.push({z,x,y,size,bytes:archive.subarray(offset,offset+length)})
    offset+=length
  }
  const stream=new Blob([archive.subarray(offset)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const heights=new Uint8Array(await new Response(stream).arrayBuffer())
  let p=0
  // Preserve coarse-to-fine order even when decodes complete out of order.
  const images=await Promise.all(records.map(({bytes})=>decode(new Blob([bytes],{type:'image/webp'}))))
  for(const [i,{z,x,y,size}] of records.entries()){
    const grid=new Float32Array(size*size)
    for(let j=0;j<grid.length;j++)grid[j]=heights[p++]**2/7
    levels[z].set(y*2**z+x,{grid,size})
    tiles.add({z,x,y,key:keyOf(z,x,y),image:images[i]})
  }
}

// The route chart and flight can coexist. Decode the embedded atlas once
// and give each client its own mutable indices for the streaming layers.
let atlas
async function acquireAtlas(){
  if(!atlas){
    const tiles=new Set(),levels=Array.from({length:12},()=>new Map())
    atlas={tiles,levels,users:0,ready:readAtlas(tiles,levels)}
  }
  const base=atlas
  base.users++
  try{await base.ready}
  catch(error){
    if(atlas===base)atlas=null
    throw error
  }
  return {tiles:new Set(base.tiles),levels:base.levels.map(level=>new Map(level))}
}
function releaseAtlas(){
  if(--atlas.users)return
  for(const {image} of atlas.tiles)image.width=0
  atlas=null
}

const demLevels=[11,9,8,7,6,5,2]
function sampler(levels,order=demLevels){
  // Grid vertices already have Mercator coordinates. Avoid projecting
  // them out to geographical degrees and back for every DEM lookup.
  function sampleUV(u,v){
    if(u<0||u>=1)u=Math.min(1-Number.EPSILON,u-Math.floor(u))
    return height(levels,order,u,Math.max(0,Math.min(1-Number.EPSILON,v)))
  }
  function sample(lat,lon){
    const [u,v]=tileXY(lat,lon,0)
    return height(levels,order,u,v)
  }
  return {sampleUV,sample}
}
function height(levels,order,u,v){
  for(const z of order){
    const n=1<<z,map=levels[z]
    if(!map.size)continue
    const x=Math.floor(u*n),y=Math.floor(v*n)
    const tile=map.get(y*n+x)
    if(!tile)continue
    const {grid,size}=tile
    const s=(u*n-x)*size-.5,t=(v*n-y)*size-.5
    const a=Math.floor(s),b=Math.floor(t),f=s-a,g=t-b
    if(a>=0&&b>=0&&a+1<size&&b+1<size){
      const i=b*size+a
      return (grid[i]*(1-f)+grid[i+1]*f)*(1-g)+(grid[i+size]*(1-f)+grid[i+size+1]*f)*g
    }
    return edgeHeight(map,n,x,y,tile,a,b,f,g)
  }
  return 0
}

// Pixel centres straddle XYZ edges. Use neighbouring samples where
// available, including across the dateline, else extend the last pixel.
function edgeHeight(map,n,x,y,{grid,size},a,b,f,g){
  function at(i,j){
    if(i>=0&&j>=0&&i<size&&j<size)return grid[j*size+i]
    const east=x+Math.floor(i/size),south=y+Math.floor(j/size)
    const next=map.get(south*n+wrap(east,n))
    if(next)return next.grid[wrap(j,size)*size+wrap(i,size)]
    return grid[Math.max(0,Math.min(size-1,j))*size+Math.max(0,Math.min(size-1,i))]
  }
  return (at(a,b)*(1-f)+at(a+1,b)*f)*(1-g)+(at(a,b+1)*(1-f)+at(a+1,b+1)*f)*g
}

// A low pass needs the closest zooms. At cruising height the footprint is
// larger, especially near the Mercator poles. Bias the next ring along track.
export function planTiles(lat,lon,alt,bearing,survey=false){
  const course=bearing*rad
  const east=Math.sin(course),north=Math.cos(course)
  const altitude=Math.max(0,alt)/Math.max(.1,Math.cos(lat*rad))
  const zoom=altitude<2100?14:altitude<16500?12:10
  const result=[]
  function ring(kind,z,priority,radius){
    const [u,v]=tileXY(lat,lon,z),n=2**z
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      const x=Math.floor(u)+i,y=Math.floor(v)+j
      if(y<0||y>=n)continue
      const dx=x+.5-u,dy=y+.5-v
      const ahead=survey?0:dx*east-dy*north
      const distance=Math.hypot(dx,dy)
      if(distance>radius+Math.max(0,ahead)*.42)continue
      const key=keyOf(z,wrap(x,n),y)
      result.push({kind,z,x:wrap(x,n),y,key,id:kind+'/'+key,
        priority:priority+distance-.27*ahead-(i===0&&j===0?1:0)})
    }
  }
  if(survey){
    // A stationary viewer needs uniform coverage around the target.
    // In orbit the built-in atlas has finer angular resolution than a tile.
    if(alt>=2200000||Math.abs(lat)>=85)return []
    const z=Math.min(14,Math.max(4,Math.round(Math.log2(67000000/Math.max(altitude,1)))))
    ring('rgb',z,0,2.45)
    if(z>5)ring('rgb',z-2,.55,1.5)
    if(z>=8)ring('dem',z>=12?11:z>=10?8:6,.32,1.72)
    return result.sort((a,b)=>a.priority-b.priority)
  }
  ring('rgb',10,0,1.65)
  if(zoom>=12)ring('rgb',12,.18,1.6)
  if(zoom===14)ring('rgb',14,.26,1.45)
  ring('rgb',8,.45,1.35)
  ring('rgb',6,.9,1.18)
  ring('dem',8,.3,1.15)
  if(zoom>=12)ring('dem',11,.14,1.45)
  else ring('dem',6,.6,1.1)
  return result.sort((a,b)=>a.priority-b.priority)
}

// A Set contains the immutable base layers and the current moving window.
// Beyond that window, retain a small LRU for turns and camera repositioning.
export async function openTiles(online=false){
  online=online===true
  const {tiles,levels}=await acquireAtlas()
  const resident=new Map(),active=new Map(),miss=new Map()
  let cache
  const sources={rgb:{errors:0,retry:0},dem:{errors:0,retry:0}}
  let revision=1,demRevision=1,loaded=0,cached=0,failed=0,available=0,fromCache=0
  let wanted=new Set(),queue=[],disposed=false,previous
  function display(entry,show){
    if(entry.visible===show)return
    if(show&&entry.visible===false)entry.reused=true
    available+=show?1:-1
    if(entry.reused)fromCache+=show?1:-1
    entry.visible=show
    if(entry.kind==='rgb'){
      if(show)tiles.add(entry)
      else tiles.delete(entry)
    }else{
      const index=entry.y*2**entry.z+entry.x
      if(show)levels[entry.z].set(index,entry)
      else levels[entry.z].delete(index)
      demRevision++
    }
    revision++
  }
  function retain(entry){
    resident.delete(entry.id)
    resident.set(entry.id,entry)
    display(entry,true)
    if(resident.size>96){
      for(const [id,item] of resident){
        if(item.visible)continue
        if(item.image)item.image.width=0
        resident.delete(id)
        break
      }
    }
  }
  async function request(task,job){
    const {id,kind,z,x,y}=task,source=sources[kind]
    const {controller}=job
    const current=()=>!disposed&&!job.cancelled&&wanted.has(id)
    let blob=await (cache??=tileCache(!online)).read(id),value
    if(!current())return
    if(blob){
      try{
        value=await decode(blob,kind==='dem')
        if(current())cached++
      }catch{cache.write(id,null)}
    }
    if(!current()){
      if(value&&!value.grid)value.width=0
      return
    }
    const reused=!!value
    if(!value){
      if(!online||source.retry>Date.now()){
        miss.set(id,online?source.retry:Infinity)
        return
      }
      const timeout=setTimeout(()=>controller.abort(),10000)
      try{
        const response=await fetch(sourceURL(kind,z,x,y),{
          signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',mode:'cors'
        })
        if(!response.ok)throw Error('Tile HTTP '+response.status)
        blob=await response.blob()
        if(!current())return
        value=await decode(blob,kind==='dem')
        if(!current()){
          if(!value.grid)value.width=0
          return
        }
        source.errors=source.retry=0
        loaded++
        if(!disposed)cache.write(id,blob)
      }catch{
        if(!current())return
        failed++
        if(++source.errors>=3){
          source.retry=Date.now()+60000
          for(const key of miss.keys())if(key.startsWith(kind+'/'))miss.set(key,source.retry)
        }
        miss.set(id,Math.max(Date.now()+15000,source.retry))
        return
      }finally{clearTimeout(timeout)}
    }
    retain({...task,reused,...(kind==='dem'?value:{image:value})})
  }
  function cancel(job){
    job.cancelled=true
    job.controller.abort()
  }
  function pump(){
    while(!disposed&&queue.length&&active.size<3){
      const task=queue.shift(),job={controller:new AbortController()}
      active.set(task.id,job)
      request(task,job).finally(()=>{
        active.delete(task.id)
        // A turn can bring this tile back before abort() settles. Preserve
        // the three-worker limit and retry it without tripping backoff.
        if(!disposed&&job.cancelled&&wanted.has(task.id)&&!resident.has(task.id)&&!miss.has(task.id))
          queue.unshift(task)
        pump()
      })
    }
  }
  function update(lat,lon,alt=0,bearing=0,survey=false){
    if(disposed||![lat,lon,alt,bearing].every(Number.isFinite))return
    if(!online&&!resident.size&&cache?.empty())return
    const now=Date.now()
    if(previous&&previous.survey===survey&&now-previous.time<1000&&Math.abs(lat-previous.lat)<.001&&Math.abs(lon-previous.lon)<.001
      &&Math.abs(alt-previous.alt)<100&&Math.abs(bearing-previous.bearing)<6)return
    previous={lat,lon,alt,bearing,time:now,survey}
    const plan=planTiles(lat,lon,alt,bearing,survey)
    wanted=new Set(plan.map(t=>t.id))
    for(const [id,job] of active)if(!wanted.has(id))cancel(job)
    for(const [id,entry] of resident)if(!wanted.has(id))display(entry,false)
    for(const [id,retry] of miss)if(!wanted.has(id)||retry<=now)miss.delete(id)
    queue=[]
    for(const task of plan){
      const {id}=task
      if(resident.has(id))retain(resident.get(id))
      else if(!active.has(id)&&!miss.has(id))queue.push(task)
    }
    pump()
  }
  function dispose(){
    if(disposed)return
    disposed=true
    queue=[]
    cache?.close()
    for(const job of active.values())cancel(job)
    releaseAtlas()
    for(const {image} of resident.values())if(image)image.width=0
    for(const map of levels)map.clear()
    for(const collection of [active,resident,miss,tiles,wanted])collection.clear()
    available=fromCache=0
  }
  // Grids are immutable. Copy just the indices, so the renderer can publish
  // a new collision surface in the same frame as the corresponding mesh.
  function snapshot(){
    const maps=levels.map(level=>new Map(level))
    return {revision:demRevision,...sampler(maps,demLevels.filter(z=>maps[z].size))}
  }
  function status(){
    // loaded/cached/failed are session counters. The HUD needs the
    // current window, including reactivated tiles from the memory LRU.
    const now=Date.now(),unavailable=online?miss.size:0
    const backoff=sources.rgb.retry>now||sources.dem.retry>now
    let next=Infinity
    if(unavailable)for(const retry of miss.values())next=Math.min(next,retry)
    const retryIn=Number.isFinite(next)?Math.max(0,Math.ceil((next-now)/1000)):0
    return {pending:active.size+queue.length,loaded,cached,failed,online,revision,demRevision,
      imagery:tiles.size,resident:resident.size,backoff,available,fromCache,unavailable,retryIn}
  }
  return {tiles,update,dispose,status,snapshot,...sampler(levels)}
}
