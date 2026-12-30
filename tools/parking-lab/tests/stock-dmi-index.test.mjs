import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){return next(s==='three'?vendor:s,c)}})
const T=await import('three')
const {exteriorBody}=await import('../src/vehicles/cars.js')
const {cnBody}=await import('../src/vehicles/cn-shell.js')
const {indexStockShell,mixesDmiHousingNormals,shareStockDmiShell,stockDmiShell}=await import('../src/vehicles/stock-dmi-index.js')
hook.deregister()
const car=fleet.find(c=>c.id==='sealdmi')
const bytes=g=>(g.index?.array.byteLength??0)+Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)
test('non-optical catalogue shells preserve every corner in driving and mirror geometry',()=>{
  for(const car of fleet.filter(c=>['et5','m03'].includes(c.id)))for(const noHousing of [false,true]){
    const spec={...car,noHousing},raw=cnBody(spec,car.tireRadius),packed=exteriorBody(spec).body
    assert.equal(packed.index.count,raw.attributes.position.count)
    assert.ok(bytes(packed)<bytes(raw))
    const expanded=packed.toNonIndexed()
    for(const [k,a] of Object.entries(raw.attributes)){
      const b=expanded.getAttribute(k)
      assert.equal(Buffer.compare(Buffer.from(a.array.buffer),Buffer.from(b.array.buffer)),0,car.id+' '+k)
    }
    assert.equal(exteriorBody({...spec,custom:true}).body.index,null)
  }
})

test('every triangle corner of each driving and occlusion Seal shell survives indexing byte for byte',t=>{
  for(const noHousing of [false,true])for(const separateFrontWipers of [false,true]){
    const spec={...car,noHousing,separateFrontWipers},original=cnBody(spec,car.tireRadius),packed=exteriorBody(spec).body
    const index=packed.index
    assert.ok(index.array instanceof Uint32Array);assert.equal(index.count,original.attributes.position.count)
    for(const [name,attr] of Object.entries(original.attributes)){
      const compact=packed.getAttribute(name)
      assert.equal(compact.itemSize,attr.itemSize);assert.equal(compact.normalized,attr.normalized)
      assert.equal(compact.array.constructor,attr.array.constructor)
      const expanded=new attr.array.constructor(index.count*attr.itemSize)
      // Read raw words (including signed zero); never round through a GL
      // normalized getter. Rebuild the submitted triangle stream in order.
      const ints=a=>new (a.BYTES_PER_ELEMENT===4?Uint32Array:Uint16Array)(a.buffer,a.byteOffset,a.length)
      const old=ints(attr.array),src=ints(compact.array),out=ints(expanded)
      for(let j=0;j<index.count;j++)for(let k=0;k<attr.itemSize;k++)out[j*attr.itemSize+k]=src[index.array[j]*attr.itemSize+k]
      assert.equal(Buffer.compare(Buffer.from(out.buffer),Buffer.from(old.buffer,old.byteOffset,old.byteLength)),0,name)
    }
    for(const g of [packed,original]){g.computeBoundingBox();g.computeBoundingSphere()}
    assert.deepEqual(packed.boundingBox,original.boundingBox);assert.deepEqual(packed.boundingSphere,original.boundingSphere)
    assert.deepEqual(packed.drawRange,original.drawRange);assert.deepEqual(packed.groups,original.groups)
    assert.ok(bytes(packed)<bytes(original)*.57)
    t.diagnostic(JSON.stringify({noHousing,separateFrontWipers,corners:index.count,vertices:packed.attributes.position.count,
      oldBytes:bytes(original),indexedBytes:bytes(packed)}))
  }
})
test('a custom shell, other fleet and passive showroom shell are not made stock driving meshes',()=>{
  for(const spec of [...fleet.filter(c=>c.id!=='sealdmi'),{...car,custom:true},{...car,l:car.l+.001}])assert.equal(stockDmiShell(spec),false)
  assert.equal(exteriorBody({...car,custom:true}).body.index,null)
  assert.equal(exteriorBody(car,{showroomMirrorShell:true}).body.index,null)
  assert.ok(exteriorBody(car).body.index,'custom dimensions/flags must not poison the stock cache')
})
test('no merging across normal, UV, shade, or one-bit float seam; an unknown corner attribute opts out',()=>{
  function fixture(){
    const g=new T.BufferGeometry(),p=new Float32Array(8*3),n=p.slice(),s=new Float32Array(8),u=new Uint16Array(16)
    p[2*3]=-0;n[3*3+2]=1;s[4]=3;u[5*2+1]=1
    new Uint32Array(p.buffer)[6*3]=1;u[7*2]=1
    g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3))
    g.setAttribute('surface',new T.BufferAttribute(s,1));g.setAttribute('uv',new T.BufferAttribute(u,2,true))
    return g
  }
  const body=indexStockShell(fixture())
  assert.deepEqual([...body.index.array],[0,0,1,2,3,4,5,6])
  assert.ok(Object.is(body.attributes.position.getX(1),-0))
  const extra=fixture();extra.setAttribute('customTint',new T.Float32BufferAttribute(new Float32Array(8),1))
  assert.equal(indexStockShell(extra).index,null)
})

test('only stock active driving bodies share all four attributes; indices and bounds stay independent',()=>{
  const d={...car,separateFrontWipers:true}, f=exteriorBody(d).body, s=exteriorBody({...d,noHousing:true}).body
  assert.equal(exteriorBody(d).body,f)
  assert.equal(exteriorBody({...d,noHousing:true}).body,s)
  assert.notEqual(f,s)
  assert.notEqual(f.index,s.index)
  for(const key of ['position','normal','surface','uv'])assert.equal(f.attributes[key],s.attributes[key])
  // The inner wheel wells and revised lower arms save 368 vertices.
  // Both complete streams and all raw attributes survive the round trip.
  assert.equal(f.attributes.position.count,127216)
  assert.equal(f.index.count,302136)
  assert.equal(s.index.count,291972)
  assert.equal(bytes(f)-f.index.array.byteLength,4070912)
  assert.equal(bytes(f)+s.index.array.byteLength,6447344)
  f.computeBoundingBox();s.computeBoundingBox()
  assert.equal(f.boundingBox.max.x,1.0805000066757202)
  assert.equal(s.boundingBox.max.x,.9576403498649597)
  assert.notEqual(exteriorBody(car).body.attributes.position,exteriorBody({...car,noHousing:true}).body.attributes.position)
  assert.notEqual(f,exteriorBody(d,{showroomMirrorShell:true}).body)
})
test('unexpected housing spans do not mutate or substitute the original unindexed geometry',()=>{
  const f=new T.BufferGeometry()
  f.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(36),3))
  for(const spans of [[],[[0,4],[6,9]],[[0,6],[3,9]],[[0,6],[6,21]]]){
    assert.equal(shareStockDmiShell(f,spans),null)
    assert.equal(f.index,null)
  }
})

test('a housing normal bucket touching a kept corner opts out of shared geometry',()=>{
  const spans=[[3,6],[9,12]]
  let keys=new Map([[3,'paint/0/0/0'],[10,'paint/0/0/0']])
  let joints=new Map([['paint/0/0/0',[{i:3},{i:10}]]])
  const keyAt=i=>keys.get(i)??null
  assert.equal(mixesDmiHousingNormals(spans,joints,keyAt),false)
  // The unchanged shade code could mix these normals (dot > .76).
  // Different normals/angle weights on that shared key must not be
  // allowed to pass through the full-shell attributes into the cutaway.
  keys.set(7,'paint/0/0/0')
  joints.set('paint/0/0/0',[
    {i:3,n:[1,0,0],weight:1},{i:7,n:[.8,.6,0],weight:.7},{i:10,n:[1,0,0],weight:.3}
  ])
  assert.equal(mixesDmiHousingNormals(spans,joints,keyAt),true)
})
