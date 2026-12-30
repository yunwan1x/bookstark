// Compare two independent runs of the deterministic arrival scene.
// Never compare timings unless both runs contain the same warmed samples.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

const [before,after]=process.argv.slice(2)
assert.ok(before&&after,'Pass the two review directories containing conditions.json')
const load=async dir=>JSON.parse(await readFile(join(dir,'conditions.json'),'utf8'))
const [source,result]=await Promise.all([load(before),load(after)])
const summary={}
const frame=({ui,timing,...state})=>state
function profile(record){
  const frames=record.timing
  assert.ok(frames.length>=5,'Use ROLL_TIMING=5 or higher for the two runs')
  const sorted=field=>frames.map(f=>f[field]).sort((a,b)=>a-b)
  const range=field=>[sorted(field)[0],sorted(field).at(-1)]
  const ms=sorted('ms')
  for(const f of frames){
    assert.equal(f.t,record.t)
    assert.equal(f.error,0)
    assert.equal(f.lost,false)
    assert.deepEqual(f.buffer,frames[0].buffer)
    assert.equal(Object.values(f.log).reduce((n,x)=>n+x,0),f.calls)
  }
  return {buffer:frames[0].buffer,frames:frames.length,readbackMs:ms,
    medianMs:(ms[Math.floor((ms.length-1)/2)]+ms[Math.floor(ms.length/2)])/2,
    calls:range('calls'),heapMiB:range('heapMiB'),textures:range('textures'),geometry:range('geometries'),programs:range('programs')}
}
for(const prefix of ['roll-ui','roll-ui-380-phone']){
  const points=['short','contact','armed','side','spray','decel','exit','link','parallel']
  for(const step of points){
    const name=prefix+'-'+step
    assert.ok(source[name]&&result[name],name+' missing')
    assert.deepEqual(frame(result[name]),frame(source[name]),name+' changed simulation state')
    for(const shot of [source[name],result[name]]){
      assert.equal(shot.ui.hidden,false)
      assert.equal(shot.ui.camera,shot.view)
    }
  }
  const key=prefix+'-armed',a=profile(source[key]),b=profile(result[key])
  assert.deepEqual(a.buffer,b.buffer)
  assert.equal(a.frames,b.frames)
  summary[result[key].model]={matched:points.length,touch:result[key].touch,old:a,current:b}
}
console.log(JSON.stringify(summary,null,2))
