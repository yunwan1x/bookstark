// Read the release-player diagnostics produced by performance.mjs.
// Queue probes are diagnostic only. Passive timing and instrumented
// runs must remain separate in the evidence.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const read=(dir,name)=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'))
const r=v=>v==null?null:+v.toFixed(2)
const p95=a=>r(a.slice().sort((a,b)=>a-b)[Math.floor(.95*a.length)])
function profile(dir){
  const {platform,results,timing}=read(dir,'summary')
  const rows=results.map(({mode,fps,frameMs,droppedSource,start})=>{
    const {data}=read(dir,mode)
    const displayed=data.log.filter((e,i,a)=>i===0||e[1]!==a[i-1][1])
    const skips=[],late=[]
    for(let i=1;i<displayed.length;i++){
      const [t,now]=displayed[i],[before,prev]=displayed[i-1]
      if(now-prev>1)skips.push([prev,now,r(t-before)])
      if(t-before>65)late.push([prev,now,r(t-before)])
    }
    const run=displayed.filter(a=>a[0]>=500)
    const active=run.length<2?null:r((run.length-1)*1000/(run.at(-1)[0]-run[0][0]))
    const sample={mode,start,fps,droppedSource,frameMs,skips,late,after500ms:active}
    if(data.queue){
      const waiting=new Map(),durations=[],depths=[]
      let pending=0,discard=0
      for(const [t,event,id] of data.queue){
        if(event==='submit'){waiting.set(id,t);depths.push(waiting.size)}
        if(event==='pending')pending++
        if(event==='ready'&&waiting.has(id)){durations.push(t-waiting.get(id));waiting.delete(id)}
        if(event==='retire'&&waiting.has(id)){waiting.delete(id);discard++}
        assert.notEqual(event,'failed')
      }
      const drift=data.sound.map(([,i,clock])=>Math.abs(i-clock))
      sample.probe={submitted:depths.length,depth:Math.max(0,...depths),pending,discard,
        observedReadyP95:p95(durations),sampledSoundP95:p95(drift)}
    }
    return sample
  })
  return {platform,timing,rows}
}
function panels(dir,expected){
  const actual=read(dir,'columns')
  assert.equal(actual.length,expected.length)
  const summary=[]
  for(let i=0;i<actual.length;i++){
    const {calls,...a}=actual[i],{calls:prev,...b}=expected[i]
    assert.deepEqual(a,b,'Changed image or reading at '+a.label)
    const column='column '+Math.round(a.w/3)
    const count=q=>Object.values(q).reduce((x,y)=>x+y,0)
    summary.push({label:a.label,at:a.i,columns:a.hashes.length,
      middle:[prev[column]||0,calls[column]||0],total:[count(prev),count(calls)]})
  }
  return summary
}
const [first,...others]=process.argv.slice(2)
if(first==='--panels'){
  assert.equal(others.length,2)
  console.log(JSON.stringify(panels(others[1],read(others[0],'columns')),null,2))
}else{
  const out=[first,...others].map(profile)
  for(const item of out.slice(1)){
    for(const key of ['canvas','viewport','unit','driver'])
      assert.deepEqual(item.platform[key],out[0].platform[key])
  }
  console.log(JSON.stringify(out,null,2))
}
