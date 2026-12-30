import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {createState} from '../src/physics/motor.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {citizens} from '../src/scenes/free/traffic-people.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const resolved=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)resolved.format='module'
  return resolved
}})
const {walkSpace}=await import('../src/walk/space.js')
const {Batch}=await import('../src/scenes/city/geom.js')
const {StreetBatch}=await import('../src/scenes/free/finishes.js')
const {parkingScene,parkingClear,parkingFloor}=await import('../src/scenes/free/parking-scene.js')
const {DoubleSide,MeshBasicMaterial,Raycaster,Vector3}=await import('three')
hooks.deregister()

const car=fleet.find(c=>c.id==='sealdmi')
const layout=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:24})})
const state=createState(layout,car)
layout.advance(state,0)
const space=walkSpace({layout,car,state})
const mall=layout.net.get('mallLot'),park=layout.net.get('parkLot'),home=layout.net.get('homesLot')
function clear(road,s,d,y){
  const p=road.pose(s,d)
  return y==null?space.open(p.x,p.z):space.eyeClear(p.x,p.y+y,p.z)
}
function walk(road,s,start,end){
  const p=road.pose(s,start),goal=road.pose(s,end)
  space.move(p,goal.x-p.x,goal.z-p.z)
  const q=layout.net.nearest(p.x,p.z)
  assert.ok(Math.abs(q.s-s)<.001)
  return {d:q.offset,h:p.y-q.y}
}

test('商场东门从人行道穿过防撞柱空隙，止步玻璃门前地垫',()=>{
  const {d,h}=walk(mall,288.74,11,31)
  assert.ok(d>27.02&&d<27.18,d)
  assert.ok(Math.abs(h-.142)<.001)
  assert.ok(walk(mall,288,12,18).d<14)
  assert.ok(clear(mall,288,12.7))
  assert.ok(!clear(mall,288,14.26))
  assert.ok(!clear(mall,294.68,16.87))
  assert.ok(!clear(mall,297,20.26))
  assert.ok(clear(mall,288.74,27.2,1.6))
  assert.ok(!clear(mall,288.74,27.6,1.6))
  assert.ok(!clear(mall,288,22,5.96))
  assert.ok(clear(mall,288,14.26,1.6))
})
test('沿街店面连续通行，凹入橱窗、承重柱与两端硬地分别限界',()=>{
  for(let i=-5;i<=11;i++){
    const s=288+12*i
    assert.ok(clear(mall,s,22))
    assert.ok(!clear(mall,s,31))
    if(i<11)assert.ok(clear(mall,s+6,22))
  }
  assert.ok(clear(mall,252,29))
  assert.ok(!clear(mall,252,30.48))
  assert.ok(!clear(mall,264,28))
  assert.ok(!clear(mall,264+5.72,24.32))
  for(const s of [221,427])assert.ok(!clear(mall,s,22))
})
test('河滨廊架台阶、立柱、座凳与顶梁有独立高度',()=>{
  const {d,h}=walk(park,235.82,-11,-29)
  assert.ok(d< -26.7&&d> -26.88,d)
  assert.ok(Math.abs(h-.183)<.001)
  assert.ok(!clear(park,234,-21.11))
  assert.ok(clear(park,235.82,-27.47,1.6))
  assert.ok(!clear(park,234,-24.31,4.08))
  assert.ok(!clear(park,234,-30.5))
  assert.ok(!clear(park,216,-20))
})
test('住宅只进入已有硬地，在绿化边石或回收箱前停止',()=>{
  for(let s=162;s<=252;s+=18){
    const {d,h}=walk(home,s,11.5,19)
    assert.ok(d>13.5&&d<15.9,d)
    assert.ok(Math.abs(h-.13)<.001)
    assert.ok(!clear(home,s,18.8))
    assert.ok(!clear(home,s,18.8,1.6))
  }
})
test('商场十七个开间的石带与斜铺地连续，接缝两边的足底和地面在同一平面',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide})
  const b=new StreetBatch(new Proxy({},{get:()=>mat}))
  parkingScene(b,mall,222,426)
  for(const _ of b.bake()){}
  const paving=b.root.getObjectByName('pavers')
  const down=new Vector3(0,-1,0),ray=new Raycaster(undefined,down,0,.15)
  const p=mall.pose(288)
  try{
    const {position,apron,uv}=paving.geometry.attributes
    assert.equal(apron.count,position.count)
    assert.equal(apron.array.reduce((a,b)=>a+b,0),17*4)
    for(let i=0;i<apron.count;i++){
      const x=p.x-position.getX(i)
      // The other promenade in the same draw must not have the inlays.
      assert.equal(apron.getX(i),x>0?1:0)
      if(x<0)continue
      assert.ok(Math.abs(4*uv.getX(i)+14.26-x)<.0001)
      assert.ok(Math.abs(4*uv.getY(i)+p.z-position.getZ(i))<.0001)
    }
    for(let i=-5;i<=11;i++){
      for(const k of [-5.994,-5.83,-5.81,-2.1,-.46,1.91,3.13,5.994]){
        const s=288+i*12+k
        for(const offset of [13.11,14.22,17.4,20.21,25.73]){
          const expected=parkingFloor({road:mall,s,offset,y:p.y})
          ray.ray.origin.set(p.x-offset,p.y+.2,p.z+s-288)
          const hits=ray.intersectObject(paving,false)
          assert.equal(hits.length,1,[s,offset,hits.length])
          assert.ok(Math.abs(hits[0].point.y-expected)<.0001,[s,offset,hits[0].point.y,expected])
        }
      }
    }
  }finally{b.dispose();mat.dispose()}
})
test('商场对面办公楼的前庭在林后，橱窗和门厅可见，两对雨棚之间有开口',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide})
  const b=new Batch(new Proxy({},{get:()=>mat}))
  const [first,last]=mall.bays[0]
  parkingScene(b,mall,first,last)
  for(const _ of b.bake()){}
  const up=new Vector3(0,1,0)
  const pick=(s,x,y,dir,layer,far)=>{
    // The approach curves away before the first tower. Survey the
    // straight promenade along the tower line, including its north end.
    const p=mall.pose(first+13,-x),d=s-(first+13)
    const origin=new Vector3(p.x+d*Math.sin(p.yaw),y,p.z-d*Math.cos(p.yaw))
    const ray=new Raycaster(origin,dir,0,far)
    return ray.intersectObject(b.root.getObjectByName(layer),false)[0]?.distance
  }
  try{
    for(let i=0;i<4;i++){
      const s=first+13+i*49,p=mall.pose(s)
      const east=new Vector3(-Math.cos(p.yaw),0,-Math.sin(p.yaw))
      assert.equal(clear(mall,s,-37),false)
      for(const u of [-6.2,0,6.2]){
        const pane=pick(s+u,36,1.47,east,'entryGlass',12)
        const stock=pick(s+u,36,1.47,east,'blockPhoto',12)
        const wall=Math.min(...['stone','metal'].map(k=>pick(s+u,36,1.47,east,k,12)??Infinity))
        assert.ok(pane>3&&stock>pane&&stock<wall&&wall<9,[i,u,pane,stock,wall])
      }
      for(const u of [-24.42,0,24.42]){
        const h=pick(s+u,37,-.2,up,'pavers',.5)
        assert.ok(Math.abs(h-.272)<.001,[s,u,h])
      }
      assert.ok(pick(s,41,0,up,'metal',5)>3.9)
      if(i<3){
        const h=pick(s+24.3,41,0,up,'metal',5)
        assert.ok(i===1?h===undefined:h>3.9,[s,h])
      }
    }
  }finally{b.dispose();mat.dispose()}
})
test('绘制批次里的三樘玻璃门与廊架地坪匹配相机和脚底',()=>{
  const east=new Batch({}),garden=new Batch({})
  parkingScene(east,mall,288,289)
  parkingScene(garden,park,234,235)
  const glass=east.parts.get('entryGlass').p
  let doors=0
  for(let i=0;i<glass.length;i+=12){
    const x=(glass[i]+glass[i+6])/2,y=(glass[i+1]+glass[i+7])/2,z=(glass[i+2]+glass[i+8])/2
    if(layout.net.nearest(x,z).offset>28)continue
    assert.ok(!space.eyeClear(x,y,z))
    doors++
  }
  assert.equal(doors,3)
  for(const depth of [-15,-25]){
    const p=park.pose(234,depth)
    const stone=garden.parts.get('stone').p
    const floor=space.height(p.x,p.z)
    assert.ok(stone.some((v,i)=>i%3===1&&Math.abs(v-floor)<.00001))
  }
})

test('商场顾客和廊架行人沿铺装往返，不穿过立柱、花池和长椅',()=>{
  const crowd=citizens(layout.net,[],()=>.27)
  for(const [r,s,n] of [[mall,298,8],[park,234,2]]){
    const eye=r.pose(s,1),people=new Set()
    let mat=false,bollards=false,samples=0
    for(let i=0;i<950;i++){
      crowd.update(eye,i*.05,.05,[],[],null,i<600?'clear':'rain')
      for(const o of crowd.people){
        const q=layout.net.nearest(o.x,o.z)
        if(q.road!==r||Math.abs(q.offset)<12.7)continue
        const y=parkingFloor(q,.28)
        assert.ok(Number.isFinite(y)&&Math.abs(o.y-y)<.003,r.id+' '+[q.s,q.offset,y,o.y])
        assert.ok(parkingClear(q,.28),r.id+' '+[q.s,q.offset])
        people.add(o.id)
        if(o.y>.14)mat=true
        if(Math.abs(q.s-288.74)<.05&&q.offset<13.7)bollards=true
        samples++
      }
    }
    assert.equal(people.size,n)
    assert.equal(samples,950*n)
    if(r===mall)assert.ok(mat&&bollards)
  }
})

test('顾客在防撞柱间给玩家让路，通道清空后继续走到商场门前',()=>{
  const crowd=citizens(layout.net,[],()=>0)
  const eye=mall.pose(288,1.52)
  const player={...mall.pose(288.74,19),w:.58,l:.58,h:1.78,v:0,external:true}
  let wait=0,arrive=false
  for(let i=0;i<360;i++){
    crowd.update(eye,i*.05,.05,i<180?[player]:[],[],null,'clear')
    const o=crowd.people.find(p=>p.options.model==='elder'&&Math.abs(layout.net.nearest(p.x,p.z).s-288.74)<.05)
    assert.ok(o)
    const q=layout.net.nearest(o.x,o.z)
    if(i<180){
      assert.ok(q.offset<18.33)
      if(!o.walk)wait++
    }else if(q.offset>26.1)arrive=true
  }
  assert.ok(wait>33&&arrive)
})

test('滨河街出租车遇行人会暂停开门，门扇挡住步行和镜头，合门后恢复通行',()=>{
  const spec=fleet.find(c=>c.id==='su7')
  const l=freeLayout(spec,false,[],{getItem:()=>JSON.stringify({seed:7})})
  const s=createState(l,spec)
  const road=l.net.get('river'),taxi=l.session.traffic.city.find(o=>o.taxi)
  s.pose=road.pose(212,-2)
  l.advance(s,0)
  const world=walkSpace({layout:l,car:spec,state:s})
  const target=road.pose(221.33,4.23),safe=road.pose(223.8,5.8)
  const check=allowed=>{
    assert.equal(world.open(target.x,target.z),allowed)
    assert.equal(world.eyeClear(target.x,1,target.z),allowed)
    assert.equal(l.obstacles.includes(taxi.leaf),taxi.rearDoor>.001)
  }
  for(let i=1;i<=225;i++){
    l.advance(s,.05,target)
    if(i>=160)check(true)
  }
  assert.ok(taxi.hold>0&&taxi.rearDoor<.4&&taxi.v===0)
  for(let i=0;i<28;i++)l.advance(s,.05,safe)
  assert.ok(taxi.rearDoor>.98)
  check(false)
  for(let i=0;i<150;i++)l.advance(s,.05,safe)
  assert.ok(!taxi.rearDoor&&taxi.v>1)
  check(true)
})
