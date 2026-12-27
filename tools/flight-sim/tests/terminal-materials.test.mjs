import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
const app=await build({
  stdin:{contents:`export * as T from 'three'
    export {terminalLibrary} from './src/render/terminal-kit.js'
    export {finishLibrary} from './src/render/interior-materials.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'binary'}
})
const {T,terminalLibrary,finishLibrary}=await import('data:text/javascript;base64,'+Buffer.from(app.outputFiles[0].contents).toString('base64'))

async function kit(t){
  const old=globalThis.document,labels=[]
  const ctx={drawImage(){},fillRect(){},fillText(s){labels.push(s)},save(){},restore(){},translate(){},
    getImageData(x,y,w,h){return {data:new Uint8Array(w*h*4).fill(187)}}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{globalThis.document=old})
  t.mock.method(T.TextureLoader.prototype,'load',(_url,done)=>{
    const tex=new T.Texture()
    done(tex)
    return tex
  })
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({width:1254,height:1254}))
  const state={wet:false,model:'a380',region:{id:'hk'},ground:{stand:1},terminalMinutes:980,fmc:{flightNo:'CX888'}}
  const lib=terminalLibrary(state,finishLibrary({width:1254,height:1254}))
  await lib.ready
  return {lib,labels}
}
test('real finishes contain linear relief maps and distinct metal, rubber and lacquer properties',async t=>{
  const {lib}=await kit(t),floor=new T.Group(),k=lib.make(floor)
  for(const key of ['oak','terrazzo','linen','brushed','lacquer','tyre','glazing'])k.box(0,1,1,2,1,1,0xffffff,key)
  k.finish()
  const m=floor.children.map(c=>c.material)
  assert.equal(m.length,7)
  for(const mat of m.slice(0,4)){
    assert.equal(mat.map.colorSpace,T.SRGBColorSpace)
    assert.equal(mat.normalMap.colorSpace,T.NoColorSpace)
    assert.equal(mat.normalMap.image.width,512)
    assert.equal(mat.aoMap,mat.roughnessMap)
  }
  assert.ok(m[3].metalness>m[1].metalness)
  assert.ok(m[5].roughness>m[4].roughness&&m[5].roughness>m[6].roughness)
})

test('all nine photos and cropped shelf strips keep their UVs inside the right tile',async t=>{
  const {lib}=await kit(t)
  for(let i=0;i<9;i++)for(const [w,h,crop] of [[1,2],[3,1],[2,1,[.01,.025,.98,.274]]]){
    const floor=new T.Group(),k=lib.make(floor)
    k.photo(1,1,1,w,h,i,'N',crop);k.finish()
    const mesh=floor.children[0],uv=mesh.geometry.attributes.uv
    assert.equal(mesh.material.map,mesh.material.emissiveMap)
    for(let j=0;j<uv.count;j++){
      assert.equal(Math.floor(uv.getX(j)*3),i%3)
      assert.equal(Math.floor((1-uv.getY(j))*3),Math.floor(i/3))
    }
  }
})
test('later floors upload static signs and a receipt updates the screen at the current stand',async t=>{
  const {lib,labels}=await kit(t),floor=new T.Group()
  const dep=lib.make(floor)
  dep.sign(0,1,0,3,1,'Departures')
  dep.screen(0,2,0,3,1,'checkin')
  dep.finish()
  lib.sync(0)
  const page=floor.children[0].material.map,version=page.version
  assert.ok(labels.includes('16:20')&&labels.includes('CX888')&&labels.includes('G02'))
  const arr=lib.make(new T.Group())
  arr.sign(0,1,0,3,1,'Arrivals');arr.finish()
  assert.ok(page.version>version)
  lib.sync(1,{kiosk:true})
  assert.ok(labels.some(x=>x.includes('COMPLETED')))
  lib.sync(61,{kiosk:true})
  assert.ok(labels.includes('16:21'))
})

test('carousel displays filter flights by belt number',async t=>{
  const {lib,labels}=await kit(t),k=lib.make(new T.Group())
  k.screen(0,1,0,4,2,'belt01')
  k.screen(0,1,0,4,2,'belt02')
  k.finish()
  lib.sync(10)
  const second=labels.indexOf('Belt  02')
  assert.ok(second>0)
  assert.ok(labels.slice(0,second).includes('CX888'))
  assert.ok(!labels.slice(second).includes('CX888'))
  assert.ok(labels.slice(second).includes('MU 504'))
  assert.equal(labels.filter(x=>x==='DELIVERING').length,4)
})

test('kerb paint is divided into short spans and cannot bleed through a wall at the escalator',async t=>{
  const {lib}=await kit(t),deck=new T.Group(),k=lib.make(deck,()=>{})
  k.box(0,.001,103.32,108,.011,.099,0xe5e5de)
  k.finish()
  assert.ok(deck.children.reduce((sum,mesh)=>sum+mesh.count,0)>=30)
  let length=0
  for(const stripe of deck.children)for(let i=0;i<stripe.count;i++){
    const p=new T.Matrix4()
    stripe.getMatrixAt(i,p)
    const w=p.elements[0]
    assert.ok(w<3.51)
    assert.ok(Math.abs(p.elements[12]-(-54+length+.5*w))<.00001)
    length+=w
  }
  assert.ok(Math.abs(length-108)<.00001)
  k.tick(1,{z:-109.5});assert.ok(deck.children.every(o=>!o.visible))
  k.tick(2,{z:-192.5});assert.ok(deck.children.every(o=>o.visible))
})
