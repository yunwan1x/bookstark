// Keep one isolated Edge process while giving each real UI exercise a
// fresh, offline browser context. This avoids cold GPU resets between tests.
import {onWindows} from './session.mjs'
import {reviews} from '../scripts/dirs.mjs'
import {writeFileSync} from 'node:fs'
const page=process.env.PAGE_PATH
const round=process.env.ROUND
const stages=process.argv.slice(2)
if(!round||!stages.length||stages.some(n=>!/^[a-z0-9-]+$/.test(n)))throw Error('Supply a round and test names')
if(stages.some(id=>['performance','pulse'].includes(id)))process.env.PERF_RSS=process.env.NO_RSS?'':'true'
await onWindows(page,reviews+'/'+round,async()=>{
  const rows=[]
  for(const script of stages){
    process.env.ROUND=round+'/'+script
    console.log('Testing',script)
    try {
      await import('./'+script+'.mjs')
      rows.push({script,ok:true})
    }catch(e){
      console.error(script,e.stack?.slice(0,1100))
      rows.push({script,ok:false,error:e.message.slice(0,180)})
    }
    writeFileSync(reviews+'/'+round+'/suite.json',JSON.stringify(rows,null,2))
  }
  if(rows.some(r=>!r.ok))throw Error('Failed: '+rows.filter(r=>!r.ok).map(r=>r.script).join(', '))
})
