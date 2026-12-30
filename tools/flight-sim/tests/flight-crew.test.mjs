import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createSeatMotion} from '../src/sim/seat-motion.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {flightCrew} from './src/render/flight-crew.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'binary','.webp':'empty'}
})
const {T,flightCrew,dispose}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

// Inflate the real geometry, use the browser's texture API with decoding
// stubbed out. Check the atlas copies and the lifetime of each owned map.
function images(t,failAt=0){
  const old=globalThis.document,textures=[],released=[]
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  globalThis.document={createElement(type){
    assert.equal(type,'canvas')
    const canvas={draws:0}
    canvas.getContext=()=>({drawImage(src,...rect){
      const [x,y,w,h]=rect.slice(-4)
      assert.ok(w>0&&h>0&&x>=0&&y>=0&&x+w<=canvas.width&&y+h<=canvas.height)
      if(rect.length===8){
        const [x,y,w,h]=rect
        assert.ok(x>=0&&y>=0&&x+w<=src.width+.001&&y+h<=src.height+.001)
      }
      canvas.draws++
    }})
    return canvas
  }}
  let count=0
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async url=>{
    assert.match(url,/^blob:/)
    if(++count===failAt)throw new Error('decode interrupted')
    const size=(count-1)%3===0?1536:384
    const texture=new T.Texture({width:size,height:size})
    texture.addEventListener('dispose',()=>released.push(texture))
    textures.push(texture)
    return texture
  })
  return {textures,released}
}

const vec=(...p)=>new T.Vector3(...p)
const eye=(face,left)=>face.localToWorld(vec(0,left?1.75:1.756,left?.121:.098))
function hand(model,sign){
  const elbow=model.skeleton.getBoneByName('Elbow'+sign)
  const anchor=vec(),p=model.geometry.attributes.position
  let n=0
  for(let i=0;i<p.count;i++){
    if(sign*p.getX(i)<.229||Math.abs(p.getY(i)-.867)>.038)continue
    anchor.add(vec().fromBufferAttribute(p,i))
    n++
  }
  assert.ok(n>0)
  return anchor.divideScalar(n).applyMatrix4(model.skeleton.boneInverses[elbow.userData.index])
    .applyMatrix4(elbow.matrixWorld)
}

for(const wide of [false,true])test((wide?'A380':'747-8')+' seated crew use individual faces, a shared suit and live controls',async t=>{
  const {textures,released}=images(t)
  const {root,update}=await flightCrew(wide)
  root.updateMatrixWorld(true)
  const pilot=root.getObjectByName('Pilot flying'),monitor=root.getObjectByName('Pilot monitoring')
  assert.equal(root.children.length,2)
  assert.ok(pilot.isSkinnedMesh&&monitor.isSkinnedMesh)
  assert.equal(pilot.geometry,monitor.geometry)
  assert.equal(pilot.material,monitor.material)
  assert.notEqual(pilot.skeleton,monitor.skeleton)
  const crew=[pilot,monitor],heads=['man-in-business-suit','realistic-young-asian-man'].map(name=>root.getObjectByName(name))
  const geometry=new Set(),materials=new Set()
  let draws=0,triangles=0
  root.traverse(o=>{
    if(!o.isMesh)return
    geometry.add(o.geometry)
    materials.add(o.material)
    triangles+=o.geometry.index.count/3
    draws++
  })
  assert.equal(draws,6)
  assert.equal(geometry.size,5)
  assert.equal(materials.size,4)
  assert.ok(triangles>39000&&triangles<48000)
  assert.equal(textures.length,9)
  assert.ok(textures.reduce((s,m)=>s+m.image.width*m.image.height,0)<2000000)
  assert.equal(pilot.material.map.image.width,768)
  assert.notEqual(heads[0].material.map,heads[1].material.map)
  const rest=heads.map((h,i)=>eye(h,!i))
  for(const [i,body] of crew.entries()){
    const face=heads[i],phones=body.getObjectByName('Aviation headset')
    const head=body.skeleton.getBoneByName('Head')
    assert.equal(head,face.parent.parent)
    assert.equal(phones.parent,face.parent)
    assert.ok(!face.isSkinnedMesh&&!face.material.portraitMap)
    assert.ok(face.geometry.index.count/3>1500&&face.geometry.attributes.position.count<2000)
    assert.ok(face.material.map.image.draws>15)
    assert.equal(face.material.roughnessMap,face.material.metalnessMap)
    assert.ok(face.material.normalMap)
    const uv=face.geometry.attributes.uv
    assert.ok(uv.array.every(q=>q>=-1e-6&&q<=1.000001))
    body.geometry.computeBoundingBox()
    assert.ok(body.geometry.boundingBox.max.y<1.61)
    assert.ok(body.skeleton.getBoneByName('Thigh1').rotation.x< -1)
    assert.equal(body.position.x,(wide?.823:.846)*(i?1:-1))
    const back=wide?-2.104:-1.948
    assert.ok(rest[i].y>1.39&&rest[i].y<1.44)
    assert.ok(rest[i].z<back-.21&&rest[i].z>back-.34)
    const front=vec(0,0,1).transformDirection(face.matrixWorld)
    assert.ok(front.z<-.99)
    const bounds=new T.Box3().setFromObject(phones)
    assert.ok(bounds.min.x<body.position.x-.11&&bounds.max.x>body.position.x+.11)
    assert.ok(bounds.max.y>rest[i].y+.12&&bounds.max.y<1.65)
    assert.ok(bounds.min.z<rest[i].z&&bounds.max.z<back)
  }

  const parked=hand(monitor,1)
  for(const x of [-.28,0,.28]){
    const y=.22
    update({time:68,system:{yokeX:x,yokeY:y}})
    root.updateMatrixWorld(true)
    // Independent deck-parts hierarchy, using Three rotations here.
    const grip=wide?vec(-16,59,2):vec(-122,10,23)
    grip.applyEuler(new T.Euler(y*(wide?.39:-.13),0,-x*(wide?.34:.95)))
    if(wide)grip.add(vec(0,22,10)).multiplyScalar(.00142).add(vec(-1.232,.891,-2.607))
    else grip.add(vec(0,-9*y,24*y)).multiplyScalar(.00145).add(vec(-.846,.879,-2.554))
    assert.ok(hand(pilot,1).distanceTo(grip)<.003)
    assert.ok(hand(monitor,1).distanceTo(parked)<1e-7)
    assert.ok(eye(heads[0],true).distanceTo(rest[0])<1e-7)
  }
  const seatMotion={...createSeatMotion(),heave:-.018,nod:-.011,forward:.032,right:.019}
  const state={seatMotion,system:{yokeX:0,yokeY:0}}
  update(state)
  root.updateMatrixWorld(true)
  for(const [i,face] of heads.entries()){
    const displacement=eye(face,!i).sub(rest[i])
    assert.ok(displacement.y<-.018&&displacement.z<-.014&&displacement.x>.01)
  }
  update({...state,motion:'off',time:879})
  root.updateMatrixWorld(true)
  assert.ok(eye(heads[0],true).distanceTo(rest[0])<1e-7)
  let releasedGeo=0,releasedMat=0,releasedBones=0
  for(const obj of geometry)obj.addEventListener('dispose',()=>releasedGeo++)
  for(const obj of materials)obj.addEventListener('dispose',()=>releasedMat++)
  for(const {skeleton} of crew){
    skeleton.computeBoneTexture()
    skeleton.boneTexture.addEventListener('dispose',()=>releasedBones++)
  }
  dispose(root)
  assert.equal(releasedGeo,5)
  assert.equal(releasedMat,4)
  assert.equal(releasedBones,2)
  assert.equal(released.length,9)
  assert.equal(new Set(released).size,9)
})

test('interrupted portrait load releases the two completed scans',async t=>{
  const {released}=images(t,5)
  await assert.rejects(flightCrew(false),/decode interrupted/)
  assert.equal(new Set(released).size,6)
})
