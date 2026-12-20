import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const T=await import('three')
const {makeStaticSunCache,registerStreetCanopy}=await import('../src/rendering/static-sun-shadow.js')
hook.deregister()
function fixture(){
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(),sun=new T.DirectionalLight()
  const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  const parent=new T.Group();parent.add(mesh)
  sun.castShadow=mesh.castShadow=true
  sun.shadow.map=new T.WebGLRenderTarget(2048,2048)
  scene.add(sun,parent)
  const cache=makeStaticSunCache()
  const renderer={shadowMap:{enabled:true,type:T.PCFShadowMap,autoUpdate:false}}
  const needs=()=>cache.needs(renderer,scene,eye,sun)
  return {cache,eye,scene,mesh,parent,sun,needs,renderer}
}
test('sun map reuse survives a head turn, not a displaced/hidden/replaced caster or shadow/light change',()=>{
  const f=fixture(),{needs,eye,parent,mesh,sun}=f
  const stable=()=>{assert.equal(needs(),true);assert.equal(needs(),false)}
  stable();eye.rotateY(.3);eye.updateMatrixWorld();assert.equal(needs(),false)
  parent.position.x+=.001;stable()
  mesh.visible=false;stable();mesh.visible=true;stable()
  mesh.geometry.attributes.position.needsUpdate=true;stable()
  mesh.geometry.drawRange.count=3;stable()
  mesh.material.side=T.DoubleSide;stable()
  sun.position.x+=.002;stable()
  sun.target.position.set(0,.2,0);sun.target.updateMatrixWorld();stable()
  sun.shadow.camera.zoom=1.3;sun.shadow.camera.updateProjectionMatrix();stable()
  sun.shadow.map.dispose();stable()
  f.cache.reset();stable()
  f.renderer.shadowMap.needsUpdate=true;assert.equal(needs(),true)
  f.renderer.shadowMap.needsUpdate=false;assert.equal(needs(),false)
})
test('sun scissor restores old and new vehicle pixels without touching the projection or a later full redraw',()=>{
  const {needs,cache,scene,parent,sun,mesh}=fixture()
  const fixed=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  fixed.castShadow=true;scene.add(fixed)
  sun.position.set(0,0,10);scene.updateMatrixWorld();sun.shadow.updateMatrices(sun)
  const rt=sun.shadow.map,rect=rt.scissor.clone(),projection=sun.shadow.camera.projectionMatrix.clone()
  cache.track(parent)
  const full=()=>{
    assert.equal(needs(),true);assert.equal(rt.scissorTest,false)
    cache.end();assert.equal(needs(),false)
  }
  full()
  parent.position.x=2
  assert.equal(needs(),true)
  const {x,y,z:w,w:h}=rt.scissor
  assert.equal(rt.scissorTest,true)
  assert.ok(x<.45*rt.width&&x+w>.75*rt.width)
  assert.ok(y<.45*rt.height&&y+h>.55*rt.height)
  assert.ok(w*h<rt.width*rt.height*.1)
  assert.ok(projection.equals(sun.shadow.camera.projectionMatrix))
  cache.end()
  assert.equal(rt.scissorTest,false)
  assert.ok(rt.scissor.equals(rect))
  assert.equal(needs(),false)
  // A moving blade edits its buffer in place, without a matrix change.
  const vertices=mesh.geometry.attributes.position
  vertices.setX(0,-5);vertices.needsUpdate=true
  assert.equal(needs(),true)
  assert.ok(rt.scissorTest&&rt.scissor.x<rt.width*.2)
  cache.end()
  fixed.position.y+=.3;parent.position.x=1;full()
  sun.position.y=.1;full()
  mesh.visible=false;full()
  mesh.visible=true;full()
  rt.dispose();full()
  rt.scissorTest=true
  assert.equal(needs(),true)
  cache.end()
  assert.equal(rt.scissorTest,true,'leave an externally owned scissor untouched')
})
test('partial sun pass drops only distant caster draws, including restoration after an interrupted colour pass',()=>{
  const {needs,cache,scene,parent,sun}=fixture()
  const add=x=>{
    const o=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
    o.castShadow=true;o.position.x=x;scene.add(o);return o
  }
  const old=add(-2),next=add(2),far=add(4),overlap=add(3)
  parent.position.x=-2
  sun.position.set(0,0,10);scene.updateMatrixWorld();sun.shadow.updateMatrices(sun)
  cache.track(parent)
  assert.ok(needs());cache.end()
  parent.position.x=2
  try{
    assert.ok(needs())
    assert.ok(sun.shadow.map.scissorTest)
    assert.ok(old.castShadow&&next.castShadow&&overlap.castShadow)
    assert.ok(far.visible&&!far.castShadow)
    cache.reset()
  }finally{cache.end()}
  assert.ok(far.castShadow)
  assert.ok(needs());cache.end()
  assert.equal(needs(),false)
  far.position.x=0;parent.position.x=1
  assert.ok(needs());assert.equal(sun.shadow.map.scissorTest,false)
  assert.ok(far.castShadow)
})
test('dynamic light, shader depth, skinned/animated or unknown alpha caster stays on native path',()=>{
  const f=fixture(),{needs,mesh,scene}=f
  const fresh=()=>{assert.equal(needs(),true);assert.equal(needs(),true)}
  mesh.customDepthMaterial=new T.MeshDepthMaterial();fresh();delete mesh.customDepthMaterial
  mesh.morphTargetInfluences=[.5];fresh();delete mesh.morphTargetInfluences
  mesh.material.alphaMap=new T.Texture();fresh();mesh.material.alphaMap=null
  const spot=new T.SpotLight();spot.castShadow=true;scene.add(spot);fresh()
  spot.visible=false;assert.equal(needs(),true);assert.equal(needs(),false)
  mesh.onBeforeShadow=()=>{};fresh()
})
test('only registered immutable foliage alpha atlas, specific texture/source and UV versions can be reused',()=>{
  const {mesh,needs}=fixture()
  const img={width:2048,height:2048,getContext(){}},map=new T.Texture(img)
  const leaf=new T.MeshLambertMaterial({map,alphaTest:.32,alphaToCoverage:true,side:T.DoubleSide,shadowSide:T.DoubleSide})
  mesh.material=leaf
  assert.equal(needs(),true);assert.equal(needs(),true)
  registerStreetCanopy(leaf,map)
  assert.equal(needs(),true);assert.equal(needs(),false)
  map.offset.x=.01;assert.equal(needs(),true);assert.equal(needs(),false)
  map.matrixAutoUpdate=false;map.matrix.elements[6]=.03;assert.equal(needs(),true);assert.equal(needs(),false)
  mesh.geometry.attributes.uv.needsUpdate=true;assert.equal(needs(),true);assert.equal(needs(),false)
  map.needsUpdate=true;assert.equal(needs(),true);assert.equal(needs(),false)
  map.image={...img};assert.equal(needs(),true);assert.equal(needs(),true)
})
