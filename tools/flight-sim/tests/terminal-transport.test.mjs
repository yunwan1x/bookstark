import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pickup,transport,transportBlocks} from '../src/render/terminal-transport.js'

// Match the kit signature. A finite number in the finish slot used to
// slip through the geometry checks and fail only when B1 was rendered.
const finishAt={box:7,round:7,post:6,tube:4}
const finishes=new Set(['matte','alloy','walnut','polymer','rubber','leather','wool','stone','glass','lit',
  'oak','terrazzo','linen','brushed','lacquer','tyre','glazing'])
function validate(type,args){
  if(!(type in finishAt))return
  const index=finishAt[type]
  const material=args[index]??'matte'
  assert.ok(finishes.has(material),type+' finish '+material+' in '+args)
  assert.ok(Number.isInteger(args[index-1])&&args[index-1]>=0&&args[index-1]<=0xffffff,type+' tint '+args)
  if(type==='box'||type==='round')assert.ok(Number.isFinite(args[index+1]??0))
}
function scene(make,hk=true){
  const entries=[]
  const cars=[]
  const kit={hk,night:!hk,car:spec=>cars.push(spec)}
  entries.cars=cars
  for(const type of ['box','round','tube','post','seat','screen','photo','sign']){
    kit[type]=(...args)=>{validate(type,args);entries.push([type,...args])}
  }
  make(kit)
  return entries
}
const station=scene(transport),kerb=scene(pickup)
function bounds([op,u,y,d,w,h,l,face,finish,yaw=0]){
  if(op==='tube'){
    const a=u,b=y,r=d/2
    return a.map((v,i)=>[Math.min(v,b[i])-r,Math.max(v,b[i])+r])
  }
  if(op==='seat'){w=.67;h=1.1;y=.55;l=.7}
  if(op==='post')l=w
  if(op==='screen'||op==='sign'||op==='photo'){
    l=.008
    yaw=['E','W'].includes(op==='sign'?finish:face)?Math.PI/2:0
  }
  const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
  const a=(w*c+l*s)/2,b=(l*c+w*s)/2
  return [[u-a,u+a],[y-h/2,y+h/2],[d-b,d+b]]
}
function clear(u,d,w,l){
  for(const [x,z,a,b] of transportBlocks)
    assert.ok(Math.abs(x-u)>=w+a+.29||Math.abs(z-d)>=l+b+.29,'blocked by '+[x,z,a,b])
}
test('B1 passage, elevator, escalator landings, crosswalk and all three visit points stay open',()=>{
  clear(0,48,1.2,48)
  clear(0,86,53.5,2)
  clear(-39.5,72,5.5,10)
  for(const x of [-36,-40,-42])clear(x,81,1.05,5)
  for(const z of [38,60,78])clear(0,z,1.2,1.1)
  for(const [u,d,w,l] of transportBlocks)assert.ok(Math.abs(u)+w<=54&&d-l>=0&&d+l<=96&&w>0&&l>0)
})
test('pickup leaves the full walking apron clear up to d=102.72',()=>{
  for(const item of kerb){
    const [,[bottom,top],[start]]=bounds(item)
    assert.ok(top<.035||bottom>=2.5||start>102.72,item+' approaches sidewalk too closely')
  }
  assert.equal(kerb.cars.filter(c=>c.cab).length,6)
  assert.ok(kerb.cars.every(c=>c.d-1.032>102.72&&c.d+1.032<=111))
  assert.equal(kerb.cars.filter(c=>c.moving).length,5)
  for(const side of [-1,1]){
    const stop=kerb.find(([type,u,,,,,,title])=>type==='sign'&&u===side*32&&title===(side>0?'Taxi':'Airport bus'))
    assert.ok(stop)
  }
})
test('the three stops are served by visible ticket screens, two trains and parking kiosks',()=>{
  const screens=station.filter(([op,,,,,,type])=>op==='screen'&&type==='rail')
  assert.equal(screens.length,10)
  assert.equal(screens.filter(([,u,,d,,,,face])=>Math.abs(u)<5&&d<78&&face==='N').length,6)
  const trainEnds=station.filter(([op,,,,,,title])=>op==='sign'&&title==='Airport Express')
  assert.equal(trainEnds.length,2)
  for(const [,u,,d] of trainEnds)assert.ok(Math.abs(u)/(60-d)<.75)
  assert.equal(station.filter(([op,,,,,,,sub])=>op==='sign'&&sub==='Parking payment').length,2)
})
test('all assemblies fit in their floor and supplied kit calls have valid parameters',t=>{
  for(const hk of [true,false])for(const floor of [transport,pickup]){
    const out=scene(floor,hk),below=floor===transport
    if(hk)t.diagnostic((below?'B1 ':'L1 ')+out.length+' kit calls')
    for(const item of out){
      assert.ok(item.flat().every(v=>typeof v==='string'||Number.isFinite(v)),item.join(','))
      const [[left,right],[bottom,top],[start,end]]=bounds(item)
      assert.ok(left>=-54&&right<=54&&start>=(below?0:96)&&end<=(below?96:111),item.join(','))
      assert.ok(bottom>=-.0001&&top<=(below?4.351:5.201),item.join(','))
      assert.ok(left<right&&bottom<top&&start<end)
    }
  }
})
test('blocking rectangles cover low, fixed B1 hardware',()=>{
  const outside=[]
  for(const item of station){
    if(['sign','screen','tube'].includes(item[0]))continue
    const [xx,[bottom,top],zz]=bounds(item)
    if(bottom>1.82||top<.064)continue
    for(const x of xx)for(const z of zz){
      if(!transportBlocks.some(([u,d,w,l])=>Math.abs(x-u)<=w+.001&&Math.abs(z-d)<=l+.001))
        outside.push(item.join(','))
    }
  }
  assert.deepEqual([...new Set(outside)].slice(0,10),[])
})

test('B1 arrows use explicit finish and yaw, and real car dimensions stay within collision boxes',()=>{
  const arrows=station.filter(([type,,,,w,h,l])=>type==='box'&&w===1.187&&h===.018&&l===.171)
  assert.equal(arrows.length,16)
  for(const item of arrows){
    assert.equal(item[8],'matte')
    assert.equal(Math.abs(item[9]),.65)
  }
  assert.ok(station.cars.length>40)
  for(const car of station.cars){
    assert.equal(car.level,0)
    assert.ok(!car.moving&&!car.cab)
    assert.equal(Math.abs(car.yaw),Math.PI/2)
    assert.ok(transportBlocks.some(([u,d,a,b])=>u===car.u&&d===car.d&&a>=1.032&&b>=2.32))
  }
})

test('coaches have 36 headrests and four continuous panes, express cab has its original glazing backer',()=>{
  assert.equal(kerb.filter(a=>a[4]===.487&&a[8]==='linen').length,36)
  assert.equal(kerb.filter(a=>a[4]===.031&&a[8]==='glass').length,4)
  assert.ok(!kerb.some(a=>a[4]===.113&&a[6]===11.311))
  assert.equal(station.filter(a=>a[6]===2.466&&a[8]==='glazing').length,2)
})
test('platform end wall photographs face the concourse and directional signs have a reverse',()=>{
  const pictures=station.filter(a=>a[0]==='photo')
  assert.equal(pictures.length,2)
  for(const [,u,,,,,index,face] of pictures){
    assert.equal(index,8)
    assert.equal(face,u>0?'W':'E')
  }
  for(const id of ['City Centre','Central Station']){
    const signs=station.filter(a=>a[0]==='sign'&&a[7]===id)
    assert.equal(signs.length,6)
    assert.deepEqual(new Set(signs.map(a=>a[8])),new Set(['S','N']))
  }
})
