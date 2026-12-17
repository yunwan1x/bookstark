import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {feedRect,mirrorPixels} from '../src/cockpit/display.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const {WebGLRenderTarget,LinearFilter,NearestFilter}=await import('three')
const {mirrorGeometry}=await import('../src/mirrors/optics.js')
const {makeConvex,convexPixels}=await import('../src/mirrors/convex.js')
hooks.deregister()

const minimum=[[408,268],[720,170],[408,268]]
function checkPixels(i,width,height,margin=0){
  const size=mirrorPixels(i,width,height,margin)
  const rect=feedRect(i,width/height,margin)
  const visible=[rect.w*width,rect.h*height]
  for(const axis of [0,1]){
    const pixels=size[axis],required=Math.max(minimum[i][axis],visible[axis])
    assert.ok(Number.isInteger(pixels)&&pixels>=required-1e-8&&pixels<required+1+1e-8,
      JSON.stringify({i,width,height,margin,axis,pixels,required}))
  }
  return size
}

test('三镜放大按实际画布像素覆盖完整镜面，不为上下或左右黑边分配采样',()=>{
  for(const [width,height] of [[390,844],[844,390],[683,1477],[1477,683],
    [1280,720],[1365,768],[1536,864],[1600,1200],[1920,1080],[1920,823],[1080,1920]]){
    for(const i of [0,1,2])checkPixels(i,width,height)
  }
  for(const i of [0,1,2]){
    assert.deepEqual(mirrorPixels(i),minimum[i])
    assert.deepEqual(mirrorPixels(i,160,90),minimum[i])
  }
  assert.deepEqual(mirrorPixels(0,1920,1080),[1639,1080])
  assert.deepEqual(mirrorPixels(1,1920,1080),[1920,453])
  assert.deepEqual(mirrorPixels(2,1080,1920),[1080,712])
})

test('常驻大窗和加大窗扣除压边，小窗不低于原车分辨率',()=>{
  for(const i of [0,1,2]){
    const inside=i===1,margin=inside?.029:.025
    for(const width of inside?[212,464,538,653,924]:[121,266,442,566,780]){
      const height=Math.round(width*(inside?65/276:118/179))
      const [w,h]=checkPixels(i,width,height,margin)
      if(width>=780)assert.ok(w<width&&h<height)
      if(width<300)assert.deepEqual([w,h],minimum[i])
    }
  }
})

test('凸面镜深度底图各轴最少 888×624，放大时覆盖输出的 1.25 倍并向上取整',()=>{
  for(const [w,h] of [[408,268],[710,499],[711,500],[709,701],[921,333],[1639,1080],[1920,1266]]){
    assert.deepEqual(convexPixels(w,h),[Math.max(888,Math.ceil(w*1.25)),Math.max(624,Math.ceil(h*1.25))])
  }
})

test('凸面镜放大、旋屏和收起后颜色与深度纹理同步，眼点、镜片和采样相机保持一致',()=>{
  const pose={x:2.1,z:-4.3,yaw:.42}
  const cfg={...defaultEye(),look:.28,headPitch:-.07,side:5,seat:-9,height:7}
  let active,uniforms
  const reflect=makeConvex({
    getContext:()=>({getExtension:()=>null}),
    setRenderTarget(rt){active=rt},
    clear(){},
    render(scene){uniforms=scene.children[0].material.uniforms}
  })
  const target=new WebGLRenderTarget(...minimum[0])
  for(const i of [0,2]){
    const glass=mirrorGeometry(pose,driverCars[0],cfg,i)
    let original
    for(const size of [minimum[i],mirrorPixels(i,1920,1080),mirrorPixels(i,1080,1920),
      mirrorPixels(i,566,373,.025),minimum[i]]){
      target.setSize(...size)
      const expected=convexPixels(...size)
      active=uniforms=undefined
      let buffer,projection
      reflect(glass,glass.radius,target,(camera,source)=>{
        buffer=source
        assert.deepEqual([source.width,source.height],expected)
        assert.ok(source.depthTexture.isDepthTexture)
        const enlarged=source.width>888||source.height>624
        for(const filter of ['minFilter','magFilter']){
          assert.equal(source.texture[filter],enlarged?LinearFilter:NearestFilter)
          assert.equal(source.depthTexture[filter],NearestFilter)
        }
        for(const tex of [source.texture,source.depthTexture]){
          assert.deepEqual([tex.image.width,tex.image.height],expected)
        }
        projection=[...camera.matrixWorldInverse.elements,...camera.projectionMatrix.elements]
      })
      assert.equal(active,target)
      assert.equal(uniforms.picture.value,buffer.texture)
      assert.equal(uniforms.depths.value,buffer.depthTexture)
      assert.deepEqual(uniforms.size.value.toArray(),[glass.w,glass.h])
      assert.equal(uniforms.radius.value,glass.radius)
      for(const [name,vec] of Object.entries({C:glass.center,E:glass.eye,N:glass.n,X:glass.right,Y:glass.up})){
        assert.ok(uniforms[name].value.equals(vec))
      }
      assert.deepEqual([...uniforms.toEye.value.elements,...uniforms.project.value.elements],projection)
      original??=projection
      assert.deepEqual(projection,original)
    }
  }
  target.dispose()
})
