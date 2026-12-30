import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {catalogue,classic} from '../src/sim/brands.js'
import {doorZ} from '../src/sim/walk.js'
import {jet} from '../src/sim/aero.js'
import {a380} from '../src/sim/models.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {aircraftMaterials} from './src/render/skin.js'
    export {doubleDeck} from './src/render/a380-body.js'
    export {fuselage} from './src/render/fuselage.js'
    export {dispose} from './src/render/primitives.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.svg':'empty','.webp':'empty'}
})
const {T,aircraftMaterials,doubleDeck,fuselage,dispose}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function canvasStub(t){
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  globalThis.document={createElement(){
    const sheet={strokes:0,swatches:[],strips:[]}
    const gradient=()=>({addColorStop(){}})
    let x
    const ctx=new Proxy({
      createLinearGradient:gradient,createRadialGradient:gradient,
      moveTo(u){x=u},
      stroke(){sheet.strokes++},
      bezierCurveTo(a,b,c,d,e){
        if(this.strokeStyle==='#625e594e')sheet.strips.push([x,a,c,e])
      },
      drawImage(source,...rect){
        sheet.swatches.push({source,rect,strokes:source.strokes})
      }
    },{get:(o,k)=>o[k]??(()=>{})})
    Object.defineProperty(sheet,'width',{set(v){this.w=v;this.strokes=0},get(){return this.w}})
    sheet.getContext=()=>ctx
    return sheet
  }}
}
const close=(x,y,tol=.0001)=>assert.ok(Math.abs(x-y)<tol,x+' differs from '+y)

for(const wide of [false,true]){
  const model=wide?'a380':'b748'
  test(model+' crown chart has area where the side elevation folds and leaves windows untouched',t=>{
    const parts=new Proxy({},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial()})
    const hull=(wide?doubleDeck:fuselage)(new T.Group(),parts)
    const mesh=hull.children.find(o=>o.material===parts.body)
    const {position,normal}=mesh.geometry.attributes
    const tip=-(wide?a380:jet).length/2
    let count=0,minArea=1,sideArea=0
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      if(z> -29.3||z<tip+.08)continue
      const h=y+(wide?.279:.491),s=1+.08*(z+36)
      const u=.433+.044*x,v=.438+.0245*h*s
      assert.ok(u>.15&&u<.79&&v>.28&&v<.665,'inside the blank band of the relief sheet')
      if(Math.abs(x)>.001||z> -31.2)continue
      // Area of the two projected axes = dot(cross(grad(U),grad(V)),N).
      // Compare before and after in metres, before scaling to atlas texels.
      const area=Math.abs(normal.getZ(i)*s-normal.getY(i)*.08*h)
      minArea=Math.min(minArea,area)
      sideArea=Math.max(sideArea,Math.abs(normal.getX(i)))
      count++
    }
    assert.ok(count>40&&sideArea<.11&&minArea>.12)
    t.diagnostic(count+' centreline vertices: old area <= '+sideArea+', corrected area >= '+minArea)
    const sidePoint=(z,y)=>{
      const ray=new T.Raycaster(new T.Vector3(9,y,z),new T.Vector3(-1,0,0))
      const hit=ray.intersectObject(mesh)[0]
      assert.ok(hit)
      close(hit.uv.x,.5+z/jet.length)
      close(hit.uv.y,1-(5.5-y)/9.5)
      assert.ok(z>=-29.3||Math.abs(hit.normal.x)>=.78,'side detail lost at '+[z,y])
    }
    for(let i=0;i<(wide?4:9);i++){
      const z=(wide?-30.4:-35.42)+.68*(i+.5)
      if(Math.abs(z-doorZ)>.97)for(const h of [.43,.84])sidePoint(z,h)
    }
    for(const h of [-.53,1.43])for(const z of [doorZ-.54,doorZ+.54])sidePoint(z,h)
    for(const [z,h] of wide?[[-33.35,-.17],[-31.9,-.44]]:[[-34.92,-.78],[-33.33,-1.21]])sidePoint(z,h)
    dispose(hull)
  })

  test(model+' bare paint precedes the barrel hardware and follows repaints without another allocation',async t=>{
    canvasStub(t)
    const lighting={model,door:{value:0},hold:{value:0},dusk:wide,
      skyControl:wide?{ceilingMap:{value:new T.Texture()}}:undefined}
    const m=aircraftMaterials(lighting)
    await m.ready
    const body=m.body,map=body.map,shader={...T.ShaderLib.physical,uniforms:{}}
    body.onBeforeCompile(shader)
    const {nosePaint,boarding,holdOpen}=shader.uniforms
    const plate=nosePaint.value,ctx=plate.image,fs=shader.fragmentShader
    assert.equal(boarding,lighting.door)
    assert.equal(holdOpen,lighting.hold)
    assert.equal(body.customProgramCacheKey(),wide?'paint-body-wet-body':'paint-body')
    assert.match(shader.vertexShader,/noseAcross=normal.x;/)
    assert.match(fs,/smoothstep\(\.41,\.78,abs\(noseAcross\)\)/)
    assert.match(fs,/smoothstep\(-31\.2,-29\.3,metalLocal.z\)/)
    assert.match(fs,/grain=mix\(grain,\.88\+\.092\*capHeight,capChart\)/)
    assert.match(fs,/mix\(dHdxy_fwd\(\),capSlope,capChart\)/)
    assert.match(fs,/textureGrad\(nosePaint,[\s\S]*holdOpen>\.01[\s\S]*vec2 markUv/)
    if(wide)assert.match(fs,/capSlope[\s\S]*float wetCoat=/)
    assert.equal(body.userData.textures.filter(tex=>tex===plate).length,1)
    assert.equal(plate.colorSpace,map.colorSpace)
    assert.deepEqual([ctx.width,ctx.height],[512,256])
    const check=()=>{
      const {source,rect,strokes}=ctx.swatches.at(-1)
      assert.equal(source,map.image)
      assert.equal(strokes,0)
      assert.deepEqual(rect,[0,192,512,256,0,0,512,256])
      const tip=4096*(.5-(wide?a380:jet).length/(2*jet.length))
      const seal=4096*(.5-(wide?34.85:36.43)/jet.length)
      assert.ok(source.strips.length>=4)
      for(const [a,b,c,d] of source.strips.slice(-4))assert.ok(tip<a&&a<b&&b<c&&c<d&&d<seal)
    }
    check()
    for(const design of [catalogue[0],...Array.from({length:4},(_,i)=>catalogue.find(d=>d.design===i&&d!==catalogue[0])),classic]){
      const revision=plate.version
      m.repaint(design)
      assert.equal(m.body.map,map)
      assert.equal(nosePaint.value,plate)
      assert.ok(plate.version>revision)
      check()
    }
    let released=0
    plate.addEventListener('dispose',()=>released++)
    dispose(new T.Mesh(new T.BufferGeometry(),body))
    assert.equal(released,1)
  })
}
