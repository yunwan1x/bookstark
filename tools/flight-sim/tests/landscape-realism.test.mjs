import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {street} from '../src/render/terminal-curb.js'

function landscape(level,night=false){
  const root=new T.Group(),boxes=[],posts=[],tubes=[],facades=new T.Texture()
  street({T,root,night,trees:new T.Texture(),facades,box:(...a)=>boxes.push(a),
    post:(...a)=>posts.push(a),tube:(...a)=>tubes.push(a)},level)
  return {facades,boxes,posts,tubes,object:name=>root.getObjectByName(name)}
}
const day=landscape(1),upper=landscape(2),rain=landscape(2,true)
const trunks=s=>s.posts.filter(a=>a[3]===.196)
const crowns=['Median','Median canopy']
function panels(scene){
  const mesh=scene.object('Landside facades')
  const {position:p,uv,color}=mesh.geometry.attributes
  return Array.from({length:p.count/4},(_,j)=>{
    const i=j*4
    return {x:p.getX(i),y:p.getY(i),d:-p.getZ(i),w:p.getX(i+1)-p.getX(i),
      depth:p.getZ(i)-p.getZ(i+1),h:p.getY(i+2)-p.getY(i),
      left:uv.getX(i),right:uv.getX(i+1),b:uv.getY(i),t:uv.getY(i+2),
      light:color.getX(i+2)}
  })
}
function matrix(mesh,i){
  const m=new T.Matrix4()
  mesh.getMatrixAt(i,m)
  return m
}

test('R31 both atlas crops exclude the stem and every trunk carries a fork',()=>{
  for(const scene of [day,upper]){
    for(const name of crowns){
      const uv=scene.object(name).geometry.attributes.uv
      const cx=name==='Median'?.25:.75
      for(let i=0;i<uv.count;i++){
        if(Math.abs(uv.getX(i)-cx)<.03)assert.ok(uv.getY(i)>.31)
        else assert.ok(uv.getY(i)>.11)
      }
    }
    assert.equal(trunks(scene).length,49)
    for(const [x,y,d,,h] of trunks(scene)){
      const limbs=scene.tubes.filter(([[u,,z]])=>x===u&&z===d)
      assert.equal(limbs.length,2)
      for(const [[,base],[,tip]] of limbs)assert.ok(base<y+h/2&&tip>y+h/2)
    }
  }
})

test('R32 curved crowns retain volume at grazing angles with shaded undersides',()=>{
  const points=[]
  for(const name of crowns){
    const mesh=day.object(name)
    const {position,color}=mesh.geometry.attributes
    assert.equal(mesh.material.vertexColors,true)
    assert.ok(color.getY(0)>color.getY(position.count-1)+.3)
    for(let i=0;i<position.count;i++)
      points.push(new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix(mesh,24)))
  }
  const height=matrix(day.object(crowns[0]),24).elements[5]
  for(let i=0;i<16;i++){
    const a=i*Math.PI/16
    const projected=points.map(p=>p.x*Math.cos(a)+p.z*Math.sin(a))
    assert.ok(Math.max(...projected)-Math.min(...projected)>.69*height)
  }
})

test('R33 alternate planting depths clear the parapet and both bridge shafts',()=>{
  const sites=trunks(day)
  for(const [i,[x,y,d]] of sites.entries()){
    const up=trunks(upper)[i]
    assert.ok(up[0]===x&&up[2]===d&&Math.abs(up[1]+5.6-y)<1e-5)
    if(i){
      const [u,,z]=sites[i-1]
      assert.ok(Math.hypot(x-u,d-z)>4.1&&Math.abs(d-z)>1.4)
    }
    for(const name of crowns){
      const mesh=day.object(name),p=mesh.geometry.attributes.position
      const m=matrix(mesh,i)
      for(let j=0;j<p.count;j++){
        const v=new T.Vector3().fromBufferAttribute(p,j).applyMatrix4(m)
        assert.ok(Math.abs(Math.abs(v.x)-63)>3.65&&v.z< -112&&v.z> -127)
      }
    }
  }
})

test('R34 shrub clusters start in the soil, vary in height and share one draw',()=>{
  for(const s of [day,upper]){
    const bed=s.object('Shrub beds'),soil=s.boxes.filter(a=>a[6]===0x413b30)
    assert.equal(soil.length,49)
    assert.ok(bed.isInstancedMesh&&bed.count===196)
    assert.equal(bed.material.map,s.object('Median').material.map)
    const h=[]
    for(let i=0;i<bed.count;i++){
      const m=matrix(bed,i).elements,[x,y,d,w,t,l]=soil[i>>2]
      assert.ok(Math.abs(m[12]-x)<w/2&&Math.abs(m[13]-y)<t/2&&Math.abs(m[14]+d)<l/2)
      h.push(m[5])
    }
    assert.ok(Math.min(...h)>.61&&Math.max(...h)-Math.min(...h)>1.3)
  }
})

test('R35 parking floors wrap onto both ends with inset, upright atlas crops',()=>{
  for(const s of [upper,rain]){
    assert.equal(s.object('Landside facades').material.map,s.facades)
    const returns=panels(s).filter(p=>Math.abs(p.depth)===19&&Math.min(p.d,p.d+p.depth)<160)
    for(const sign of [-1,1]){
      const walls=returns.filter(p=>Math.sign(p.depth)===sign)
      assert.equal(walls.length,14)
      assert.equal(new Set(walls.map(p=>p.x)).size,5)
      for(const p of walls)assert.ok(p.t<.5&&p.t>p.b&&p.b>0&&p.right<.5&&p.left>0)
    }
  }
})

test('Review R34 leaf materials have bound vertex colours with usable linear gain',()=>{
  for(const scene of [day,rain]){
    for(const name of [...crowns,'Shrub beds','Branch foliage']){
      const mesh=scene.object(name)
      const {position,color}=mesh.geometry.attributes
      assert.ok(mesh.material.vertexColors&&color&&color.count===position.count)
      assert.equal(mesh.instanceColor.count,mesh.count)
      for(const [i,channel] of ['getX','getY','getZ'].entries()){
        const min=attribute=>Math.min(...Array.from({length:attribute.count},(_,j)=>attribute[channel](j)))
        const gain=min(color)*min(mesh.instanceColor)*mesh.material.color.toArray()[i]
        assert.ok(gain>(scene===day?.31:.074),name+' '+gain)
      }
    }
  }
})

test('Review R31–32 outer leaf edges stay unfolded and every branch carries a spray',()=>{
  for(const name of crowns){
    const {position:p,uv}=day.object(name).geometry.attributes
    for(let j=1;j<p.count;j++)if(uv.getX(j)>uv.getX(j-1)){
      assert.ok(p.getX(j)>p.getX(j-1))
      assert.ok(Math.abs(p.getZ(j)-p.getZ(j-1))<.125)
    }
    assert.ok(uv.getY(p.count-1)<.15)
  }
  const tips=day.object('Branch foliage')
  let i=0
  for(const [x,y,d,,h] of trunks(day)){
    assert.ok(h>matrix(day.object('Median'),i/2).elements[5]*.41)
    for(const [,end] of day.tubes.filter(([[u,,z]])=>x===u&&z===d)){
      const m=matrix(tips,i++).elements
      assert.ok(Math.hypot(end[0]-m[12],end[1]-m[13],end[2]+m[14])<.0001)
    }
  }
  assert.equal(i,tips.count)
})

test('R36 garage photo bays fit each floor behind projecting rails and piers',()=>{
  const strips=panels(upper).filter(p=>p.t<.5&&p.right<.5&&p.w>0)
  const rails=upper.boxes.filter(a=>a[6]===0x59636a)
  assert.equal(rails.length,14)
  for(const [x,y,d,w] of rails){
    const row=strips.filter(p=>Math.abs(p.d-d-.426)<1e-4&&Math.abs(p.y+.895-y)<1e-4)
    assert.ok(row.length>1)
    assert.ok(Math.abs(row[0].x-x+w/2)<1e-4)
    assert.ok(Math.abs(row.reduce((sum,p)=>sum+p.w,0)-w)<1e-4)
    for(const p of row)assert.ok(Math.abs((p.right-p.left)*1536/126-p.w/3.45)<1e-4)
  }
  assert.equal(upper.boxes.filter(a=>a[5]===.236).length,40)
})

test('R37 hotel and office windows meet at corners and avoid the partial atlas row',()=>{
  const windows=panels(upper).filter(p=>p.b>.5&&p.d>160&&p.d<204)
  assert.equal(windows.length,20*(16+6+6))
  assert.equal(windows.filter(p=>p.left>.5).length,7*28)
  for(const p of windows){
    assert.ok(p.left>0&&p.right<1&&p.t<1&&p.b>.55)
    assert.ok(Math.abs(p.h-3.36)<1e-5)
    if(p.depth)assert.ok(Math.abs(Math.abs(p.depth)-19/6)<.0001)
    else assert.ok(Math.abs(p.w-3)<1e-5)
  }
  const front=windows.filter(p=>!p.depth&&p.d===163.5)
  for(const x of [49,97]){
    const returns=windows.filter(p=>p.x===x&&p.depth)
    assert.equal(returns.length,8*6)
    assert.ok(returns.every(p=>front.some(q=>q.y===p.y&&q.t===p.t)))
  }
})

test('R38 occupied rooms brighten their own curtains without lighting the frames',()=>{
  const rooms=s=>panels(s).filter(p=>p.b>.5&&p.d>160&&p.d<204&&p.h<3.3)
  assert.equal(rooms(upper).length,0)
  const lit=rooms(rain)
  assert.ok(lit.length>100&&lit.length<220)
  assert.ok(lit.some(p=>p.depth<0)&&lit.some(p=>p.depth>0))
  assert.ok(Math.max(...lit.map(p=>p.light))>30)
  const windows=panels(upper).filter(p=>p.b>.5&&p.d>160&&p.d<204)
  for(const p of lit)assert.ok(windows.some(q=>p.y>q.y&&p.y+p.h<q.y+q.h&&
    p.left>q.left&&p.right<q.right&&p.b>q.b&&p.t<q.t&&
    Math.hypot(p.x-q.x,p.d-q.d)<.5))
  assert.equal(rain.boxes.filter(a=>a[6]===0xff572e&&a[7]==='lit').length,6)
})

test('R39 service buildings and offices interrupt sightlines through the central garage gap',()=>{
  const beyond=panels(day).filter(p=>p.d>205&&p.w>0)
  assert.equal(new Set(beyond.map(p=>p.x)).size,28)
  const levels=new Set()
  for(const p of beyond)levels.add((p.y+p.h).toFixed(1))
  assert.ok(levels.size>6)
  // Camera at x=16.6 faces inland. Sample across the sky gap above the cab.
  for(let j=-10;j<=10;j++){
    const slope=j*.004
    const hits=beyond.filter(p=>{
      const x=16.6+(p.d-100.48)*slope
      return x>p.x&&x<p.x+p.w&&p.y<1.6&&p.y+p.h>1.6
    })
    assert.ok(hits.length>0)
  }
  const geo=rain.object('Landside facades').geometry
  assert.ok(geo.index.count/3<2500)
})

test('R40 covered walkway ends in a lobby and glazed bridge spans clear the express lane',()=>{
  for(const scene of [day,upper,rain]){
    const panelsNear=panels(scene).filter(p=>Math.min(p.d,p.d+p.depth)<125)
    for(const s of [-1,1]){
      const inside=panelsNear.filter(p=>Math.sign(p.x)===s&&Math.sign(p.depth)===-s)
      const bridge=inside.find(p=>Math.abs(p.depth)>24)
      assert.ok(bridge.y>5.6&&bridge.y+bridge.h<8.1)
      const lobby=inside.find(p=>Math.abs(p.x)>86)
      assert.ok(Math.max(lobby.d,lobby.d+lobby.depth)<103)
      for(const d of [96.5,99.5,102.5])assert.ok((lobby.d-d)*(lobby.d+lobby.depth-d)<0)
    }
    const trusses=scene.tubes.filter(a=>a[2]===.135)
    assert.equal(trusses.length,12)
    assert.ok(trusses.every(([[,y],[,top]])=>y>5.6&&top<8.1))
  }
})
