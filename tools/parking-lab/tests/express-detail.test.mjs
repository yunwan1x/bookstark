import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {tunnels} from '../src/scenes/free/valley.js'
import {chargers,occupiedSocket} from '../src/scenes/highway/service-plan.js'
import {channels,islands} from '../src/scenes/highway/toll-layout.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Group,Triangle,Box3}=await import('three')
const {StreetBatch}=await import('../src/scenes/free/finishes.js')
const {landscape}=await import('../src/scenes/free/landscape.js')
const {expressRoad}=await import('../src/scenes/free/express-road.js')
const {horizon,interchangeWoods}=await import('../src/scenes/free/express-terrain.js')
const {canopyFootprints,courtMaterials}=await import('../src/scenes/highway/stop-materials.js')
const {stopModel}=await import('../src/scenes/highway/stop-model.js')
const {tollCourt}=await import('../src/scenes/highway/toll-court.js')
const {charging}=await import('../src/scenes/highway/service-charge.js')
const {serviceGraphics}=await import('../src/scenes/highway/service-graphics.js')
hooks.deregister()
const net=makeNetwork(addExpress)

test('倒车小屏下的河谷底面限制三角形跨度，保留车库开口、地面高度与原始纹理坐标',t=>{
  const root=new Group(),terrain=horizon(root,{})
  t.after(()=>terrain.dispose())
  const geometry=root.getObjectByName('北岭河谷').geometry
  const {position:p,uv}=geometry.attributes
  const {array:index}=geometry.index
  assert.ok(index.length/3<3000)
  for(let i=0;i<p.count;i++){
    assert.equal(p.getY(i),Math.fround(-.63))
    assert.ok(Math.abs(p.getX(i)/10-uv.getX(i))<.0001)
    assert.ok(Math.abs(-p.getZ(i)/10-uv.getY(i))<.0001)
  }
  const triangle=new Triangle(),box=new Box3()
  let area=0
  for(let i=0;i<index.length;i+=3){
    triangle.setFromAttributeAndIndices(p,index[i],index[i+1],index[i+2])
    assert.ok(triangle.isFrontFacing({x:0,y:-1,z:0}))
    area+=triangle.getArea()
    const {min,max}=box.setFromPoints([triangle.a,triangle.b,triangle.c])
    assert.ok(max.x-min.x<=512&&max.z-min.z<=512)
    assert.ok(max.x<=-63||min.x>=97||max.z<=-27||min.z>=27)
  }
  assert.ok(Math.abs(area-(14200*10530-160*54))<.01)
})

test('两条隧道各用独立墙面色带，双向消防箱和风机避开车道与环绕镜头',()=>{
  for(const [id,start] of tunnels){
    const p=net.get(id).pose(start+84),b=new StreetBatch({})
    landscape(net,(q,draw)=>{if(Math.hypot(p.x-q.x,p.z-q.z)<62)draw(b)})
    const {uv}=b.parts.get('lining')
    const left=id==='G3'?0:.5
    let walls=0
    for(let i=0;i<uv.length;i+=8)if(uv[i+1]===0){
      assert.equal(uv[i],left)
      assert.equal(uv[i+2],left+.5)
      assert.equal(uv[i+5],1/3)
      walls++
    }
    assert.ok(walls>=40)
    const fans=new Set(),doors=new Set()
    for(const name of ['boards','finish']){
      const {p}=b.parts.get(name)
      for(let i=0;i<p.length;i+=3){
        const info=net.nearest(p[i],p[i+2]),h=p[i+1]-info.y
        assert.equal(info.road.id,id)
        if(name==='boards'){
          assert.ok(info.dist>8.91&&info.dist<9.4)
          doors.add(Math.sign(info.offset))
        }
        if(info.dist>.86&&info.dist<8.9)assert.ok(h>5.4)
        if(info.dist>3&&info.dist<6.7&&h>5.4)fans.add(Math.sign(info.offset))
      }
    }
    assert.equal(fans.size,2)
    assert.equal(doors.size,2)
  }
})

test('匝道标志位于外弯护栏之后，箭头顺着真实转向，跨 ±π 不翻转',()=>{
  const b=new StreetBatch({})
  expressRoad(net,(_,draw)=>draw(b))
  const {uv,p}=b.parts.get('boards'),roads=new Set()
  for(let i=0;i<uv.length;i+=8){
    if(uv[i]<.75||uv[i+1]>.01)continue
    const j=i/8*12
    const {road,s,offset}=net.nearest((p[j]+p[j+3])/2,(p[j+2]+p[j+5])/2)
    const delta=road.pose(s+8).yaw-road.pose(s-8).yaw
    assert.equal(Math.sign(Math.sin(delta)),Math.sign(uv[i+2]-uv[i]))
    assert.ok(offset*Math.sin(delta)<0)
    for(let k=j;k<j+12;k+=3)assert.ok(net.nearest(p[k],p[k+2]).dist>road.width/2)
    roads.add(road.id)
  }
  assert.deepEqual(roads,new Set(['returnRamp','merge','leave','tollApproach']))
})

test('主线监测门架避开既有指路牌和隧道，支脚在硬路肩边界外',()=>{
  const road=net.get('G3south'),portals=[],boards=[]
  expressRoad(net,(p,draw)=>{
    const info=net.nearest(p.x,p.z)
    if(info?.road!==road)return
    if(Math.abs(info.offset)>4&&Math.abs(info.offset)<5){
      const b=new StreetBatch({})
      draw(b)
      if(b.parts.has('boards'))boards.push(info.s)
    }
    if(info.dist>.001)return
    const b=new StreetBatch({})
    draw(b)
    const points=b.parts.get('finish')?.p
    if(!points||points.length<1000)return
    for(let j=0;j<points.length;j+=3){
      const near=net.nearest(points[j],points[j+2])
      if(points[j+1]-near.y<5.8)assert.ok(near.dist>=9.38)
    }
    portals.push(info.s)
  })
  assert.ok(portals.length>=5&&boards.length>=4)
  for(const s of portals){
    assert.ok(boards.every(z=>Math.abs(s-z)>500))
    assert.ok(s<5100||s>6220)
  }
})

test('东枢纽返程匝道的新坡地及林带不侵入交叠的主路或减速车道',()=>{
  const b=new StreetBatch({})
  interchangeWoods(net.get('returnRamp'),(_,draw)=>draw(b))
  for(const name of ['woodland','leaf']){
    const {p}=b.parts.get(name)
    assert.ok(p.length>1200)
    for(let j=0;j<p.length;j+=3){
      const near=net.nearest(p[j],p[j+2])
      if(near)assert.ok(near.dist>near.road.width/2+8,near.road.id+' '+near.s)
    }
  }
})

function canvas(t){
  const gradient=()=>({addColorStop(){}})
  const c=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]||(()=>{})})
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>c})}
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old})
}

test('人工和 ETC 车道的检测线圈贴地，识别相机退入收费岛边缘',t=>{
  canvas(t)
  const site=net.express.sites.find(s=>s.toll)
  const tools=stopModel({...site,levelCourt:true},{})
  t.after(courtMaterials(tools,{},{}))
  canopyFootprints(tools)
  const {box,line}=tools,leads=[],posts=[]
  tools.line=(x,d,u,v,w,...rest)=>{
    if(w===.049&&d===v&&Math.abs(x-u)<1){
      assert.ok(rest[1]>0&&rest[1]<.02)
      leads.push({x,d,u})
    }
    line(x,d,u,v,w,...rest)
  }
  tools.box=(x,y,d,w,...rest)=>{
    if(d===-7.448)posts.push([x-w/2,x+w/2])
    box(x,y,d,w,...rest)
  }
  tollCourt(tools)
  const [deck]=tools.b.root.userData.reflectionCovers
  const middle=site.world(44.75,0)
  assert.ok(Math.abs(deck.min.x-middle.x+35.925)<1e-6)
  assert.ok(Math.abs(deck.max.z-middle.z-10.72)<1e-6)
  assert.ok(Math.abs(deck.min.y-middle.y-7.712)<1e-6)
  const shadow=tools.b.parts.get('canopyShade').p
  assert.ok(shadow.length>48)
  // Skip the roof's ground quad. The rest must sit on the island caps.
  for(let j=12;j<shadow.length;j+=3){
    assert.ok(shadow[j+1]>.395&&shadow[j+1]<.41)
    assert.ok(islands.some(x=>Math.abs(x-shadow[j])<1.145))
  }
  for(const [i,x] of channels.entries()){
    const row=leads.filter(q=>Math.abs(q.x-x)<1.5)
    assert.equal(row.length,3)
    assert.ok(row.some(q=>q.d>3)&&row.some(q=>q.d< -4))
    assert.ok(row.every(q=>q.u>x-2.1&&q.u<x-2))
    assert.ok(posts.some(([l,r])=>l>islands[i+5]-1.14&&r<islands[i+5]+1.14))
  }
})

test('两排充电雨棚和地面充电机编号一致，灯色与实际接线车辆对应',t=>{
  canvas(t)
  const site=net.express.sites.find(s=>s.kind==='service')
  const tools=stopModel({...site,levelCourt:true},{})
  serviceGraphics(tools)
  tools.parked=site.sim.parked
  tools.reading=()=>{}
  const {number,box}=tools,ids=new Map(),lights=new Map()
  tools.number=(i,x,y,d,...args)=>{
    if(!ids.has(d))ids.set(d,[])
    ids.get(d).push([i,y>3.5])
    number(i,x,y,d,...args)
  }
  tools.box=(x,y,d,w,h,l,tint,mat)=>{
    if(mat==='canopyLight'&&y>3.7)lights.set(d,tint)
    box(x,y,d,w,h,l,tint,mat)
  }
  for(const mid of chargers)charging(tools,mid)
  const roofs=tools.b.root.userData.reflectionCovers
  assert.equal(roofs.length,chargers.length)
  for(const [i,d] of chargers.entries()){
    const {min,max}=roofs[i],p=site.world(43.2,d)
    assert.ok(Math.abs(min.x+max.x-2*p.x)<1e-6&&Math.abs(min.z+max.z-2*p.z)<1e-6)
    assert.ok(Math.abs(min.y-p.y-3.691)<1e-6)
    assert.ok(Math.abs((max.x-min.x)*(max.z-min.z)-6.416*17.24)<1e-6)
  }
  for(const [row,mid] of chargers.entries())for(let j=-2;j<=2;j++){
    const d=mid+j*3.28
    const id=row*5+j+2
    assert.deepEqual(ids.get(d),[[id,false],[id,false],[id,true]])
    for(const k of [-1,1])assert.equal(lights.get(d+k*.631),occupiedSocket(j)?0x53e69b:0x68b1e8)
  }
})
