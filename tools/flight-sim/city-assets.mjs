// Optional refresh of the city contact sheet from the same EOX layer as
// the atlas. Sources are cached locally. The build itself stays offline.
import {places} from './src/sim/places.js'
import {tileXY,sourceURL} from './src/render/geo-source.js'
import {mkdir,stat,readFile,writeFile} from 'node:fs/promises'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const cache=resolve(process.env.ORBIT_CACHE||'../../artifacts/flight-sim/orbit-cache','city')
await mkdir(cache,{recursive:true})
const run=promisify(execFile)
const vips=(...args)=>run('vips',args.map(String),{cwd:cache})
for(const z of [11,13]){
  const jobs=[],rows=[]
  for(const [i,{name,lat,lon}] of places.entries()){
    const [u,v]=tileXY(lat,lon,z)
    const list=[]
    for(let y=Math.floor(v)-1;y<=Math.floor(v)+1;y++)for(let x=Math.floor(u)-1;x<=Math.floor(u)+1;x++){
      const path=cache+'/'+[z,x,y].join('-')+'.jpg'
      list.push(path)
      jobs.push(async()=>{
        if((await readFile(path).catch(()=>Buffer.alloc(0))).at(0)===255)return
        const {stdout}=await run('curl',['-fsSL','--max-time','25','--retry','2',sourceURL('rgb',z,x,y)],{encoding:'buffer'})
        if(stdout.readUInt16BE(0)!==0xffd8)throw Error('Bad tile for '+name)
        await writeFile(path,stdout)
      })
    }
    rows.push(async()=>{
      await vips('arrayjoin',list.join(' '),i+'.v','--across',3)
      await vips('crop',i+'.v',i+'.tif',Math.round((u%1)*256),Math.round((v%1)*256),512,512)
    })
  }
  await Promise.all([1,2,3].map(async()=>{while(jobs.length)await jobs.shift()()}))
  for(const row of rows)await row()
  await vips('arrayjoin',places.map((_,i)=>i+'.tif').join(' '),'tiles.v','--across',3)
  const out=resolve('assets/orbit-'+(z===11?'city':'centre')+'.webp')
  await vips('webpsave','tiles.v',out,'--Q',z===11?70:65,'--strip','--effort',6)
  console.log('City atlas', (await stat(out)).size)
}

// Extend coverage across the Pearl River estuary. A single sheet avoids
// colour jumps where the older offline flight corridor drops two levels.
const coast=[]
for(let y=221;y<225;y++)for(let x=416;x<420;x++){
  const path=cache+'/9-'+x+'-'+y+'.jpg'
  coast.push(path)
  if((await readFile(path).catch(()=>Buffer.alloc(0))).at(0)===255)continue
  const {stdout}=await run('curl',['-fsSL','--max-time','25','--retry','2',sourceURL('rgb',9,x,y)],{encoding:'buffer'})
  if(stdout.readUInt16BE(0)!==0xffd8)throw Error('Bad coastal tile')
  await writeFile(path,stdout)
}
await vips('arrayjoin',coast.join(' '),'delta.v','--across',4)
const estuary=resolve('assets/orbit-delta.webp')
await vips('webpsave','delta.v',estuary,'--Q',42,'--strip','--effort',6)
console.log('Pearl River Delta', (await stat(estuary)).size)
