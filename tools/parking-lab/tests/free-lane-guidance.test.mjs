import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {buildCrossings} from '../src/scenes/free/traffic-path.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
import {laneStripes,laneAdvice} from '../src/scenes/free/lane-guidance.js'
import {routeTo} from '../src/scenes/free/navigation.js'
const {walkStreet}=await import('../src/scenes/free/street-walk.js')
const {junctionPaint}=await import('../src/scenes/free/junction-paint.js')
const {roadMarkings}=await import('../src/scenes/free/markings.js')
hooks.deregister()
const net=configureStreets(makeNetwork(addExpress),7)
const lights=buildCrossings(net)
const approach=(id,j,dir=1)=>net.get(id).guidance.guides.find(g=>g.id===j&&g.dir===dir)

test('主支路导向按有向路网生成，转向口、匝道和单行出口互不混淆',()=>{
  for(const [id,j,dir,labels] of [
    ['school','schoolSide',1,['直','直右']],['school','schoolSide',-1,['直左','直']],
    ['school','freightNorth',1,['直左','直']],['avenue','mallNorth',1,['直','直右']],
    ['avenue','split',1,['直左','直']],['south','hubEast',1,['','右']],
    ['school','jade',-1,['直左','']],
    ['school','ave',1,['右','右']],['avenue','ave',-1,['左','左']],
    ['outer','pumpOut',1,['直']],['outer','pumpOut',-1,['直']]
  ])assert.deepEqual(approach(id,j,dir).lanes.map(l=>l.label),labels)
  let count=0
  for(const road of net.roads)for(const g of road.guidance?.guides||[]){
    for(const s of g.arrows){
      count++
      assert.ok(s>=road.startTrim+3&&s<=road.length-road.endTrim-3)
      assert.ok((g.s-s)*g.dir>12)
      assert.ok(!road.guidance.ramps.some(v=>Math.abs(v-s)<4.34))
      assert.ok(!road.crossings?.some(c=>Math.abs(c.s-s)<3+c.half))
    }
    for(const e of g.exits){
      assert.ok(net.nodes.get(g.id).edges.some(t=>t.road.id===e.id&&t.sign===e.sign))
      assert.ok(g.lanes.some(l=>l.label.includes(e.turn)))
    }
  }
  assert.ok(count>=32)
})
test('车道收束时导流线不叠虚线，保留对向车道',()=>{
  const r=net.get('south'),guide=approach('south','hubEast')
  assert.equal(guide.merge,1)
  const marks=[]
  laneStripes(r,r.length-100,r.length-11,(a,b,f,r,taper)=>marks.push({a,b,f,r,taper}))
  const read=d=>marks.find(k=>k.a<=r.length-d&&k.b>r.length-d)
  assert.equal(read(73).taper,undefined)
  assert.equal(read(50).taper,1)
  assert.equal(read(27).f,true)
  assert.equal(read(27).r,false)
  assert.equal(read(15).f,false)
})
test('信号停止线、横道和缘石坡道共用桩号，双实线不穿越斑马线',()=>{
  let count=0
  for(const l of lights){
    const r=l.road,g=r.guidance
    if(!g)continue
    for(const bar of l.stopBars)assert.ok(g.stops.some(b=>b.key===l.key&&b.dir===bar.dir&&b.s===bar.s))
    if(l.walk)assert.ok(g.ramps.includes(l.s))
  }
  for(const road of net.roads)for(const s of road.guidance?.ramps||[]){
    count++
    const paint=[]
    laneStripes(road,s-3,s+3,(a,b)=>paint.push([a,b]))
    assert.deepEqual(paint,[[s-3,s-2],[s+2,s+3]])
    for(const side of [-1,1])for(const [d,z,h] of [[0,0,.016],[0,.71,.068],[0,1.42,.12],[1.99,.1,.11824]]){
      const at=s+d,offset=side*(road.edge(at,side)+z),p=road.pose(at,offset)
      const y=walkStreet(net,{road,s:at,offset,y:p.y})
      assert.ok(Math.abs(y-p.y-h)<.0001,road.id+' '+s+' '+d+' '+z+' '+y)
    }
  }
  assert.ok(count>20)
})
test('导航只在确实有选道空间且行进方向匹配时给出建议',()=>{
  const hint=(id,s,x,to,gear='D',flip=0,dir=Math.sign(x))=>{
    const r=net.get(id),p=r.pose(s,x),info=net.nearest(p.x,p.z,p.y)
    const yaw=p.yaw+(dir<0?Math.PI:0)
    const route=routeTo(net,info,yaw,net.places.find(o=>o.key===to))
    if(dir*x<0)assert.equal(route.behind,false)
    return laneAdvice(route,info,{gear,pose:{yaw:yaw+flip}})
  }
  assert.equal(hint('school',245,5.5,'campus'),'右侧车道')
  assert.equal(hint('school',450,-1.5,'campus'),'左侧车道')
  assert.equal(hint('south',1310,2,'bridge'),'向右合流')
  assert.equal(hint('avenue',606,2,'mall'),'右侧车道')
  assert.equal(hint('school',25,-1.875,'base'),'')
  assert.equal(hint('school',25,-5.625,'base'),'注意导流区')
  assert.equal(hint('south',1405,6,'bridge'),'')
  assert.equal(hint('south',1405,2,'bridge'),'注意导流区')
  assert.equal(hint('south',1310,5.6,'bridge'),'')
  assert.equal(hint('school',320,1.8,'campus'),'按本车道行驶')
  assert.equal(hint('school',320,5.4,'campus'),'')
  // Set direction independently from position in the opposing lanes.
  assert.equal(hint('school',320,-1.875,'campus','D',0,1),'')
  assert.equal(hint('school',320,8.4,'campus'),'')
  assert.equal(hint('south',1310,-6,'bridge','D',0,1),'')
  assert.equal(hint('school',332,5.5,'campus'),'')
  assert.equal(hint('school',140,5.5,'campus'),'')
  assert.equal(hint('school',245,5.5,'campus','R'),'')
  assert.equal(hint('school',245,5.5,'campus','D',Math.PI),'')
})
test('明珠路转角衔接四条车道，弧形路缘与碰撞、步行高度一致',()=>{
  const node=net.nodes.get('ave'),paint=[]
  junctionPaint({quad:(type,...v)=>paint.push(v.slice(0,4))},node)
  assert.ok(paint.length>100)
  const radii=[.135-.0575,.135+.0575,3.75-.07,3.75+.07,7.29-.056,7.29+.056,8.37-.83,8.37+.83]
  for(const [x,,z] of paint.flat()){
    const d=Math.abs(Math.hypot(x-node.x-11,z-node.z-11)-11)
    assert.ok(radii.some(v=>Math.abs(d-v)<1e-5),String(d))
  }
  let segments=0
  for(const n of net.nodes.values())for(const arc of n.kerbs||[]){
    if(!arc)continue
    for(let i=1;i<arc.length;i++){
      const a=arc[i-1],b=arc[i],x=(a.x+b.x)/2,z=(a.z+b.z)/2
      assert.ok(net.nearby(x,z).some(k=>k.kind==='kerb'&&Math.hypot(k.x-x,k.z-z)<1e-6))
      segments++
    }
  }
  assert.ok(segments>300)
  for(const [u,h] of [[9.59,0],[10.22,.119]]){
    const x=node.x+u,z=node.z+u,q=net.nearest(x,z)
    assert.ok(Math.abs(walkStreet(net,q,x,z)-h)<1e-6)
  }
})
test('导向箭头的两个三角面朝向一致，不让斜箭头出现反面高光',()=>{
  for(const [id,s] of [['school',319],['school',377],['avenue',23]]){
    const quads=[]
    roadMarkings({quad:(type,...p)=>{if(type==='paint')quads.push(p.slice(0,4))}},net.get(id),s-.01,s+.01)
    assert.ok(quads.length>=3,id)
    for(const [a,b,c,d] of quads){
      const area=(p,q)=>(p[0]-a[0])*(q[2]-a[2])-(q[0]-a[0])*(p[2]-a[2])
      assert.ok(area(b,c)*area(c,d)>0)
    }
  }
})
