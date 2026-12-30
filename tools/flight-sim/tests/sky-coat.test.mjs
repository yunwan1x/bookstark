import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {skyCoordinates,skySampling,eveningShade} from '../src/render/sky-sampling.js'

const source=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {projectProbe,mixHorizon} from './src/render/probe.js'
    export {surfaceFinish} from './src/render/finish.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty','.svg':'empty'}
})
const {T,projectProbe,mixHorizon,surfaceFinish}=await import('data:text/javascript;base64,'+
  Buffer.from(source.outputFiles[0].contents).toString('base64'))

test('dusk photo horizon follows the directional light over the change of runway frame',()=>{
  const sun=new T.Vector3(-29,10,-124),up=new T.Vector3(0,1,0)
  for(const angle of [0,(330-70.9)/360]){
    const d=sun.clone().applyAxisAngle(up,angle*Math.PI*2)
    const az=Math.atan2(d.z,d.x)/(2*Math.PI)+.5+angle
    const [u,v]=skyCoordinates(az,0,true)
    assert.ok(Math.abs(u-Math.floor(u)-.296)<.001)
    assert.equal(v,.395)
  }
  for(const sunset of [false,true]){
    const [x,h]=skyCoordinates(0,-.073,sunset)
    const [end,y]=skyCoordinates(1,-.073,sunset)
    assert.equal(y,h)
    assert.ok(Math.abs(end-x-(sunset?3:2))<1e-9)
  }
})

function raster(width,height,paint){
  const data=new Uint8ClampedArray(width*height*4)
  if(paint)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=4*(y*width+x)
    data.set(paint((x+.5)/width,1-(y+.5)/height),k)
  }
  return {width,height,data}
}
test('the sunset probe drops every copy of the solar disk but keeps adjacent cloud light',()=>{
  const w=768,h=w/2
  const src=raster(w,h,(u,v)=>{
    const disk=Math.abs(u-.296)<.008&&Math.abs(v-.394)<.018
    const cloud=Math.abs(u-.77)<.04&&Math.abs(v-.58)<.07
    return [disk?255:0,cloud?183:0,0,255]
  })
  const out=raster(w,h)
  projectProbe(src,out,true)
  let lit=0
  for(let i=0;i<out.data.length;i+=4){
    assert.equal(out.data[i],0)
    assert.equal(out.data[i+3],255)
    if(out.data[i+1]>165)lit++
  }
  assert.ok(lit>300)
})

test('sunset probe blends the opposite ends of the source at each panorama seam',()=>{
  const w=768,h=w/2
  const src=raster(w,h,u=>[u<.5?0:200,0,0,255]),out=raster(w,h)
  projectProbe(src,out,true)
  let joins=0
  for(let x=1;x<w;x++){
    const [u]=skyCoordinates((x+.5)/w,0,true)
    const [prev]=skyCoordinates((x-.5)/w,0,true)
    if(Math.floor(u)===Math.floor(prev))continue
    joins++
    const k=4*(w*(h/2)+x)
    assert.ok(Math.abs(out.data[k]-out.data[k-4])<12)
    const energy=90*Math.sqrt(1-.4*eveningShade(u))
    assert.ok(Math.abs(out.data[k]-energy)<15)
  }
  assert.equal(joins,3)
})

test('the daytime probe mirrors the photograph and keeps its sky hemisphere above the horizon',()=>{
  const w=256,h=w/2
  const src=raster(w,h,(u,v)=>[u*200,v*200,0,255])
  const out=raster(w,h)
  projectProbe(src,out,false)
  const at=(x,y,c)=>out.data[4*(y*w+x)+c]
  assert.ok(at(110,64,0)>at(7,64,0))
  assert.ok(at(110,64,0)>at(238,64,0))
  assert.ok(at(80,12,1)>at(80,107,1))
})

test('paint coats retain the live heading and light while only the metal parts get brushed normals',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const names=['body','nacelle','intake','leading','wing','fin']
  const materials=Object.fromEntries(names.map(key=>[key,new T.MeshStandardMaterial()]))
  const north={value:0},light=new T.Vector3(-29,10,-124),door={value:0},hold={value:0}
  await surfaceFinish(materials,{model:'a380',sky:new T.Texture(),ridge:new T.Texture(),
    dusk:false,sunset:true,hangar:false,skyControl:{north},light,door,hold})
  for(const key of names){
    const shader={...T.ShaderLib.standard,uniforms:{}}
    materials[key].onBeforeCompile(shader)
    assert.equal(shader.uniforms.filmNorth,north)
    assert.equal(shader.uniforms.filmSun.value,light)
    assert.equal(shader.uniforms.holdOpen,hold)
    assert.equal(shader.uniforms.boarding,door)
    assert.ok(shader.fragmentShader.includes(skySampling))
    assert.equal(shader.fragmentShader.includes('vec3 brushWorld='),key==='intake'||key==='leading')
    assert.ok(shader.fragmentShader.includes('skyCoords(u,v,dusk)'))
    assert.ok(!shader.fragmentShader.includes('undefined'))
    materials[key].dispose()
  }
})


test('sun-facing glow and cloud silhouettes differ on both cross bearings',()=>{
  const az=.6403/3
  const all=[az,az+1/3,az-1/3].map(a=>skyCoordinates(a,0,true)[0])
  const [direct,right,left]=all
  assert.equal(eveningShade(direct),0)
  assert.ok(eveningShade(right)>.65&&eveningShade(left)>.65)
  for(let i=0;i<3;i++){
    const delta=all[i]-all[(i+1)%3]
    assert.ok(Math.abs(delta-Math.round(delta))>.04)
  }
  let prev=skyCoordinates(-1,0,true)[0]
  for(let i=-359;i<=720;i++){
    const next=skyCoordinates(i/360,0,true)[0]
    assert.ok(next>prev&&next-prev<.015)
    prev=next
  }
})


test('evening environment light uses a single warm bearing and preserves the lower hemisphere',()=>{
  const w=256,h=128
  const fill=()=>[132,132,132,255]
  const probe=raster(w,h,fill),dome=raster(w,h/2,fill)
  mixHorizon(probe,dome)
  const rgb=(x,y)=>Array.from(probe.data.subarray(4*(x+w*y),4*(x+w*y)+4))
  const row=h/2-1,atSun=Math.floor(.213433*w)
  const sun=rgb(atSun,row),other=rgb(atSun+w/2,row)
  // A neutral sRGB value of 132 has linear radiance 0.23074. For
  // a 65% horizon blend in the last half-texel these encode to 151
  // and 129, allowing one byte of error from the inverse LUT.
  assert.ok(Math.abs(sun[0]-151)<=1&&Math.abs(other[0]-129)<=1)
  assert.ok(sun[0]>sun[1]&&sun[1]>sun[2])
  assert.ok(rgb(atSun,0)[2]>rgb(atSun,0)[0])
  assert.deepEqual(rgb(atSun,row+1),fill())
  assert.deepEqual(rgb(w-1,h-1),fill())
  assert.ok(rgb(0,row).every((v,i)=>Math.abs(v-rgb(w-1,row)[i])<=1))
  assert.deepEqual(rgb(atSun,row).slice(3),[255])
})

test('the dusk hemisphere matches the solar elevation without repeating the low sky',()=>{
  const light=new T.Vector3(-29,9.29,-124).normalize()
  const angle=Math.asin(light.y)*180/Math.PI
  assert.ok(Math.abs(angle-4.172)<.01)
  for(const turn of [0,.73,-.53]){
    const d=light.clone().applyAxisAngle(new T.Vector3(0,1,0),turn*2*Math.PI)
    const az=Math.atan2(d.z,d.x)/(2*Math.PI)+.5+turn
    assert.ok(Math.abs(az-Math.floor(az)-.213433)<1/4096)
  }
})
