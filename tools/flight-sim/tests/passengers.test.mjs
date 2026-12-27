import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {inflateRawSync} from 'node:zlib'
import {createFlight} from '../src/sim/flight.js'
import {gateOpen,bridgeOpen,bridgeY} from '../src/sim/boarding.js'
import {walkState,walkStep,placeAt,businessRows,doorZ} from '../src/sim/walk.js'
import {passengerPose,boardingCount,passengerCount,trackingView} from '../src/sim/passengers.js'

test('all nine people have distinct textured meshes, indexed faces and complete material channels',async()=>{
  const data=await readFile('assets/people.bin')
  const start=data.readUInt32LE(0)+4,entries=JSON.parse(data.subarray(4,start))
  const bytes=([offset,n])=>data.subarray(start+offset,start+offset+n)
  assert.equal(new Set(entries.map(e=>e.name)).size,passengerCount+2)
  for(const {vertices,indices,maps,body} of entries){
    const unpacked=inflateRawSync(bytes(body))
    assert.equal(unpacked.length,13*vertices+indices*2)
    assert.ok(indices/3>18000&&indices/3<20000)
    assert.equal(maps.length,3)
    for(const map of maps)assert.equal(bytes(map).toString('ascii',8,12),'WEBP')
    let last=0
    for(let i=0;i<indices;i++){
      last=(last+unpacked.readUInt16LE(vertices*13+i*2))&65535
      assert.ok(last<vertices)
    }
  }
})

test('a timed queue follows the floor, stops at the scanner and clears L1 without overtaking',()=>{
  let previous,aboard=0,paused=false,scanCount=new Set()
  for(let tick=0;tick<70*30;tick++){
    const now=tick/30
    const group=Array.from({length:passengerCount},(_,i)=>passengerPose(i,now))
    const n=boardingCount(now)
    assert.ok(n>=aboard&&n<=aboard+1)
    aboard=n
    group.forEach(({x,y,z,through,blend,scan},i)=>{
      if(scan>.99){
        assert.ok(Math.hypot(x+10.32,z+62.31)<.64)
        scanCount.add(i)
      }
      if(z< -54)assert.ok(gateOpen(x,z))
      else if(x< -3.06)assert.ok(bridgeOpen(x,z))
      else if(x< -2.7)assert.ok(Math.abs(z-doorZ)<.1)
      if(Math.abs(z+62.44)<.05&&blend<.1)paused=true
      assert.equal(y,bridgeY(z))
      assert.equal(through,i<n)
      if(previous)assert.ok(Math.hypot(x-previous[i].x,z-previous[i].z)<.066)
      for(let j=0;j<i;j++)assert.ok(Math.hypot(x-group[j].x,z-group[j].z)>.9)
    })
    previous=group
  }
  assert.ok(paused)
  assert.equal(scanCount.size,4)
  assert.equal(aboard,passengerCount)
  assert.equal(new Set(previous.map(p=>p.z)).size,passengerCount)
  for(const p of previous){
    assert.ok(businessRows.includes(p.row))
    assert.equal(p.sit,1)
    assert.equal(Math.abs(p.angle),Math.PI)
  }
})

test('camera shortcuts preserve boarding progress independently of the flight clock',()=>{
  const a=createFlight('circuitJP',{model:'a380'}),w=walkState(a,'gate')
  for(let i=0;i<900;i++)walkStep(w,a,{},1/30)
  const partial=boardingCount(w.boardTime)
  assert.ok(partial>0&&partial<passengerCount)
  for(const name of ['entrance','bridge','gate','cabin','bridge']){
    placeAt(a,w,name)
    assert.equal(boardingCount(w.boardTime),partial)
  }
  assert.equal(a.time,0)
  assert.equal(boardingCount(0),0)
})

test('the tracking camera watches every passenger from inside the ramp',()=>{
  const seen=new Set()
  for(let n=0;n<60*30;n++)for(const d of [1.63,4.35,10]){
    const w=trackingView(n/30,d)
    if(!w)continue
    const p=passengerPose(w.subject,n/30)
    assert.ok(w.first&&bridgeOpen(w.x,w.z)&&w.z>p.z)
    assert.equal(w.height,bridgeY(w.z))
    seen.add(w.subject)
  }
  assert.equal(seen.size,passengerCount)
  assert.equal(trackingView(66),null)
})
