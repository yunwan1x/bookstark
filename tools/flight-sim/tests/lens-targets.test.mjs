import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolve} from 'node:path'
import {build} from 'esbuild'

const output=await build({
  stdin:{contents:`export * as T from 'three'
    export {lensTargets} from './src/render/lens-targets.js'
    export {photographicLens} from './src/render/lens.js'
    export {stationLens} from './src/render/station-lens.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm'
})
const {T,lensTargets,photographicLens,stationLens}=
  await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'))

// Track actual Three.js target disposals and simulate a caller that is
// rendering to a non-default face and mip level. No WebGL context required.
function rig(samples=8){
  const begin=new T.WebGLCubeRenderTarget(16),scene=new T.Scene()
  const eye=new T.PerspectiveCamera(49,1.5,.058,94000)
  const live=new Set(),freed=new Map()
  const size=new T.Vector2(1081,609)
  let calls=[]
  const device={
    target:begin,face:3,mip:2,
    extensions:{has:key=>key==='EXT_color_buffer_float'},capabilities:{maxSamples:samples},
    getDrawingBufferSize:v=>v.copy(size),
    getRenderTarget(){return this.target},
    getActiveCubeFace(){return this.face},
    getActiveMipmapLevel(){return this.mip},
    setRenderTarget(target,face=0,mip=0){
      Object.assign(this,{target,face,mip})
      if(target===begin)return
      if(!freed.has(target)){
        freed.set(target,0)
        target.addEventListener('dispose',()=>{
          assert.notEqual(this.target,target)
          live.delete(target)
          freed.set(target,freed.get(target)+1)
        })
      }
      live.add(target)
      if(this.fail==='bind')throw Error('bind')
    },
    getContext(){return {flush:()=>{if(this.fail==='flush')throw Error('flush')}}},
    render(root,camera){
      const {target,face,mip}=this
      const stage=target===begin?'finish':root===scene?'scene':target.texture.format===T.RGFormat?'ao':'glare'
      calls.push({stage,target,face,mip,camera,mat:root.material||root.children[0]?.material})
      if(this.fail===stage)throw Error(stage)
    }
  }
  const photo=pass=>{calls=[];pass.draw(scene,eye,23,72,true);return calls}
  const indoor=pass=>{calls=[];pass.draw(scene,eye,{level:2},true);return calls}
  return {device,begin,photo,indoor,live,freed,size}
}

test('alternating lenses reuse HDR and depth, retiring only the terminal attachments',()=>{
  const r=rig(),targets=lensTargets(r.device)
  const lens=photographicLens(r.device,targets),station=stationLens(r.device,1.5,targets)
  const [first,photo]=r.photo(lens)
  const hdr=first.target
  assert.equal(photo.target,r.begin)
  assert.deepEqual([photo.face,photo.mip],[3,2])
  assert.equal(hdr.samples,4)
  assert.equal(hdr.texture.type,T.HalfFloatType)
  assert.equal(photo.mat.uniforms.depthMap.value,hdr.depthTexture)
  assert.equal(photo.mat.uniforms.focus.value,23)
  assert.equal(photo.mat.uniforms.closeUp.value,1)
  const [main,ao,glare,finish]=r.indoor(station)
  assert.equal(main.target,hdr)
  assert.equal(ao.mat.defines.STEPS,16)
  assert.equal(ao.mat.uniforms.depthMap.value,hdr.depthTexture)
  assert.equal(finish.mat.uniforms.frame.value,hdr.texture)
  assert.deepEqual([ao.target.width,ao.target.height,glare.target.width,glare.target.height],[541,305,271,153])
  assert.equal(r.live.size,3)
  assert.equal(r.photo(lens)[0].target,hdr)
  assert.equal(r.live.size,1)
  for(const target of [ao.target,glare.target])assert.equal(r.freed.get(target),1)
  assert.equal(targets.occlusionMap.value,null)
  assert.equal(targets.brightSpots.value,null)
  const again=r.indoor(station)
  assert.equal(again[1].mat,ao.mat)
  assert.notEqual(again[1].target,ao.target)
  lens.dispose()
  assert.equal(r.live.size,3)
  station.dispose()
  targets.release()
  assert.equal(r.live.size,0)
  assert.equal(r.freed.get(hdr),1)
})

test('direct cameras release buffers without recompiling, then accept portrait, zero size and landscape',()=>{
  const r=rig(2),targets=lensTargets(r.device)
  const lens=photographicLens(r.device,targets)
  const [original,composite]=r.photo(lens)
  const version=composite.mat.version
  targets.release()
  targets.release()
  assert.equal(r.freed.get(original.target),1)
  assert.equal(targets.frame.value,null)
  assert.equal(targets.depthMap.value,null)
  r.size.set(390,844)
  const [portrait,restored]=r.photo(lens)
  assert.notEqual(portrait.target,original.target)
  assert.equal(portrait.target.samples,2)
  assert.equal(restored.mat,composite.mat)
  assert.equal(restored.mat.version,version)
  assert.deepEqual(targets.pixel.value.toArray(),[1/390,1/844])
  r.size.set(844,390)
  const [landscape]=r.photo(lens)
  assert.deepEqual([landscape.target.width,landscape.target.height],[844,390])
  assert.equal(r.live.size,1)
  r.size.set(0,0)
  assert.equal(r.photo(lens).length,0)
  assert.equal(r.live.size,0)
  r.size.set(390,844)
  assert.equal(r.photo(lens)[1].mat,composite.mat)
  lens.dispose()
  assert.equal(r.live.size,0)
})

test('a failed bind, capture, flush or composite cannot strand a target or poison the next frame',()=>{
  const r=rig(),targets=lensTargets(r.device)
  const station=stationLens(r.device,1,targets),lens=photographicLens(r.device,targets)
  for(const [draw,pass,steps] of [[r.indoor,station,['bind','scene','flush','ao','glare','finish']],
    [r.photo,lens,['bind','scene','finish']]]){
    for(const step of steps){
      const first=draw(pass)
      r.device.fail=step
      assert.throws(()=>draw(pass),{message:step})
      assert.equal(r.device.target,r.begin)
      assert.deepEqual([r.device.face,r.device.mip],[3,2])
      assert.equal(r.live.size,0)
      r.device.fail=null
      const next=draw(pass)
      assert.notEqual(next[0].target,first[0].target)
      assert.equal(next.at(-1).mat,first.at(-1).mat)
      if(pass===station)assert.equal(next[1].mat.defines.STEPS,10)
    }
  }
  station.dispose()
  lens.dispose()
  assert.equal(r.live.size,0)
})

test('standalone clients own independent buffers and unsupported devices keep the direct path',()=>{
  const unsupported={extensions:{has:()=>false}}
  assert.equal(photographicLens(unsupported),undefined)
  assert.equal(stationLens(unsupported,1),undefined)
  const r=rig(),lens=photographicLens(r.device),station=stationLens(r.device,1)
  const [a]=r.photo(lens),[b]=r.indoor(station)
  assert.notEqual(a.target,b.target)
  assert.equal(r.live.size,4)
  lens.dispose()
  assert.equal(r.live.size,3)
  station.dispose()
  assert.equal(r.live.size,0)
})

test('replacing the quality tier updates AO sampling without duplicating live attachments',()=>{
  const r=rig(),targets=lensTargets(r.device)
  const normal=stationLens(r.device,1,targets),high=stationLens(r.device,1.5,targets)
  const a=r.indoor(normal),b=r.indoor(high)
  assert.deepEqual([a[1].mat.defines.STEPS,b[1].mat.defines.STEPS],[10,16])
  for(let i=0;i<3;i++)assert.equal(a[i].target,b[i].target)
  normal.dispose()
  assert.equal(r.live.size,3)
  targets.release()
  assert.equal(r.live.size,0)
  r.size.set(390,844)
  const [main,ao,glare]=r.indoor(high)
  assert.notEqual(main.target,b[0].target)
  assert.equal(ao.mat,b[1].mat)
  assert.deepEqual([ao.target.width,ao.target.height,glare.target.width,glare.target.height],[195,422,98,211])
  high.dispose()
  assert.equal(r.live.size,0)
})
