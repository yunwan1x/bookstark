import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {street} from '../src/render/terminal-curb.js'
function make(level,night=false,root=new T.Group()){
  const b=[],p=[],t=[]
  street({T,root,night,box:(...a)=>b.push(a),post:(...a)=>p.push(a),tube:(...a)=>t.push(a)},level)
  return {root,b,p,t}
}
const one=make(1),two=make(2)
test('R31 aggregate, tire grooves, exact lane datum',()=>{
  for(const [scene,y] of [[one,.0186],[two,-.0039]]){
    const a=scene.root.getObjectByName('Asphalt')
    assert.equal(a.position.y,y)
    assert.equal(a.material.map.generateMipmaps,true)
    assert.ok(new Set(a.material.map.image.data).size>50)
    const colors=a.geometry.attributes.color
    assert.ok(colors.getX(109*12+54)<colors.getX(109*18+54))
  }
  make(1,false,null)
})

test('R32 12 narrow drains per level outside parking and warning bands',()=>{
  for(const {b} of [one,two]){
    const slots=b.filter(a=>a[3]===.02&&a[5]===.202)
    assert.equal(slots.length,156)
    assert.ok(slots.every(a=>a[2]-.101>103&&a[2]+.101<103.52))
  }
})

test('R33 road edge reflectors, bollard flanges and upper tread ribs',()=>{
  for(const {b} of [one,two]){
    const reflectors=b.filter(a=>a[3]===.257)
    assert.equal(reflectors.length,17)
    assert.ok(reflectors.every(a=>a[2]>110.65))
  }
  assert.equal(one.p.filter(a=>a[3]===.275).length,20)
  assert.equal(two.b.filter(a=>a[5]===.021).length,2)
})

test('R34 lane arrowheads point towards +u clear of the zebra crossing',()=>{
  for(const {root} of [one,two]){
    const lane=root.getObjectByName('Through lane')
    const p=lane.geometry.attributes.position
    assert.ok(Array.from({length:p.count},(_,i)=>[p.getX(i),p.getZ(i)]).some(([x,z])=>x>1.65&&Math.abs(z)<.001))
    for(let i=0;i<lane.count;i++){
      const m=new T.Matrix4()
      lane.getMatrixAt(i,m)
      assert.ok(Math.abs(m.elements[12])>4)
      assert.equal(m.elements[14],-109)
    }
  }
})

test('R35 Arrivals excludes sky above lighting rails and keeps the lanes clear',()=>{
  assert.ok(one.b.some(a=>a[1]===5.361&&a[3]===108&&a[5]===15.6))
  assert.equal(one.b.filter(a=>a[1]===4.987).length,54)
  assert.ok(one.p.filter(a=>a[3]===.545).every(a=>a[2]-a[3]/2>110.9))
  assert.ok(!two.b.some(a=>a[1]===5.361))
  assert.equal(make(1,false,null).b.length,0)
})

test('R36 upper skylights have 55 transverse glazing bars each and ten fork collars',()=>{
  for(const d of [99.69,103.638])assert.equal(two.b.filter(a=>a[2]===d&&a[1]===5.429).length,55)
  assert.deepEqual(two.p.filter(a=>a[1]===3.783).map(a=>a[0]),[-48,-40,-24,-16,-8,8,16,24,40,48])
  assert.equal(one.b.filter(a=>a[1]===5.429).length,0)
})

test('R37 mast positions outside lane, warmer night pool under each lamp',()=>{
  assert.equal(two.p.filter(a=>a[1]===3.65&&a[2]>111).length,7)
  for(const [day,n] of [[one,1],[two,2]]){
    const index=15*109+54
    const read=s=>s.root.getObjectByName('Asphalt').geometry.attributes.color
    const night=read(make(n,true))
    assert.ok(night.getX(index)>read(day).getX(index)+.4)
    assert.ok(night.getX(index)>night.getZ(index))
  }
})

test('R38 planted median rests on the same world grade, beyond both roads',()=>{
  for(const [scene,dy] of [[one,0],[two,5.6]]){
    const trees=scene.root.getObjectByName('Median')
    assert.equal(trees.count,49)
    assert.equal(scene.root.getObjectByName('Median canopy').count,49)
    assert.ok(trees.material.alphaTest>.4)
    assert.ok(trees.geometry.attributes.position.count>10)
    const trunks=scene.p.filter(a=>a[3]===.196)
    assert.equal(trunks.length,49)
    for(const [,y,d,,h] of trunks){
      assert.ok(d>=115)
      assert.ok(Math.abs(y-h*.5+dy+.04)<1e-5)
    }
  }
})

test('R39 parking and hotel profiles vary in depth and elevation with night windows',()=>{
  for(const s of [one,two]){
    const buildings=s.b.filter(a=>a[7]==='glazing'&&a[2]>128)
    assert.equal(buildings.length,8)
    assert.equal(new Set(buildings.map(a=>a[2])).size,8)
    assert.ok(new Set(buildings.map(a=>a[4])).size>=5)
  }
  assert.ok(make(2,true).b.some(a=>a[7]==='lit'&&a[2]>160))
  assert.ok(!two.b.some(a=>a[7]==='lit'&&a[2]>160))
})

test('R40 recessed portals occlude a nearby view while preserving the entire traffic envelope',()=>{
  for(const s of [one,two]){
    const dividers=s.b.filter(a=>a[2]===106.966)
    assert.equal(dividers.length,2)
    for(const [x,y,d,w,h,l] of dividers){
      const crossing=53+(80-53)*(d-102.72)/(109-102.72)
      assert.ok(Math.abs(Math.abs(x)-crossing)<w/2)
      assert.ok(y+h/2>4.5&&d+l/2<107.2)
    }
    for(const [x,y,d,w,h,l] of s.b){
      if(Math.abs(x)-w/2<86&&d+l/2>107.2&&d-l/2<110.6&&y+h/2>.1)assert.ok(y-h/2>4)
    }
  }
})
