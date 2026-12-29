// Independent slab clipping against the padded cuboids. Check the
// complete target-to-camera segment, not just the camera's final point.
import {bay} from '../src/courses/bay.js'
import {garageEnvelope} from '../src/scene/orbit.js'
import {viewOf} from '../src/scene/cameras.js'
import {background} from '../src/scene/stage.js'
import {reviews} from '../scripts/dirs.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const course=bay(),room=garageEnvelope(course,background())
let runs=0,intersect=0,walls=0,first
const pad=.067
function check({pos,at},f,azimuth,distance){
  runs++
  if(pos.x<room.west-.0001||pos.x>room.east+.0001||pos.z<room.front-.0001||pos.z>room.rear+.0001||pos.y<.09)walls++
  const dx=pos.x-at.x,dz=pos.z-at.z,dy=pos.y-at.y
  for(const o of room.solids){
    const x=at.x-o.x,z=at.z-o.z
    if(Math.abs(x)>Math.abs(dx)+3.1||Math.abs(z)>Math.abs(dz)+3.1)continue
    let start=0,end=1
    const axes=[
      [x*o.cs+z*o.sn,dx*o.cs+dz*o.sn,-o.w-pad,o.w+pad],
      [z*o.cs-x*o.sn,dz*o.cs-dx*o.sn,-o.l-pad,o.l+pad],
      [at.y,dy,-.01,o.h+pad]]
    for(const [p,v,lo,hi] of axes){
      if(Math.abs(v)<1e-8){if(p<lo||p>hi)end=-1;continue}
      const a=(lo-p)/v,b=(hi-p)/v
      start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b))
      if(start>end)break
    }
    if(start<=end){
      intersect++
      first??={i:f.i,azimuth,distance,o,start,end,at,pos}
    }
  }
}
const metrics=[]
for(const distance of [2.4,3.3,5,6,7.01,10,15]){
  const last=[],elevation=-.033
  const indices=[0,87,264,323,384,434,494,521,596,661,738,780,823,901,950,1140]
  const delays=[]
  let maxPitch=0,maxDist=0,at,delta,where
  for(let j=0;j<=720;j++){
    const azimuth=j*Math.PI/360,start=performance.now()
    for(const i of indices){
      const f=course.frames[i],s=viewOf(f,'orbit',{azimuth,elevation,distance},room)
      if(i===0)delays.push(performance.now()-start)
      check(s,f,azimuth,distance)
      const len=s.at.distanceTo(s.pos)
      const tilt=Math.asin((s.pos.y-s.at.y)/len)*180/Math.PI
      const val=last[i]
      if(val){
        if(Math.abs(tilt-val.tilt)>maxPitch){maxPitch=Math.abs(tilt-val.tilt);at={i,azimuth,tilt,previous:val.tilt}}
        if(Math.abs(len-val.len)>maxDist){maxDist=Math.abs(len-val.len);where={i,azimuth,len,previous:val.len}}
      }
      last[i]={len,tilt}
    }
  }
  delays.sort((a,b)=>a-b)
  const p95=delays[Math.floor(delays.length*.95)]
  metrics.push({distance,maxPitch,at,maxDist,where,p95})
  console.log(distance,maxPitch.toFixed(3),maxDist.toFixed(3),at.i,p95.toFixed(2),'ms',intersect,walls)
}
const report={runs,pad,intersect,walls,first,metrics}
writeFileSync(reviews+'/'+process.env.REPORT+'/arm.json',JSON.stringify(report,null,2))
assert.equal(intersect,0)
assert.equal(walls,0)
assert.ok(metrics.every(m=>m.maxPitch<.9&&m.maxDist<.044))
