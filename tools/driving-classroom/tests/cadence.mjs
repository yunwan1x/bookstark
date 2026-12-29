import {bay} from '../src/courses/bay.js'
import {nextUnambiguous,steeringBudget} from '../src/model/cadence.js'
import {returnMarks} from '../src/ui/turn.js'
import fs from 'node:fs'
import {reviews} from '../scripts/dirs.mjs'
import assert from 'node:assert/strict'
// Sample long GPU stalls including each of the R09 reviewer gaps, in
// addition to frame-by-frame stepping at each supported normal speed.
const c=bay(),marks=returnMarks(c),observations=[]
assert.deepEqual(marks,{pass:744,center:795})
let worst=0,count=0
for(const d of [1,2,3,5,8,11,13,22,30,32,34,35,36,40,59,90,129,212,645,1140]){
  let max=0
  for(let i=0;i<c.last;i++){
    const k=Math.min(i+d,c.last)
    const j=nextUnambiguous(c.frames,i,k)
    assert.ok(j>i&&j<=k)
    const turn=Math.abs(c.frames[j].wheel-c.frames[i].wheel)
    max=Math.max(max,turn)
    if(d<=3)assert.equal(j,k)
    if(d>3&&i<marks.pass&&k>marks.pass)assert.ok(j<=marks.pass)
    if(i<marks.center&&k>marks.center+2)assert.ok(j<=marks.center)
    count++
  }
  observations.push({d,max})
  worst=Math.max(max,worst)
}
assert.ok(worst<=steeringBudget+.001)
const stalls=[...[778,788].map(i=>[i,810]),[788,812],[785,826],[776,800]].map(([a,b])=>{
  const j=nextUnambiguous(c.frames,a,b)
  assert.ok(j<=marks.center);return {from:a,to:b,display:j}
})
const output={stalls,marks,count,worst,observations}
fs.writeFileSync(reviews+'/'+(process.env.ROUND||'11')+'/cadence.json',JSON.stringify(output,null,2))
console.log(marks,count,worst)
