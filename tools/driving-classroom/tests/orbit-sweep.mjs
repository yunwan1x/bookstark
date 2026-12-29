// Step horizontally past an occluder. Pointer coordinates and projections
// are derived independently of the shipped page (no debug API).
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {bay} from '../src/courses/bay.js'
import {garageEnvelope} from '../src/scene/orbit.js'
import {viewOf} from '../src/scene/cameras.js'
import {background} from '../src/scene/stage.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const course=bay(),room=garageEnvelope(course,background())
function sample(i,dx,dy){
  const f=course.frames[i],azimuth=2.42-dx*.009,elevation=Math.max(-.033,.235+dy*.007)
  const shot=viewOf(f,'orbit',{azimuth,elevation,distance:6},room)
  const delta=shot.pos.clone().sub(shot.at)
  return {i,dx,dy,azimuth,height:shot.pos.y,pitch:Math.asin(delta.y/delta.length())*180/Math.PI,
    distance:delta.length(),lifted:shot.lifted,cut:shot.cut,source:shot.pos.toArray(),target:shot.at.toArray()}
}
await inspect(process.env.ROUND||'26/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(20000)
  const {ready,tab,view,seek,frame,wait,click}=operate(p)
  await ready();await tab('views');await view('orbit');await seek(521)
  const r=await p.locator('#world').boundingBox()
  const x=r.x+r.width*.5,y=r.y+r.height*.51
  async function drag(dx,dy=0){
    await p.mouse.move(x,y);await p.mouse.down()
    await p.mouse.move(x+dx,y+dy)
    await p.mouse.up()
    await wait(3)
  }
  let q=0
  const rows=[]
  async function follow(i,a,b,tag){
    await drag(a-q,b);q=a
    const row=sample(i,a,-44)
    row.mode=await p.innerText('#mode');row.angle=await p.innerText('#angle')
    assert.equal(row.mode,'实时三维');assert.equal(await frame(),i)
    rows.push(row)
    console.log(i,a,row.pitch.toFixed(2),row.height.toFixed(2),row.angle)
    await shot(tag)
  }
  for(const a of [413,408,403,398,393,390,375,361,331,300])await follow(521,a,q?0:-44,'delta-'+a)
  await follow(521,413,0,'back')
  await click('#prev');await shot('rewind')
  await click('#next');await shot('again')
  await seek(859);await follow(859,236,0,'other')
  const profile=[]
  for(let a=282;a<=463;a++)profile.push(sample(521,a,-44))
  const diffs=profile.slice(1).map((a,i)=>Math.abs(a.pitch-profile[i].pitch))
  const worst=Math.max(...diffs)
  console.log('Peak degrees / horizontal px',worst,'at',282+diffs.indexOf(worst))
  writeFileSync(dir+'/angles.json',JSON.stringify({rows,profile,worst},null,2))
  if(process.env.CHECK==='1')assert.ok(worst<.9)
},{width:1440,height:900})
