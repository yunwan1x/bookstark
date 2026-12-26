import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const T=await import('three')
const {photo}=await import('../src/scenes/highway/highway-texture.js')
const {makeLayout}=await import('../src/scenes/garage/layout.js')
const {streetSurface}=await import('../src/scenes/outdoor/street-surface.js')
hook.deregister()

const png=readFileSync(new URL('../assets/textures/outdoor-asphalt.png',import.meta.url))
const image={width:png.readUInt32BE(16),height:png.readUInt32BE(20)}
const noop=()=>{},gradient=()=>({addColorStop:noop})
function surfaces(index,asphalt=image,record={}){
  const document=globalThis.document,path=globalThis.Path2D
  const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,...record},
    {get:(o,k)=>o[k]??noop})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  globalThis.Path2D??=class Path2D {lineTo(){}}
  const root=new T.Group()
  try{streetSurface(makeLayout(index),{asphalt},root,[])}finally{
    if(document===undefined)delete globalThis.document;else globalThis.document=document
    if(path===undefined)delete globalThis.Path2D;else globalThis.Path2D=path
  }
  return [root.children.find(o=>o.userData.sensorLabel==='室外路面'),root.getObjectByName('Outdoor markings')]
}
const settings=t=>['wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat',
  'format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace',
  'mapping','channel','matrixAutoUpdate'].map(k=>t[k])
const uvState=t=>[t.offset.toArray(),t.repeat.toArray(),t.center.toArray(),t.rotation,t.matrix.toArray()]

test('雨水箅和井盖接缝对准各布局的铁件，重复进入时落叶保持原位',()=>{
  function trace(index){
    const frames=[],rings=[],leaves=[]
    let at
    const [ground]=surfaces(index,image,{
      translate:(x,z)=>{at=[x,z]},
      fillRect:(x,z,w,l)=>{
        if(x===-w/2&&z===-l/2&&w>.55&&w<.62&&l>.39&&l<.45)frames.push(at)
      },
      arc:(x,z,r)=>{if(r>.365&&r<.4)rings.push(at)},
      closePath:()=>leaves.push(at)
    })
    const eq=([x,z],m)=>Math.hypot(m.x-x,m.z-z)<1e-5
    const drains=[],lids=[]
    for(const m of ground.parent.children){
      if(m.geometry.type==='CircleGeometry')lids.push(m.position)
      if(!m.isInstancedMesh)continue
      for(let i=0;i<m.count;i++){
        const matrix=new T.Matrix4()
        m.getMatrixAt(i,matrix)
        if(Math.abs(matrix.elements[0]-.549)<1e-5)drains.push(new T.Vector3().setFromMatrixPosition(matrix))
      }
    }
    assert.equal(frames.length,drains.length)
    assert.equal(rings.length,lids.length)
    assert.ok(lids.length>0)
    assert.ok(lids.every(m=>rings.some(p=>eq(p,m))))
    assert.ok(drains.every(m=>frames.some(p=>eq(p,m))))
    const paint=ground.parent.getObjectByName('Outdoor markings')?.geometry.attributes.position
    for(let i=0;i<paint?.count;i+=4){
      const corners=[0,1,2,3].map(j=>new T.Vector3().fromBufferAttribute(paint,i+j))
      const stripe=new T.Box3().setFromPoints(corners)
      for(const drain of drains){
        const frame=new T.Box3().setFromCenterAndSize(drain,new T.Vector3(.66,.01,.492))
        assert.equal(frame.intersectsBox(stripe),false,'雨水箅边框不得穿过车位白线')
      }
    }
    return {frames,rings,leaves}
  }
  for(const index of [14,15,16,17,20]){
    const result=trace(index)
    assert.deepEqual(result,trace(index))
    if(index===14)assert.ok(result.frames.length===10&&result.leaves.length>40)
    if(index===17)assert.equal(result.frames.length,0)
  }
})

test('露天路面与白线只共用图源，采样、独立 UV 和点击穿透保持不变',()=>{
  const expected=photo(image,12)
  for(const index of [14,15,16,20]){
    const [ground,lines]=surfaces(index),road=ground.material.map,paint=lines.material.map
    assert.notEqual(road,paint)
    assert.equal(road.image,image)
    assert.equal(road.source,paint.source)
    for(const map of [road,paint]){
      assert.deepEqual(settings(map),settings(expected))
      assert.deepEqual(uvState(map),uvState(expected))
    }
    assert.equal(road.format,T.RGBAFormat)
    assert.equal(road.type,T.UnsignedByteType)
    assert.equal(road.colorSpace,T.SRGBColorSpace)
    assert.equal(lines.material.polygonOffset,true)
    const {position,uv}=lines.geometry.attributes
    for(let i=0;i<uv.count;i++){
      assert.ok(Math.abs(uv.getX(i)-position.getX(i)*.82)<1e-5)
      assert.ok(Math.abs(uv.getY(i)-position.getZ(i)*.82)<1e-5)
    }
    const centre=new T.Vector3()
    for(let i=0;i<3;i++)centre.add(new T.Vector3().fromBufferAttribute(position,lines.geometry.index.getX(i)))
    const ray=new T.Raycaster(centre.multiplyScalar(1/3).add(new T.Vector3(0,1,0)),new T.Vector3(0,-1,0))
    const sensorCandidate=new T.Mesh(lines.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}))
    assert.ok(ray.intersectObject(sensorCandidate).length>0)
    assert.equal(ray.intersectObject(lines).length,0)
    paint.offset.set(.125,.25);paint.repeat.set(2,3);paint.center.set(.3,.4)
    paint.rotation=.3;paint.updateMatrix()
    assert.notDeepEqual(uvState(paint),uvState(road))
    assert.deepEqual(uvState(road),uvState(expected))
  }
})

test('没有划线的胡同不创建额外图源引用；缺少图片仍有原灰色后备',()=>{
  for(const index of [17,18,19,21]){
    const [ground,lines]=surfaces(index)
    assert.equal(lines,undefined)
    assert.equal(ground.material.map.source.version,photo(image,12).source.version)
  }
  const [road,lines]=surfaces(16,null).map(mesh=>mesh.material.map)
  assert.equal(road.source,lines.source)
  for(const map of [road,lines]){
    assert.ok(map.isDataTexture)
    assert.deepEqual([...map.image.data],[160,160,160,255])
    assert.deepEqual(settings(map),settings(photo(null,12)))
  }
})

// Exercise the vendored WebGLRenderer's actual source cache / reference counts.
// Only the driver calls themselves are recorded stubs; no browser is required.
function gpu(){
  const uploads=[],storage=[],deleted=[]
  const max='MAX_TEXTURE_MAX_ANISOTROPY_EXT',aniso='TEXTURE_MAX_ANISOTROPY_EXT'
  const limits={VERSION:'WebGL 2.0 test',SCISSOR_BOX:[0,0,1,1],VIEWPORT:[0,0,1,1],
    MAX_TEXTURE_SIZE:8192,MAX_COMBINED_TEXTURE_IMAGE_UNITS:16,[max]:16}
  const context=new Proxy({
    getContextAttributes:()=>({alpha:true}),
    getShaderPrecisionFormat:()=>({precision:20}),
    getExtension:name=>name==='EXT_texture_filter_anisotropic'?{[max]:max,[aniso]:aniso}:null,
    getParameter:constant=>limits[constant]??0,
    createTexture:()=>({}),
    deleteTexture:tex=>deleted.push(tex),
    texStorage2D:(...args)=>storage.push(args.slice(1)),
    texSubImage2D:(...args)=>uploads.push(args.at(-1))
  },{get:(o,k)=>o[k]??(/^[A-Z0-9_]+$/.test(k)?k:noop)})
  const canvas={width:1,height:1,style:{},addEventListener:noop,removeEventListener:noop,setAttribute:noop}
  const renderer=new T.WebGLRenderer({context,canvas})
  return {renderer,uploads,storage,deleted}
}

test('r185 纹理缓存只保留一个 10 级 SRGB8_ALPHA8；最后一位所有者卸载才释放',()=>{
  const [own,mark]=surfaces(14).map(mesh=>mesh.material.map)
  const [other,otherMark]=surfaces(20).map(mesh=>mesh.material.map)
  assert.notEqual(own.source,other.source)
  const {renderer,uploads,storage,deleted}=gpu()
  const count=()=>renderer.info.memory.textures
  renderer.initTexture(own);renderer.initTexture(mark)
  const one=[10,'SRGB8_ALPHA8',512,512]
  assert.deepEqual(storage,[one])
  assert.deepEqual(uploads,[image])
  assert.equal(count(),1)

  own.dispose()
  assert.equal(deleted.length,0)
  renderer.initTexture(mark)
  assert.deepEqual(uploads,[image])
  assert.equal(count(),1)

  renderer.initTexture(other);renderer.initTexture(otherMark)
  assert.deepEqual(storage,[one,one])
  mark.dispose()
  assert.equal(deleted.length,1)
  assert.equal(count(),1)
  otherMark.dispose();other.dispose()
  assert.equal(deleted.length,2)
  assert.equal(count(),0)
})

test('负控：独立 Source 或仅各向异性过滤不一致，原生缓存都必须各自分配',()=>{
  const one=[10,'SRGB8_ALPHA8',512,512]
  for(const splitSampler of [false,true]){
    const main=photo(image,12),second=splitSampler?main.clone():photo(image,12)
    if(splitSampler)second.anisotropy=4
    const {renderer,storage,uploads,deleted}=gpu()
    renderer.initTexture(main);renderer.initTexture(second)
    assert.deepEqual(storage,[one,one])
    assert.deepEqual(uploads,[image,image])
    assert.equal(renderer.info.memory.textures,2)
    main.dispose();second.dispose()
    assert.equal(deleted.length,2)
    assert.equal(renderer.info.memory.textures,0)
  }
})
