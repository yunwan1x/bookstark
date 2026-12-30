import {onPavement,sideOf} from '../src/sim/taxiways.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {airport} from './src/render/airport.js'
    export {buildingsByDistrict} from './src/render/city.js'
    export {street} from './src/render/terminal-curb.js'
    export {passing,car} from './src/render/terminal-traffic.js'
    export {reflectCamera} from './src/render/gate-reflection.js'
    export {terminalLibrary} from './src/render/terminal-kit.js'
    export {terminalPeople} from './src/render/terminal-people.js'
    export {captain} from './src/render/captain.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'binary'}
})
const {T,airport,buildingsByDistrict,street,passing,car,reflectCamera,terminalLibrary,terminalPeople,captain}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function mockAssets(t){
  const original=globalThis.document
  t.after(()=>{globalThis.document=original})
  const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.mock.method(T.TextureLoader.prototype,'load',(_,done)=>{
    const map=new T.Texture()
    done?.(map)
    return map
  })
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({width:1254,height:1254}))
}

function frustum(camera,eye,target){
  camera.position.fromArray(eye)
  camera.lookAt(...target)
  camera.updateMatrixWorld(true)
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
}
function cost(meshes,frustum,shadow=false){
  let triangles=0,calls=0
  for(const m of meshes){
    if(shadow&&!m.castShadow||frustum&&!frustum.intersectsObject(m))continue
    triangles+=(m.geometry.index||m.geometry.attributes.position).count*(m.count??1)/3
    calls++
  }
  return {triangles,calls}
}

for(const r of Object.values(regions))test(r.id+' apron partition keeps all instances and rejects offscreen shadow casters',t=>{
  mockAssets(t)
  const scene=new T.Group(),originals=[]
  scene.addEventListener('childremoved',e=>originals.push(e.child))
  const maps=new Proxy({},{get:(o,k)=>o[k]??=new T.Texture()})
  airport(scene,r,new T.Texture(),r.id==='tokyo',false,maps,{model:'a380'})
  // All three vehicle bodies at each remote bay stay on the landward
  // side of the seawall and retain matching pedestrian footprints.
  const trains=scene.userData.obstacles.filter(o=>o.kind==='vehicle'&&o.x*sideOf(r)<0)
  assert.equal(trains.length,6)
  for(const o of trains){
    const edge=o.x-sideOf(r)*o.hx
    assert.ok(onPavement(r,edge,-o.z)&&Math.abs(edge)<236)
    assert.ok(scene.userData.barriers.some(([x,z])=>x===o.x&&z===o.z))
  }
  for(const s of [338,r.length-338]){
    const x=-sideOf(r)*79
    assert.equal(onPavement(r,x,s),false)
    assert.ok(scene.userData.obstacles.some(b=>b.kind==='mast'&&b.x===x&&b.z===-s))
    assert.ok(scene.userData.barriers.some(([u,z])=>u===x&&z===-s))
  }
  scene.updateMatrixWorld(true)
  const items=[]
  scene.traverse(m=>{if(m.isMesh)items.push(m)})
  const replaced=new Set()
  assert.ok(originals.length>=3)
  for(const src of originals){
    const parts=items.filter(o=>o.geometry===src.geometry)
    assert.ok(parts.length>1)
    assert.equal(parts.reduce((n,v)=>n+v.count,0),src.count)
    let end=-Infinity
    for(const part of parts){
      replaced.add(part)
      assert.equal(part.material,src.material)
      assert.equal(part.castShadow,src.castShadow)
      assert.equal(part.receiveShadow,src.receiveShadow)
      assert.equal(part.layers.mask,src.layers.mask)
      part.computeBoundingBox()
      assert.ok(part.boundingBox.min.z>end)
      end=part.boundingBox.max.z
      // Each part must be the original sequence restricted to its own bounds.
      let index=0
      for(let i=0;i<src.count;i++){
        const station=src.instanceMatrix.array[16*i+14]
        if(station<part.boundingBox.min.z||station>part.boundingBox.max.z)continue
        for(const key of ['instanceMatrix','instanceColor']){
          if(!src[key])continue
          const size=src[key].itemSize
          assert.deepEqual(part[key].array.subarray(index*size,(index+1)*size),
            src[key].array.subarray(i*size,(i+1)*size))
        }
        index++
      }
      assert.equal(index,part.count)
    }
  }
  const before=items.filter(o=>!replaced.has(o)).concat(originals)
  const all=cost(items)
  assert.equal(all.triangles,cost(before).triangles)
  assert.ok(all.calls<=cost(before).calls+25)
  const side=r.id==='hk'?-1:1
  const sun=new T.OrthographicCamera(-53,53,53,-53,5,300)
  const eye=[side*292,7,-226]
  const gate=frustum(new T.PerspectiveCamera(55,1920/1080,.32,94000),eye,[side*400,7,-226])
  const shadow=frustum(sun,[eye[0]+74,eye[1]+112,eye[2]-48],eye)
  const total=list=>cost(list,gate).triangles+cost(list,shadow,true).triangles
  t.diagnostic(JSON.stringify({all,before:total(before),after:total(items)}))
  assert.ok(total(items)<total(before)*.76)
})

test('city districts share only unit geometry and keep independent culling bounds',()=>{
  for(const rounded of [false,true]){
    const scene=new T.Group(),material=new T.MeshLambertMaterial()
    buildingsByDistrict(scene,material,[0,6000,12000].map(x=>[x,25,-20,50,45,12,0x776655,.35]),rounded)
    assert.equal(scene.children.length,3)
    const shapes=new Set(scene.children.map(o=>o.geometry))
    assert.equal(shapes.size,1)
    scene.position.x=110
    scene.updateMatrixWorld(true)
    for(const [i,o] of scene.children.entries()){
      assert.equal(o.geometry.type,rounded?'CylinderGeometry':'BoxGeometry')
      assert.equal(o.matrixWorld.elements[12],110)
      assert.ok(Math.abs(o.boundingSphere.center.x-i*6000)<.01)
    }
  }
})

test('terminal tubes retain exact lengths, orientations and linear colours under a moving parent',async t=>{
  mockAssets(t)
  const lib=terminalLibrary({region:regions.hk,ground:{stand:1}},()=>new T.MeshStandardMaterial())
  await lib.ready
  const object=new T.Group(),kit=lib.make(object)
  const starts=[[1,2,3],[2,0,6],[3,4,1]],end=[1,5,3]
  for(const [i,start] of starts.entries())kit.tube(start,end,.35,0x654321+i)
  kit.finish()
  object.position.y=5.6
  object.updateMatrixWorld(true)
  const tube=object.children[0]
  assert.equal(tube.matrixWorld.elements[13],5.6)
  for(const [i,start] of starts.entries()){
    const m=new T.Matrix4()
    tube.getMatrixAt(i,m)
    for(const [j,[x,y,d]] of [start,end].entries())
      assert.ok(new T.Vector3(0,j-.5,0).applyMatrix4(m).distanceTo(new T.Vector3(x,y,-d))<1e-6)
    assert.deepEqual(tube.instanceColor.array.slice(3*i,3*i+3),Float32Array.from(new T.Color(0x654321+i).toArray()))
  }
})

test('crowd uploads exactly the active equipment after floor changes and empty frames',async t=>{
  mockAssets(t)
  const scene=new T.Group()
  const update=terminalPeople(scene,Array(8).fill(await captain(1)),new T.Texture())
  let active=0,capacity=0
  for(const [level,d] of [[2,17],[1,86],[0,61],[2,-90],[2,66]]){
    update({x:-12,z:-92-d,time:7},level)
    scene.traverse(o=>{
      if(!o.isInstancedMesh)return
      for(const a of [o.instanceMatrix,o.instanceColor]){
        if(!a)continue
        assert.deepEqual(a.updateRanges,o.count?[{start:0,count:o.count*a.itemSize}]:[])
        if(!o.visible)continue
        active+=a.updateRanges[0].count*4
        capacity+=a.array.byteLength
      }
    })
  }
  assert.ok(active>0&&active<capacity*.6)
  t.diagnostic(JSON.stringify({active,capacity}))
})

test('curb batches recover for shadow, mirror, turning around and moving traffic',async t=>{
  mockAssets(t)
  const lib=terminalLibrary({region:regions.hk,ground:{stand:1}},()=>new T.MeshStandardMaterial())
  await lib.ready
  const scene=new T.Group(),kit=lib.make(scene)
  street(kit,2)
  car(kit,0,104.79,Math.PI/2,0,true,2)
  passing(kit,2)
  kit.finish()
  scene.position.set(-12,5.6,-92)
  scene.rotation.y=Math.PI/2
  scene.updateMatrixWorld(true)
  const camera=new T.PerspectiveCamera(63,16/9,.2,94000),mirror=new T.PerspectiveCamera()
  const curb=scene.children.filter(o=>/^(Traffic |Taxi |Asphalt|Median)/.test(o.name))
  assert.ok(curb.length>20)
  for(const time of [0,2.5,11,30]){
    kit.tick(time,{z:-192.5})
    for(const facingIn of [true,false]){
      camera.position.set(0,1.643,-100.5).applyMatrix4(scene.matrixWorld)
      camera.rotation.set(.079,scene.rotation.y+(facingIn?Math.PI:0),0,'YXZ')
      camera.updateMatrixWorld(true)
      assert.ok(reflectCamera(camera,mirror,5.6))
      for(const eye of [camera,mirror]){
        let draws=0
        for(const o of curb){
          const range=o.isInstancedMesh?o:o.geometry.drawRange
          const saved=range.count
          o.onBeforeRender(null,scene,eye)
          if(range.count)draws++
          o.onAfterRender(null,scene,eye)
          assert.equal(range.count,saved)
          if(o.castShadow){
            o.onBeforeShadow()
            assert.equal(range.count,saved)
          }
        }
        if(facingIn)assert.equal(draws,0)
        else assert.ok(draws>10)
      }
    }
  }
})

test('cap and trim indices reuse only exactly identical vertices, AO still uses its red channel',async t=>{
  mockAssets(t)
  const packed=new T.Texture()
  const lib=terminalLibrary({region:regions.hk,ground:{stand:1}},()=>new T.MeshStandardMaterial({
    map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:packed,aoMap:packed}))
  await lib.ready
  const scene=new T.Group(),kit=lib.make(scene)
  kit.post(0,1,0,.2,2,0xe1e2e3)
  kit.tube([1,1,0],[1,4,3],.2,0xe1e2e3)
  kit.finish()
  for(const {material,geometry} of scene.children){
    const segments=geometry.parameters.radialSegments
    const before=new T.CylinderGeometry(.5,.5,1,segments)
    const {uv,normal}=before.attributes
    for(let i=0;i<uv.count;i++)if(Math.abs(normal.getY(i))<.1)uv.setX(i,uv.getX(i)*Math.PI)
    assert.ok(new Set(geometry.index.array).size<before.attributes.position.count*.75)
    assert.equal(geometry.index.count,before.index.count)
    for(const [name,attr] of Object.entries(geometry.attributes)){
      for(let i=0;i<geometry.index.count;i++){
        const u=attr.itemSize*geometry.index.getX(i),v=attr.itemSize*before.index.getX(i)
        assert.deepEqual(attr.array.slice(u,u+attr.itemSize),before.attributes[name].array.slice(v,v+attr.itemSize))
      }
    }
    const shader={...T.ShaderLib.standard}
    material.onBeforeCompile(shader)
    assert.match(T.ShaderChunk.roughnessmap_fragment,/vec4 texelRoughness = texture2D/)
    assert.match(shader.fragmentShader,/texelRoughness\.r - 1.0/)
    assert.match(shader.fragmentShader,/computeSpecularOcclusion/)
    assert.doesNotMatch(shader.fragmentShader,/texture2D\( aoMap/)
  }
})
