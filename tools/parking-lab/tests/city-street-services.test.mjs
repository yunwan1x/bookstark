import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {pose} from '../src/scenes/city/route.js'
import {footway} from '../src/scenes/city/cycleway.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Batch}=await import('../src/scenes/city/geom.js')
const {foodPickups,streetLot}=await import('../src/scenes/city/building-plan.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
hooks.deregister()

// Measure the actual rendered surfaces in the frame of the lot, so that
// even a horizontal arm spanning both sides of an opening is caught.
function surfaces(site){
  const batch=new Batch({}),faces=[]
  address(batch,site)
  const mid=pose(site.s,site.setback),c=Math.cos(mid.yaw),s=Math.sin(mid.yaw)
  for(const [name,{p}] of batch.parts){
    for(let i=0;i<p.length;i+=12){
      const u=[],h=[],d=[]
      for(let j=i;j<i+12;j+=3){
        const x=p[j]-mid.x,z=p[j+2]-mid.z
        u.push(z*c-x*s);d.push(x*c+z*s);h.push(p[j+1]-mid.y)
      }
      faces.push({name,left:Math.min(...u),right:Math.max(...u),low:Math.min(...h),
        high:Math.max(...h),near:Math.min(...d),far:Math.max(...d)})
    }
  }
  return faces
}

test('the raised residential barriers and school gate leave their passages clear',()=>{
  for(const [s,radius,height,reach] of [[5850,2.8,2.5,11],[756,1.2,2.1,4]]){
    const faces=surfaces(streetLot(s,1))
    const across=faces.filter(f=>f.left<radius&&f.right>-radius&&f.near<reach)
    assert.ok(across.some(f=>f.name==='slab'&&Math.abs(f.high-.16)<.001))
    assert.deepEqual(across.filter(f=>f.high>.17&&f.low<height),[])
    if(s===5850)assert.equal(faces.filter(f=>f.name==='fascia'&&f.high-f.low>3).length,2)
  }
})

test('school entrance has its own glazing, handles and bulletin behind the gates',()=>{
  const faces=surfaces(streetLot(756,1))
  assert.ok(!faces.some(f=>f.name==='shop'))
  const door=faces.find(f=>f.name==='towers'&&f.low<.25&&f.high>2.5)
  assert.ok(door&&door.near>5&&door.left< -3&&door.right>3)
  const inside=faces.filter(f=>f.near>5&&f.far<door.near)
  assert.ok(inside.some(f=>f.name==='fascia'&&f.low>1&&f.high<2.2))
  for(const side of [-1,1])assert.ok(inside.some(f=>f.name==='trim'&&f.low<1&&f.high>1.55&&
    side*f.left>.6&&side*f.left<1.4&&f.right-f.left<.05))
})

test('a rider waiting at each restaurant faces its shelf, including on the bend',()=>{
  assert.ok(foodPickups.length>=3)
  for(const {shop,side,s,x} of foodPickups){
    const site=streetLot(shop,side),mid=pose(shop,site.setback),spot=pose(s,x)
    const dx=spot.x-mid.x,dz=spot.z-mid.z
    const u=dz*Math.cos(mid.yaw)-dx*Math.sin(mid.yaw)
    const d=dx*Math.cos(mid.yaw)+dz*Math.sin(mid.yaw)
    const faces=surfaces(site)
    const sign=faces.find(f=>f.name==='fascia'&&f.high<2)
    assert.ok(sign&&Math.abs((sign.left+sign.right)/2-u)<.005)
    assert.ok(sign.near-d>.35&&sign.near-d<.6)
    assert.ok(x-footway(s,side)>3)
    assert.deepEqual(faces.filter(f=>f.left<u+.3&&f.right>u-.3&&f.near<d+.3&&f.low<2&&f.high>.17),[])
  }
})

test('paving reaches the stepped school wall and taxi bay shopfronts',()=>{
  for(const s of [702,720,738,756,6210,6228,6246,6264]){
    const site=streetLot(s,1)
    const paving=surfaces(site).filter(f=>f.name==='pave')
    for(let k=-8.5;k<9;k++){
      const edge=footway(s+k,1)+5.78-site.setback
      const threshold=site.plan.form==='school'?0:site.front-site.setback-.7
      if(edge>threshold)continue
      const spans=paving.filter(f=>f.left< -k&&f.right> -k).sort((a,b)=>a.near-b.near)
      let end=edge
      for(const face of spans)if(face.near<=end+.01)end=Math.max(end,face.far)
      assert.ok(end>=threshold,'gap at '+(s+k))
    }
  }
})

test('the rendered entrance opens before the nose moves and closes only after the rear wheels clear',async()=>{
  const {start}=await import('../src/scenes/city/drive.js')
  const {updateResident,gateLift}=await import('../src/scenes/city/street-traffic.js')
  const site=streetLot(5850,1),batch=new Batch(new Proxy({},{get:()=>({})}))
  address(batch,site)
  const fascia=batch.parts.get('fascia').p,origin=pose(site.s).y
  const tips=[]
  for(let i=0;i<fascia.length;i+=12){
    if(fascia[i+4]-fascia[i+1]>3)tips.push(i+4)
  }
  assert.equal(tips.length,2)
  for(const _ of batch.bake()){}
  const position=batch.root.getObjectByName('fascia').geometry.attributes.position
  const q=Object.assign(start(),{s:5776})
  const draw=()=>{for(const fn of batch.live)fn(q)}
  draw()
  for(const i of tips)assert.ok(Math.abs(position.array[i]-origin-1.04)<.001)
  let raised=false,closed=false
  for(let i=0;i<840;i++){
    q.t+=1/60
    updateResident(q,1/60)
    draw()
    const open=gateLift(q)
    if(q.resident.v>.02&&q.resident.x>5.41)assert.equal(open,1)
    if(open===1){
      raised=true
      for(const k of tips)assert.ok(position.array[k]>origin+4.35)
    }
    if(raised&&open===0)closed=true
  }
  assert.ok(raised&&closed)
  q.t=q.starts.resident+1.63
  draw()
  for(const i of tips)assert.ok(position.array[i]>origin+4.35)
  batch.dispose()
})
