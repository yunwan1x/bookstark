// Optional offline atlas import. Run with node globe-assets.mjs (curl + libvips).
// The normal build reads the checked-in archive without network access.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {deflateRawSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {regions} from './src/sim/regions.js'
import {tileXY,rad,sourceURL} from './src/render/geo-source.js'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const cache=process.env.GLOBE_CACHE||'../../artifacts/flight-sim/globe-cache'
await mkdir(cache,{recursive:true})
const run=promisify(execFile)
const tiles=new Map()
function add(z,x,y){
  tiles.set([z,x,y].join('-'),{z,x,y})
}
for(let x=0;x<4;x++)for(let y=0;y<4;y++)add(2,x,y)

// East Asia overview and extra coverage around both ends of the route.
for(let x=24;x<=28;x++)for(let y=12;y<=14;y++)add(5,x,y)

// Normalised interpolation of the two position vectors follows the great
// circle. Intersect a padded disc with tile bounds at intervals of ~6 km.
function vector({lat,lon}){
  return [Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)]
}
const start=vector(regions.hk),end=vector(regions.tokyo)
for(let i=0;i<=512;i++){
  const [a,b,c]=start.map((p,k)=>p+(end[k]-p)*i/512)
  const lat=Math.atan2(c,Math.hypot(a,b))/rad
  const [u,v]=tileXY(lat,Math.atan2(b,a)/rad,7)
  const radius=190*128/(40075*Math.cos((lat+2)*rad))
  for(let x=Math.floor(u-radius);x<=u+radius;x++)for(let y=Math.floor(v-radius);y<=v+radius;y++){
    if(Math.hypot(Math.max(0,Math.abs(x+.5-u)-.5),Math.max(0,Math.abs(y+.5-v)-.5))<=radius)add(7,x,y)
  }
}
for(const {lat,lon} of Object.values(regions)){
  const [u,v]=tileXY(lat,lon,9)
  for(let x=Math.round(u)-1;x<=Math.round(u);x++)for(let y=Math.round(v)-1;y<=Math.round(v);y++)add(9,x,y)
}
console.log(tiles.size+' offline tiles')
async function source(kind,{z,x,y}){
  const path=cache+'/'+[kind,z,x,y].join('-')
  const valid=buf=>buf?.length>8&&(kind==='dem'?buf.readUInt32BE()===0x89504e47:buf.readUInt16BE()===0xffd8)
  if(!valid(await readFile(path).catch(()=>null))){
    const url=sourceURL(kind,z,x,y)
    const {stdout}=await run('curl',['-fsSL','--retry','3','--max-time','25',url],{encoding:'buffer'})
    if(!valid(stdout))throw Error('Bad tile '+url)
    await writeFile(path,stdout)
  }
  return path
}
const data=[],heights=[]
async function encode(tile,i){
  const {z,x,y}=tile
  const image=await source('rgb',tile)
  await run('vips',['webpsave',image,image+'.webp','--Q',z===5?'37':'52','--strip','--effort','5'])
  const webp=await readFile(image+'.webp')
  const dem=await source('dem',tile)
  await run('vips',['rawsave',dem,dem+'.raw'])
  const pixels=await readFile(dem+'.raw')
  if(pixels.length!==256*256*3)throw Error('Expected RGB Terrarium tile '+dem)
  // Average land elevations within each texel. Square root encoding gives
  // the coastal plains much finer steps than a linear 8-bit height scale.
  const size=z>=7?128:64,step=256/size
  const grid=Buffer.alloc(size*size)
  for(let j=0;j<size;j++)for(let k=0;k<size;k++){
    let sum=0
    for(let row=j*step;row<(j+1)*step;row++)for(let col=k*step;col<(k+1)*step;col++){
      const p=(row*256+col)*3
      sum+=Math.max(0,pixels[p]*256+pixels[p+1]+pixels[p+2]/256-32768)
    }
    grid[j*size+k]=Math.min(255,Math.round(Math.sqrt(7*sum/(step*step))))
  }
  const header=Buffer.from([z,size,0,0,0,0,0,0,0,0])
  header.writeUInt16LE(x,2)
  header.writeUInt16LE(y,4)
  header.writeUInt32LE(webp.length,6)
  data[i]=Buffer.concat([header,webp])
  heights[i]=grid
}
let next=0
const list=[...tiles.values()]
await Promise.all(Array.from({length:3},async()=>{
  while(next<list.length)await encode(list[next],next++)
}))
const dem=deflateRawSync(Buffer.concat(heights),{level:9})
const bytes=Buffer.concat([Buffer.from([tiles.size]),...data,dem])
console.log(bytes.length+' bytes incl. '+dem.length+' DEM bytes')
await writeFile('assets/globe.bin',bytes)
