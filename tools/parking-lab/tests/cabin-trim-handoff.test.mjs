import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {makeCabinTrimHandoff,parkingCabinTrimKey} from '../src/cockpit/cabin-trim-handoff.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){return next(s==='three'?vendor:s,c)}})
const T=await import('three')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {addTrim}=await import('../src/cockpit/cabin-detail.js')
const {rearOpening}=await import('../src/cockpit/rear-opening.js')
const {sideWidth,pillarDepth}=await import('../src/vehicles/front-shell.js')
hook.deregister()
const seal=fleet.find(c=>c.id==='sealdmi')
const stockOptions={hasMod:false,interior:true,dynamicWipers:true}

test('only same exact catalogue Seal for indoor dynamic parking can lend cabin trim',()=>{
  const key=parkingCabinTrimKey({kind:'normal'},seal,stockOptions)
  assert.ok(key)
  assert.equal(parkingCabinTrimKey({kind:'double'},seal,stockOptions),key)
  for(const layout of [{outdoor:1},{highway:1},{outdoorKind:'street'}])
    assert.equal(parkingCabinTrimKey(layout,seal,stockOptions),null)
  for(const mode of [{hasMod:true},{interior:false},{dynamicWipers:false}])
    assert.equal(parkingCabinTrimKey({},seal,{...stockOptions,...mode}),null)
  for(const car of [{...seal},{...seal,custom:true},{...seal,w:seal.w+.003},fleet[0]])
    assert.equal(parkingCabinTrimKey({},car,stockOptions),null)
})

test('cabin trim handoff consumes only the current owned geometry in the same generation',()=>{
  const geo=new T.BufferGeometry(),otherGeo=new T.BufferGeometry()
  const group={children:[{geometry:geo}]},other={children:[{geometry:otherGeo}]}
  const g1={},g2={}
  const slot=makeCabinTrimHandoff(),independent=makeCabinTrimHandoff()
  slot.remember(group,'a',g1)
  assert.equal(independent.take(group,'a',g1),null)
  assert.equal(slot.take(group,'a',g1),geo)
  assert.equal(slot.take(group,'a',g1),null,'not remembered again before successful load')
  for(const [node,key,gen] of [[other,'a',g1],[group,'b',g1],[group,'a',g2],[group,null,g1],[group,'a',null]]){
    slot.remember(group,'a',g1)
    assert.equal(slot.take(node,key,gen),null)
    assert.equal(slot.take(group,'a',g1),null,'an incompatible attempt cannot leave stale ownership')
  }
  slot.remember(group,'a',g1)
  slot.clear()
  assert.equal(slot.take(group,'a',g1),null,'context invalidates lending without disposing the live mesh')
})

const raw=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength)
test('textured trim shares only bit-identical corners, preserving all seams and triangle order',t=>{
  const bytes=g=>Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index?.array.byteLength??0)
  for(const car of [{...seal,separateFrontWipers:true},fleet[0]]){
    // The highway detail flag gives the untextured reference the same footwells.
    const reference=makeCabin(car,null,true),rendered=makeCabin(car,{interior:{width:1,height:1}})
    for(const name of ['', 'Passenger backrest']){
      const trim=cabin=>(name?cabin.getObjectByName(name):cabin.children[0]).geometry
      const original=trim(reference),packed=trim(rendered)
      assert.equal(original.index,null)
      assert.equal(packed.index.count,original.attributes.position.count)
      assert.ok(bytes(packed)<bytes(original))
      const expanded=packed.toNonIndexed()
      assert.deepEqual(Object.keys(expanded.attributes),Object.keys(original.attributes))
      for(const [key,a] of Object.entries(original.attributes)){
        const b=expanded.getAttribute(key)
        assert.equal(b.array.constructor,a.array.constructor)
        assert.equal(b.itemSize,a.itemSize)
        assert.equal(b.normalized,a.normalized)
        assert.equal(Buffer.compare(raw(a),raw(b)),0,car.id+' '+name+' '+key)
      }
      t.diagnostic([car.id,name||'main',bytes(original),bytes(packed)].join(' '))
    }
  }
})

test('borrowed main trim retains its original attributes and only the new cabin owns fresh surfaces',()=>{
  const spec={...seal,separateFrontWipers:true}
  const textures={interior:{width:1,height:1}}
  const a=makeCabin(spec,textures), b=makeCabin(spec,textures,false,a.children[0].geometry)
  const [trimOld]=a.children,[trimNew]=b.children
  assert.notEqual(a,b);assert.notEqual(trimOld,trimNew)
  assert.equal(trimOld.geometry,trimNew.geometry)
  assert.notEqual(trimOld.material,trimNew.material)
  assert.equal(trimNew.material,b.getObjectByName('Passenger backrest').material)
  assert.notEqual(b.getObjectByName('Bonnet').geometry,a.getObjectByName('Bonnet').geometry)
  assert.notEqual(b.getObjectByName('Passenger backrest').geometry,a.getObjectByName('Passenger backrest').geometry)
  assert.equal(typeof trimNew.userData.controlAt,'function')
  assert.notEqual(trimNew.userData.controlAt,trimOld.userData.controlAt)
  for(const name of ['Passenger backrest','Bonnet']){
    const x=a.getObjectByName(name).geometry,y=b.getObjectByName(name).geometry
    assert.deepEqual(Object.keys(y.attributes),Object.keys(x.attributes))
    for(const k of Object.keys(x.attributes))assert.equal(Buffer.compare(raw(x.attributes[k]),raw(y.attributes[k])),0,name+': '+k)
    if(x.index)assert.equal(Buffer.compare(raw(x.index),raw(y.index)),0,name+': index')
  }
  // Use the local centers of the same controls the production trim builds.
  // Their tolerance is a few millimetres; a coarse spatial grid misses them.
  const {rear,crown}=rearOpening(spec),{h,l}=spec
  const hits=new Set()
  addTrim({car:spec,base:.61*h,back:.354*l,crown,shoulder:.046*l,
    width:y=>sideWidth(spec,y),fw:-.192*l,ft:pillarDepth(spec,crown),rear,quad(){},
    zone(id,map,x,y,w,h,d){
      const p=new T.Vector3(...map(x,y,d))
      const old=trimOld.userData.controlAt(p),next=trimNew.userData.controlAt(p)
      if(old)hits.add(old.id)
      assert.deepEqual(next,old,id)
    }})
  assert.ok(hits.has('mirrorPad'),[...hits].join(', '))
  assert.ok(hits.size>=4,[...hits].join(', '))
  assert.equal(trimNew.userData.controlAt(new T.Vector3(0,0,0)),null)
})
