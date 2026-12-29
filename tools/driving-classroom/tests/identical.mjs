// Compare full route outputs from an archived source and the current model.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {bay} from '../src/courses/bay.js'
import {reviews} from '../scripts/dirs.mjs'
const root=reviews+'/'+(process.env.BASELINE||'14/sources')
const before=(await import(pathToFileURL(root+'/src/courses/bay.js'))).bay
const digest=c=>createHash('sha256').update(JSON.stringify([c.frames,c.min,c.contact,c.eventIndex,c.guides])).digest('hex')
const records=[]
function time(run,cfg){
  const at=performance.now(),route=run(cfg)
  return [performance.now()-at,route]
}
for(const [startX,startZ,shift] of [[0,0,0],[0,0,-.3],[0,0,.3],[.15,-.27,-.38],[-.18,.1,.55],[0,0,-.6],[0,0,.03]]){
  const config={startX,startZ,shift}
  const [oldMs,a]=time(before,config),[newMs,b]=time(bay,config)
  const row={config,n:b.frames.length,oldMs,newMs,original:digest(a),current:digest(b)}
  console.log(row.n,config,Math.round(oldMs),Math.round(newMs),row.original===row.current)
  records.push(row)
  if(row.original!==row.current){
    const i=b.frames.findIndex((v,i)=>JSON.stringify(v)!==JSON.stringify(a.frames[i]))
    console.error('first change',i)
    if(i>=0)assert.deepEqual(b.frames[i],a.frames[i])
    assert.equal(row.current,row.original)
  }
}
const dir=reviews+'/'+(process.env.ROUND||'14/results')
mkdirSync(dir,{recursive:true})
writeFileSync(dir+'/routes.json',JSON.stringify(records,null,2))
