// Optional offline GIS data import. Preserve the downloaded tiles byte for byte.
// The normal build uses the checked-in archives and makes no network requests.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { regions,chartRegion } from './src/sim/regions.js'
const run = promisify(execFile)
const cache = '../../artifacts/flight-747-visuals/tiles'
await mkdir(cache, {recursive:true})
async function tile({kind,z,x,y}) {
  const file = cache + '/' + [kind,z,x,y].join('-')
  const url = kind === 'dem'
    ? `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`
    : `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`
  const magic = kind === 'dem' ? 0x89504e47 : 0xffd8
  function valid(buf) {
    return buf?.length > 8 && (kind === 'dem' ? buf.readUInt32BE() : buf.readUInt16BE()) === magic
  }
  let buf = await readFile(file).catch(()=>null)
  if (!valid(buf)) {
    const {stdout} = await run('curl',['-fsSL','--retry','3','--max-time','25',url],{encoding:'buffer'})
    if (!valid(stdout)) throw new Error('Unexpected tile format '+url)
    buf = stdout
    await writeFile(file, buf)
  }
  const header = Buffer.alloc(4)
  header.writeUInt32LE(buf.length)
  return Buffer.concat([header,buf])
}
const chart=process.argv.includes('--charts')
for (const field of Object.values(regions)) {
  const region=chart?chartRegion(field):field
  const queue = []
  for (const scale of chart?[1]:[region.demScale,1]) {
    for(let j=0;j<region.rows/scale;j++) for(let i=0;i<region.cols/scale;i++) {
      queue.push({kind:scale===1?'rgb':'dem', z:region.zoom-Math.log2(scale),
        x:region.col/scale+i,y:region.row/scale+j})
    }
  }
  const data=[]
  let index=0
  await Promise.all(Array.from({length:4},async()=>{
    while(index<queue.length) {
      const current = index++
      data[current] = await tile(queue[current])
    }
  }))
  await writeFile('assets/'+(chart?'chart-':'')+region.id+'.bin',Buffer.concat(data))
  console.log(region.id, data.length+' tiles')
}
