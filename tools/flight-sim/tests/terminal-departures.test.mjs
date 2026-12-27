import test from 'node:test'
import assert from 'node:assert/strict'
import {departures,departuresBlocks as blocks,counters} from '../src/render/terminal-departures.js'

function build(hk){
  const data={},animations=[],cars=[]
  const kit={hk,night:!hk,car:c=>cars.push(c),animate(fn){animations.push(fn(kit))}}
  for(const key of ['box','round','tube','post','sign','screen','seat','bag','plant','photo']){
    data[key]=[]
    kit[key]=(...args)=>data[key].push(args)
  }
  departures(kit)
  return {...data,animations,cars}
}
const scene=build(true)
const clear=(x,d,pad=.29)=>!blocks.some(([a,b,w,h])=>Math.abs(x-a)<w+pad&&Math.abs(d-b)<h+pad)
test('all L2 fixtures use finite dimensions, valid finishes and immutable layout across regions',()=>{
  const copy=blocks.map(q=>[...q])
  for(const models of [scene,build(false)]){
    for(const [kind,items] of Object.entries(models)){
      if(kind==='animations'||kind==='cars')continue
      for(const item of items){
        assert.ok(item.flat().every(v=>typeof v==='string'||Number.isFinite(v)))
        if(['box','round','post','tube'].includes(kind)){
          const sizes=kind==='tube'?item.slice(2,3):item.slice(3,kind==='post'?5:6)
          assert.ok(sizes.every(n=>n>0))
          if(kind==='tube')assert.notDeepEqual(item[0],item[1])
          const material=item[kind==='tube'?4:kind==='post'?6:7]??'matte'
          assert.ok('matte alloy walnut polymer rubber leather wool stone glass lit brushed linen tyre glazing oak terrazzo lacquer'.split(' ').includes(material))
        }
      }
    }
  }
  assert.deepEqual(blocks,copy)
  for(const [x,d,w,h] of blocks){
    assert.ok(w>0&&h>0&&Math.abs(x)+w<=54.001&&d-h>=34&&d+h<111)
    assert.ok(Math.abs(x)-w>=1.1499)
    assert.ok(d-h>=88||d+h<=84)
    assert.ok(x+w<=-45||x-w>=-34||d+h<=62||d-h>=82)
  }
})
test('no fixtures intrude on the pedestrian centreline, escalator reserve or cross aisle',()=>{
  const {box,round,post}=scene
  for(const [u,y,d,w,h,l] of [...box,...round,...post.map(([u,y,d,w,h])=>[u,y,d,w,h,w])]){
    if(y-h/2>2.22||y+h/2<.04||d<34||d>103)continue
    assert.ok(Math.abs(u)-w/2>=1.1499,[u,y,d,w])
    assert.ok(d-l/2>=88||d+l/2<=84,[u,y,d,w])
    assert.ok(u+w/2<=-45||u-w/2>=-34||d+l/2<=62||d-l/2>=82)
  }
  for(const u of [-.85,0,.85])for(let j=340;j<=1025;j++)assert.ok(clear(u,j/10))
  for(const x of [-32,0,32])for(let d=89;d<=101;d+=.25)
    for(const off of [-2.5,0,2.5])assert.ok(clear(x+off,d))
})
test('seven lanes join up through security and passport control, clear staff and E stations',()=>{
  for(const x of [-40,-26,-12,0,12,26,40]){
    for(let i=340;i<=565;i++)assert.ok(clear(x,i/10))
    for(const d of [36,48]){
      for(const s of [-1,1]){
        assert.ok(clear(x+s*.85,d))
        assert.ok(!clear(x+s*.9,d))
      }
    }
  }
  for(const s of [-1,1]){
    for(const [u,d] of [[1.25,76.95],[1.35,63.25],[2.7,61.02],[7.5,61.02],[3.65,47.1],[2.9,35.3]])
      assert.ok(clear(u*s,d),[u,d])
  }
})
test('self check-in, numbered bag drop positions, flight displays and two languages',()=>{
  for(const hk of [true,false]){
    const {screen,sign}=hk?scene:build(false)
    const numbers=sign.filter(q=>/^[A-E][12]$/.test(q[5])&&q[7]==='N')
    assert.equal(new Set(numbers.map(q=>q[5])).size,10)
    assert.equal(screen.filter(q=>q[5]==='checkin'&&q[6]==='N').length,15)
    assert.equal(screen.filter(q=>q[5]==='flights'&&q[6]==='N'&&q[2]>85).length,3)
    assert.equal(screen.filter(q=>q[5]==='passport').length,14)
    assert.equal(screen.filter(q=>q[5]==='security').length,7)
    assert.ok(sign.some(q=>q[5]===(hk?'出境檢查':'出国審査')))
  }
})
test('the collector bags stay inside the blocked conveyor runs',()=>{
  assert.equal(scene.animations.length,5)
  for(const fn of scene.animations.slice(0,5)){
    const seen=new Set()
    for(let j=0;j<=220;j++){
      fn({position:{set(x,y,z){
        assert.ok([x,y,z].every(Number.isFinite))
        assert.equal(z,-59.67)
        for(const s of [-1,1])assert.ok(!clear(x+s*.375,-z,0))
        seen.add(x)
      }}},j*.1,{})
    }
    assert.ok(seen.size>50)
  }
})
test('curbside vehicles, front-door carts and chair banks have solid footprints',()=>{
  const taxi=scene.cars.filter(c=>c.cab).map(c=>[c.u,c.y,c.d])
  assert.equal(taxi.length,6)
  const carts=scene.sign.filter(q=>q[6]==='Trolley')
  assert.equal(carts.length,12)
  assert.equal(scene.seat.length,28)
  for(const [u,,d] of [...taxi,...carts,...scene.seat,...scene.plant])assert.ok(!clear(u,d,0))
})

test('first review • visible kiosk identification, separate output slots and loaded scales',()=>{
  const codes=scene.sign.filter(q=>/^K\d\d$/.test(q[5]))
  assert.equal(new Set(codes.map(q=>q[5])).size,15)
  for(const [u,y,d] of codes){
    assert.ok(y<1.2&&d>76.15)
    const slots=scene.sign.filter(q=>q[0]===u&&q[2]>76.35&&q[2]<76.41)
    assert.deepEqual(slots.map(q=>q[5]),['BAG TAG','BOARDING PASS'])
  }
  const scales=scene.sign.filter(q=>q[5].endsWith(' kg'))
  assert.equal(scales.length,10)
  assert.equal(scales.filter(q=>q[5]!=='0.0 kg').length,2)
  assert.equal(scene.round.filter(q=>q[2]===62.072).length,2)
})
test('first review • detector housings meet their feet without z-fighting',()=>{
  for(const u of [-1.3,1.3]){
    const body=scene.box.find(q=>q[0]===u&&q[2]===48&&q[4]>2)
    const foot=scene.box.find(q=>q[0]===u&&q[2]===48&&q[4]===.248)
    assert.ok(Math.abs(body[1]-body[4]/2-foot[4])<1e-6)
    assert.ok(body[5]<foot[5])
    assert.equal(scene.box.filter(q=>q[0]===u&&q[2]===48.632).length,6)
  }
})

test('all 39 physical service locations remain reachable and aligned',()=>{
  const types={kiosk:[15,77.14],bag:[10,63.25],security:[7,49.6],border:[7,37.6]}
  for(const [type,[n,d]] of Object.entries(types)){
    assert.equal(counters[type].length,n)
    for(const [u,v] of counters[type]){
      assert.equal(v,d)
      assert.ok(clear(u,v),type+' '+u)
      const fixture=type==='kiosk'?scene.screen.find(q=>q[0]===u&&q[5]==='checkin'&&q[6]==='N')
        :type==='bag'?scene.sign.find(q=>q[0]===u&&q[6]==='Bag drop')
        :scene.sign.find(q=>q[0]===u&&q[6]===(type==='security'?'Security screening':'Passport control')&&q[7]==='N')
      assert.ok(fixture&&v-fixture[2]>0&&v-fixture[2]<1.53)
    }
  }
})
test('both regions use the finish library on the actual equipment and recessed end walls',()=>{
  for(const {box,round,cars,photo} of [scene,build(false)]){
    assert.equal(round.filter(q=>q[7]==='terrazzo'&&q[2]===62).length,10)
    assert.equal(box.filter(q=>q[7]==='oak'&&q[2]===62.509).length,70)
    assert.equal(round.filter(q=>q[7]==='lacquer'&&q[2]===76).length,15)
    assert.equal(box.filter(q=>q[7]==='glazing'&&q[2]===76.244).length,15)
    assert.equal(box.filter(q=>q[7]==='glazing'&&q[2]===49.512).length,7)
    assert.equal(box.filter(q=>q[7]==='brushed'&&q[2]===61.25).length,10)
    assert.equal(box.filter(q=>q[7]==='linen'&&q[1]===.923).length,34)
    assert.equal(cars.filter(c=>c.cab).length,6)
    assert.deepEqual(photo.map(q=>q.slice(5)),[[6,'E'],[7,'W']])
    assert.ok(photo.every(q=>Math.abs(q[0])>53.5&&Math.abs(q[0])<53.55&&q[2]===70))
  }
})
test('L2 rendered taxi meshes occupy the actual blocked bays and orient their noses along +u',()=>{
  for(const {cars} of [scene,build(false)]){
    assert.equal(cars.filter(c=>c.moving).length,5)
    for(const car of cars){
      assert.equal(car.level,2)
      assert.equal(car.yaw,0)
      if(car.moving)continue
      assert.ok(car.cab)
      for(const side of [-1,1])for(const end of [-1,1])
        assert.ok(!clear(car.u+side*2.32,car.d+end*1.032,0))
    }
  }
})
