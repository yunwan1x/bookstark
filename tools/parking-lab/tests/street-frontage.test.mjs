import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {busStation,schoolGate} from '../src/scenes/free/traffic-path.js'
import {island,bench} from '../src/scenes/free/boarding.js'
import {citizens} from '../src/scenes/free/traffic-people.js'
import {pose} from '../src/scenes/city/route.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {fleet} from '../src/vehicles/fleet.js'
import {createState} from '../src/physics/motor.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Batch}=await import('../src/scenes/city/geom.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
const {streetLot}=await import('../src/scenes/city/building-plan.js')
const {roadMarkings}=await import('../src/scenes/free/markings.js')
const {streetBlocks}=await import('../src/scenes/free/blocks.js')
const {photoUV}=await import('../src/scenes/free/blocks-materials.js')
const {housingDetails}=await import('../src/scenes/free/housing.js')
const {StreetBatch,coats}=await import('../src/scenes/free/finishes.js')
const {walkSpace}=await import('../src/walk/space.js')
hooks.deregister()

const net=configureStreets(makeNetwork(addExpress),33),r=net.get('school')
const close=(a,b)=>Math.abs(a-b)<.00001
function faces(batch,key){
  const {p,uv,level}=batch.parts.get(key)
  const out=[]
  for(let j=0;j<p.length;j+=12){
    const k=j*2/3,points=[0,3,6,9].map(i=>p.slice(j+i,j+i+3))
    const range=i=>points.map(t=>t[i])
    out.push({points,uv:uv.slice(k,k+8),level:level?.[j/3],
      x:range(0),y:range(1),z:range(2)})
  }
  return out
}

test('店招两面方向相反，前后回边相接，紧邻指路牌的同一门店保留平招',()=>{
  const lot=streetLot(270,1),p=pose(lot.s,lot.front)
  const front=flushSigns=>{
    const b=new Batch({})
    address(b,{...lot,flushSigns},housingDetails)
    return faces(b,'fascia').filter(f=>Math.min(...f.y)>p.y+3.3)
  }
  const signs=front(false),flat=front(true)
  assert.equal(signs.length,flat.length+2)
  const relative=([x,,z])=>(x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw)
  const blades=signs.filter(f=>Math.min(...f.points.map(relative))<-1)
  assert.equal(blades.length,2)
  const [a,b]=blades.map(f=>f.points.map(relative))
  assert.ok(close(a[0],b[1])&&close(b[0],a[1])&&Math.abs(a[0]-a[1])>.8)
  assert.deepEqual(blades[0].uv,blades[1].uv)
  assert.ok(flat.every(f=>Math.min(...f.points.map(relative))>-.4))
})

test('公交乘客实际站在铺装岛面和座椅，岛后护栏给前后门人行横道留出空间',()=>{
  const b=new StreetBatch({}),origin=r.pose(busStation)
  roadMarkings(b,r,500,600)
  // The same tile now contains tactile paving at the next crossing.
  const [top,...extra]=faces(b,'pavers').filter(f=>f.y.every(y=>close(y,island.top))&&
    close(Math.max(...f.z)-Math.min(...f.z),island.length))
  assert.ok(top)
  assert.deepEqual(extra,[])
  assert.ok(close(Math.min(...top.x)-origin.x,7.5)&&close(Math.max(...top.x)-origin.x,9.15))
  assert.ok(close(Math.max(...top.z)-Math.min(...top.z),24))
  assert.ok(top.y.every(y=>close(y,island.top)))
  const rails=faces(b,'finish').filter(f=>f.level===coats.get('metal'))
  assert.ok(rails.length>0)
  for(const f of rails){
    assert.ok(f.x.every(x=>x-origin.x>island.queue+.33&&x<Math.max(...top.x)))
    for(const d of [island.front,island.rear]){
      const mid=origin.z-d
      assert.ok(Math.max(...f.z)<mid-1.4||Math.min(...f.z)>mid+1.4)
    }
  }
  const base=faces(b,'finish').filter(f=>f.level===coats.get('stone'))
  assert.ok(base.some(f=>Math.min(...f.y)<=.001&&Math.max(...f.y)>island.top-.005))
  const crowd=citizens(net,[],()=>.4)
  crowd.update(origin,5,.016,[],[])
  const people=crowd.people.filter(o=>o.id===8101||o.id===8102)
  assert.equal(people.length,2)
  for(const o of people){
    assert.ok(close(o.y,Math.max(...top.y)))
    assert.ok(o.x-o.w/2>Math.min(...top.x)&&o.x+o.w/2<Math.max(...top.x))
  }
  const shelter=new StreetBatch({})
  streetBlocks(shelter,r,500,600)
  const seated=crowd.people.find(o=>o.id===8103)
  assert.ok(faces(shelter,'finish').some(f=>f.level===coats.get('teak')&&
    f.y.every(h=>close(h,bench.pavement+seated.options.seatHeight))&&
    seated.x>Math.min(...f.x)&&seated.x<Math.max(...f.x)&&
    seated.z>Math.min(...f.z)&&seated.z<Math.max(...f.z)))
  const uv=photoUV('station')
  const signs=faces(shelter,'blockPhoto').filter(f=>uv.every((u,i)=>close(u,f.uv[i])))
  assert.equal(signs.length,3)
  assert.ok(signs.every(f=>Math.max(...f.y)-Math.min(...f.y)>.6))
})

test('校门两侧有落地反光栏杆，过街中线、非机动车道和盲道都没有被占用',()=>{
  const b=new StreetBatch({}),p=r.pose(schoolGate,r.edge(schoolGate,1))
  streetBlocks(b,r,200,250)
  const bands=faces(b,'finish').filter(f=>f.level===coats.get('foil'))
  assert.ok(bands.some(f=>f.z[0]>p.z)&&bands.some(f=>f.z[0]<p.z))
  for(const f of bands){
    assert.ok(f.z.every(z=>Math.abs(z-p.z)>5.7))
    assert.ok(f.x.every(x=>x>p.x+.15&&x<p.x+.52))
  }
})

function walking(id){
  const car=fleet[0],layout=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:24})})
  const state=createState(layout,car),space=walkSpace({layout,state,car})
  const road=layout.net.get(id)
  function open(s,x){
    const p=road.pose(s,x)
    return space.open(p.x,p.z)
  }
  return {road,layout,space,open}
}

test('实走候车岛与校门，护栏挡人、两处斑马线通行、非机动车道和公交轨迹无阻挡',()=>{
  const {road,layout,space,open}=walking('school')
  const islandCentre=road.pose(busStation,island.centre)
  assert.ok(close(space.height(islandCentre.x,islandCentre.z),island.top))
  for(const [s,x,name] of [[schoolGate-10,9.591,'校门护栏'],[schoolGate+10,9.591,'校门护栏'],
    [busStation-8,9.07,'候车岛护栏'],[busStation+1.8,9.07,'候车岛护栏'],[busStation+9,9.07,'候车岛护栏']]){
    const p=road.pose(s,x)
    const person=road.pose(s,x-.73)
    assert.ok(space.open(person.x,person.z))
    space.move(person,1.46,0)
    assert.ok(person.x<p.x-.31&&person.x>p.x-.43,name)
    assert.ok(!space.open(p.x,p.z))
    const fence=layout.contacts(p,[],true).filter(o=>o.name===name&&Math.abs(o.z-p.z)<o.l/2)
    assert.equal(fence.length,1)
    assert.ok(layout.contacts(p).includes(fence[0]))
  }
  for(const door of [island.front,island.rear])for(const shift of [-.92,0,.92]){
    const person=road.pose(busStation+door+shift,7.8)
    const end=road.pose(busStation+door+shift,12.15)
    space.move(person,end.x-person.x,0)
    assert.ok(close(person.x,end.x)&&close(person.y,.12))
  }
  for(let d=-11;d<=11;d+=.25){
    assert.ok(open(busStation+d,10.05))
    assert.ok(open(busStation+d,6))
    assert.ok(open(busStation+d,8.54))
    assert.ok(open(busStation+d,12.2))
    assert.ok(open(schoolGate+d,8.4))
    assert.ok(open(schoolGate+d,10.74))
  }
  for(let x=7.5;x<12.16;x+=.05)assert.ok(open(schoolGate,x))
})

test('两侧街铺按实物分开阻挡，重复走过分块边界不叠加碰撞，店前保留通道',t=>{
  const {road,layout,space,open}=walking('shops')
  const names=new Set(['咖啡桌','座椅','花篮','面包架','果蔬架','取餐架','折叠菜单','长椅'])
  const contacts=new Set(),represented=new Set()
  for(let i=0;i<2;i++){
    const count=contacts.size
    for(let s=30;s<road.length-30;s+=4){
      open(s,0)
      for(const side of [-1,1]){
        const p=road.pose(s,side*(road.edge(s,side)+2.92))
        for(const o of layout.contacts(p,[],true))if(names.has(o.name))contacts.add(o)
        assert.ok(!layout.contacts(p).some(o=>names.has(o.name)))
      }
    }
    if(i)assert.equal(contacts.size,count)
  }
  for(const o of contacts){
    assert.ok(o.walkOnly)
    const q=layout.net.nearest(o.x,o.z),side=Math.sign(q.offset)
    // A few windows recede as the parking bay tapers. Those displays
    // lie beyond the walk boundary even without a collision footprint.
    if(Math.abs(q.offset)>road.edge(q.s,side)+3.26)continue
    represented.add(o.name+side)
    const across=d=>space.open(o.x-d*Math.cos(o.yaw),o.z-d*Math.sin(o.yaw))
    assert.ok(!across(o.w/2+.25),o.name+' '+q.s)
    assert.ok(across(o.w/2+.36),o.name+' '+q.s)
    assert.ok(open(q.s,side*(road.edge(q.s,side)+1.85)))
  }
  for(const name of names)for(const side of [-1,1])assert.ok(represented.has(name+side))
  t.diagnostic(contacts.size+' 个外摆碰撞体，覆盖 8 类、双侧道路')
})
