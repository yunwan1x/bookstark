import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets,lampType,postedSpeeds} from '../src/scenes/free/streets.js'
import {busStation,schoolGate,villageGate,buildCrossings} from '../src/scenes/free/traffic-path.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {StreetBatch:Batch}=await import('../src/scenes/free/finishes.js')
const {guideUV,streetLamp}=await import('../src/scenes/free/roadside.js')
const {treeShadow}=await import('../src/scenes/free/pavement.js')
const {MeshBasicMaterial,DoubleSide,Vector3,Raycaster,Group}=await import('three')
const {buildSlice}=await import('../src/scenes/free/street-model.js')
const {horizon}=await import('../src/scenes/free/express-terrain.js')
hooks.deregister()
const net=configureStreets(makeNetwork(addExpress),33)
const lights=buildCrossings(net)
const material=new MeshBasicMaterial({side:DoubleSide})
const library=new Proxy({},{get:()=>material})

test('每个限速牌与所在道路一致，预告牌和摄像机只设在相应行进方向',t=>{
  const seen=new Set(),notices=[0,0,0,0]
  let cameras=0
  for(const r of net.roads)for(const {s,side,lamp,p} of r.furniture||[]){
    if(!lamp)continue
    const option=lampType(r,s,side)
    if(!option)continue
    const {speed,notice,camera}=option
    assert.ok(!r.oneWay||side===1)
    if(speed!==undefined){
      seen.add(postedSpeeds[speed])
      assert.equal(postedSpeeds[speed],r.limit)
    }
    if(notice!==undefined){
      notices[notice]++
      if(notice<3){
        const zebra=notice===1&&r.zebra
        if(zebra)assert.ok(r.id==='mall'||r.id==='quay')
        else assert.equal(r.id,notice===1?'village':'school')
        const ahead=((zebra?zebra.s:[schoolGate,villageGate,busStation][notice])-s)*side
        assert.ok(ahead>0&&ahead<100)
        if(zebra)assert.ok(ahead>24&&ahead<=64)
        if(notice===2)assert.equal(side,1)
      }
    }
    if(camera||notice===3){
      assert.ok(lights.some(k=>k.road===r&&k.stopBars.some(bar=>{
        const ahead=side*(bar.s-s)
        return bar.dir===side&&ahead>0&&ahead<105
      })),r.id+' '+s+' '+side)
      if(camera)cameras++
    }
    const b=new Batch(library)
    streetLamp(b,p,side,r,s)
    for(const part of b.parts.values()){
      const a=part.p
      for(let i=0;i<a.length;i+=3){
        const x=side*((a[i]-p.x)*Math.cos(p.yaw)+(a[i+2]-p.z)*Math.sin(p.yaw))
        if(x<-.37)assert.ok(a[i+1]-p.y>5,'overhead clearance '+r.id+' '+s)
      }
    }
    if(camera)continue
    const board=b.parts.get('signs')
    if(notice!==undefined)assert.deepEqual(board.uv,guideUV(44+notice))
    assert.ok(board.uv.every(t=>t>0&&t<1))
    for(const tree of r.furniture.filter(f=>!f.lamp&&f.side===side)){
      const d=side*(s-tree.s)
      assert.ok(d<=-4||d>=17)
    }
  }
  assert.deepEqual(seen,new Set(postedSpeeds))
  assert.deepEqual(notices.slice(0,3),[2,5,1])
  assert.ok(notices[3]>0&&cameras>2)
  t.diagnostic(notices.join('/')+' warnings, '+cameras+' camera arms')
})

test('学校与公交站预告牌两侧文字均避开树冠和其他路牌',t=>{
  const r=net.get('school')
  let rays=0
  for(const [s,side] of [[150,1],[310,-1],[470,1]]){
    const {p}=r.furniture.find(f=>f.lamp&&f.s===s&&f.side===side)
    const a=s-55,z=s+55
    const b=buildSlice(library,r,{a,z,segments:r.stretches.filter(o=>o.m>=a&&o.m<z)})
    const sign=b.root.getObjectByName('signs')
    b.root.updateMatrixWorld()
    for(const distance of [17,24,36,45])for(const height of [1.18,2.14]){
      const q=r.pose(s-side*distance,side*5.56)
      const eye=new Vector3(q.x,q.y+height,q.z)
      for(const w of [.47,1.85,3.22])for(const y of [5.66,6.84]){
        const target=new Vector3(p.x-side*w,p.y+y,p.z+.067*side)
        const v=target.sub(eye),d=v.length()
        const [hit]=new Raycaster(eye,v.normalize(),0,d+.04).intersectObjects(b.root.children)
        assert.equal(hit?.object.name,sign.name,[s,distance,w,y,hit?.object.name].join(' '))
        assert.ok(Math.abs(hit.distance-d)<.02)
        rays++
      }
    }
    b.dispose()
  }
  t.diagnostic(rays+' unobstructed rays')
})

test('相邻指路牌前的限速标志从轿车和公交驾驶位均可见',()=>{
  let count=0
  for(const r of net.roads)for(const {s,side,lamp,p} of r.furniture||[]){
    if(!lamp||!lampType(r,s,side)?.overhead)continue
    const a=s-30,z=s+12
    const b=buildSlice(library,r,{a,z,segments:r.stretches.filter(o=>o.m>=a&&o.m<z)})
    b.root.updateMatrixWorld()
    const board=new Batch(library)
    streetLamp(board,p,side,r,s)
    const plane=board.parts.get('signs').p
    const centre=new Vector3().fromArray(plane).lerp(new Vector3().fromArray(plane,6),.5)
    for(const d of [17,25])for(const h of [1.18,2.14]){
      const q=r.pose(s-side*d,side*r.width*.25)
      const eye=new Vector3(q.x,q.y+h,q.z)
      for(const x of [-.25,0,.25])for(const y of [-.19,0,.19]){
        const target=centre.clone().add(new Vector3(x*Math.cos(p.yaw),y,x*Math.sin(p.yaw)))
        const dir=target.sub(eye),distance=dir.length()
        const [hit]=new Raycaster(eye,dir.normalize(),0,distance+.02).intersectObject(b.root)
        assert.equal(hit?.object.name,'signs',r.id)
        assert.ok(Math.abs(hit.distance-distance)<.01,r.id)
      }
    }
    b.dispose()
    count++
  }
  assert.equal(count,2)
})

test('路缘距离跟随停车凹湾渐变，交叉口保留零值，首尾不串到其它路面',()=>{
  const road=new MeshBasicMaterial()
  road.userData.gutter=true
  const b=new Batch({road})
  b.strip('road',10,11,-4,4)
  b.strip('road',11,13,-4,s=>4+(s-11),0,0xffffff,1,5.2,true)
  b.strip('road',13,14,-4,6)
  for(const _ of b.bake()){}
  const {roadSides,position}=b.root.children[0].geometry.attributes
  assert.equal(roadSides.count,position.count)
  assert.deepEqual([...roadSides.array],[...Array(8).fill(0),0,8,8,0,9,0,0,9,0,9,9,0,10,0,0,10,...Array(8).fill(0)])
  b.dispose();road.dispose()
})

test('行道树投影跟随太阳方向，路缘两侧的纹理连续且不溢入接触阴影图',()=>{
  const b=new Batch(library),r=net.get('school')
  treeShadow(b,r,387,1)
  const {p,uv}=b.parts.get('contact')
  assert.equal(p.length,24)
  assert.equal(uv[2],uv[8])
  assert.equal(uv[4],uv[14])
  for(let i=0;i<uv.length;i+=2)assert.ok(uv[i]>1&&uv[i]<2)
  assert.ok(p[0]<r.pose(387,1).x)
  assert.equal(p[1],.029)
  assert.equal(p[13],.141)
})

test('双桥路两处河面在地形上方，桥下贯通、远岸收进河堤下方',t=>{
  const root=new Group(),terrain=horizon(root,{}),road=net.get('bridge')
  t.after(()=>terrain.dispose())
  const earth=root.getObjectByName('北岭河谷'),down=new Vector3(0,-1,0)
  for(const mid of [334,788]){
    const a=mid-138,z=mid+138
    const b=buildSlice(library,road,{a,z,segments:road.stretches.filter(o=>o.m>=a&&o.m<z)})
    t.after(()=>b.dispose())
    b.root.updateMatrixWorld()
    const water=b.root.getObjectByName('water')
    for(const dir of [-1,1])for(const offset of [-118,-59,0,64,117]){
      const along=mid+offset,edge=72+6*Math.cos(offset*.031)
      const ray=d=>{
        const p=road.pose(along,dir*d)
        return new Raycaster(new Vector3(p.x,6,p.z),down)
      }
      for(const d of [.04,2,8,31,edge-1]){
        const [hit]=ray(d).intersectObjects([earth,water])
        assert.equal(hit?.object.name,'water',[mid,dir,offset,d].join(' '))
        assert.ok(hit.point.y<0)
      }
      const [bank]=ray(edge+1).intersectObjects([earth,...b.root.children])
      assert.ok(bank.point.y>0)
      assert.equal(ray(edge+37).intersectObject(water).length,0)
    }
  }
})

test('每排车位渲染首尾实线及每条共边，末位之外不会画出无编号空位',()=>{
  for(const r of net.roads.filter(r=>r.lot)){
    const spaces=r.parking
    assert.equal(r.parkingLines.length,spaces.length+1)
    const {side,s:first}=spaces[0]
    const edges=Array.from({length:spaces.length+1},(_,i)=>first+(i-.5)*r.pitch)
    const [begin,end]=r.bays[0]
    // Force a tile boundary to coincide with a shared line.
    const marks=[begin,edges[11],edges[20]+.65,end],paint=[]
    const slices=[]
    for(let i=1;i<marks.length;i++){
      const a=marks[i-1],z=marks[i]
      const b=buildSlice(library,r,{a,z,segments:r.stretches.filter(o=>o.m>=a&&o.m<z)})
      b.root.updateMatrixWorld()
      slices.push(b)
      paint.push(b.root.getObjectByName('paint'))
    }
    for(const d of [first-1.5*r.pitch,...edges,edges.at(-1)+r.pitch]){
      const q=r.pose(d,side*6.5)
      const ray=new Raycaster(new Vector3(q.x,1,q.z),new Vector3(0,-1,0))
      const hits=ray.intersectObjects(paint).filter(o=>o.point.y>.022&&o.point.y<.024)
      assert.equal(new Set(hits.map(o=>o.object)).size,Number(edges.includes(d)),r.id+' '+d)
    }
    slices.forEach(b=>b.dispose())
  }
})
