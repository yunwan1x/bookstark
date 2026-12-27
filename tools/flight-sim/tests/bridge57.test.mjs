import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {bridgeY} from '../src/sim/boarding.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {jetway} from './src/render/jetway.js'
    export {gateStairs} from './src/render/gate-stairs.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,jetway,gateStairs}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const near=(v,w)=>assert.ok(Math.abs(v-w)<.0001,v+' vs '+w)
function buildScene(model='b748',wet=false){
  const old=globalThis.document
  const ctx={fillRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const root=new T.Group()
    const finish=(name,options)=>Object.assign(new T.MeshStandardMaterial(options),{name})
    const bridge=jetway(root,{model,wet},{3:finish})
    gateStairs(root)
    return {bridge,stairs:root.children[1]}
  }finally{if(old)globalThis.document=old;else delete globalThis.document}
}
function shaderOf(material){
  const code={...T.ShaderLib[material.isMeshBasicMaterial?'basic':'standard']}
  material.onBeforeCompile(code)
  return code
}
const {bridge,stairs}=buildScene()
const get=name=>bridge.getObjectByName(name)

test('21 laminated panes carry metre coordinates and exclude operator glass from the dot band',()=>{
  const pane=get('Laminated safety glass')
  const {paneSize,uv}=pane.geometry.attributes
  assert.equal(paneSize.count,34*4)
  for(let i=0;i<paneSize.count;i+=4){
    near(uv.getX(i+2),paneSize.getX(i))
    near(uv.getY(i+2),i===paneSize.count-4?1.177:2.168)
  }
  assert.equal(pane.material.depthTest,true)
  assert.match(shaderOf(pane.material).fragmentShader,/step\(2\.,extent\.y\)/)
})

function instances(batch){
  return Array.from({length:batch.count},(_,i)=>{
    const m=new T.Matrix4()
    batch.getMatrixAt(i,m)
    return {p:new T.Vector3().setFromMatrixPosition(m),size:new T.Vector3().setFromMatrixScale(m),m}
  })
}
const hardware=kind=>instances(get('Boarding bridge '+kind))
const close=(v,w)=>Math.abs(v-w)<.0001
test('22 each mullion has a 13 mm gasket reveal and a narrower brushed trim',()=>{
  const seals=hardware('skin').filter(({size})=>close(size.y,2.053))
  const caps=hardware('steel').filter(({size})=>close(size.y,2.057))
  assert.equal(seals.length,44)
  assert.equal(caps.length,seals.length)
  for(const {size} of seals)near((size.z-.066)*.5,.013)
})

test('23 wool covers all sleeves, turn and last cab at the walking height',()=>{
  const carpet=get('Bridge woven carpet')
  assert.equal(carpet.material.name,'wool')
  assert.equal(carpet.material.metalness,0)
  assert.equal(carpet.receiveShadow,true)
  const {position:p,uv}=carpet.geometry.attributes
  assert.equal(p.count,136)
  for(let i=0;i<p.count;i++){
    near(p.getY(i),bridgeY(p.getZ(i)))
    if(i%4===0)near(uv.getY(i+1)-uv.getY(i),1.8*Math.hypot(p.getX(i+1)-p.getX(i),p.getZ(i+1)-p.getZ(i)))
  }
})

test('24 side shade leaves the 2.88 m turning opening unbroken',()=>{
  const carpet=get('Bridge woven carpet')
  const {skirting,position:p}=carpet.geometry.attributes
  let open=0
  for(let i=2;i<p.count;i+=4){
    if(skirting.getY(i)>3){
      open++
      near(p.getX(i),-10.56)
    }else near(skirting.getY(i),0)
  }
  assert.equal(open,2)
  const wet=buildScene('a380',true).bridge.getObjectByName(carpet.name)
  assert.notEqual(wet.material.customProgramCacheKey(),carpet.material.customProgramCacheKey())
})

test('25 all six soffits receive a local strip wash above the 2.43 m ceiling line',()=>{
  const material=get('Boarding bridge soffit').material
  assert.equal(material.name,'polymer')
  assert.match(shaderOf(material).fragmentShader,/wash=exp/)
  assert.equal(hardware('soffit').length,6)
  for(const {p,size} of hardware('soffit'))near(p.y-size.y/2-bridgeY(p.z),2.43)
  assert.equal(get('Boarding bridge steel').material.name,'alloy')
})

test('26 diffuser profiles select 34 tunnel strips and one door light without spreading to indicators',()=>{
  const fixtures=hardware('light').filter(({size})=>Math.max(size.x,size.z)>.72)
  assert.equal(fixtures.length,35)
  assert.equal(fixtures.filter(({size})=>close(size.x,.108)).length,34)
  const code=shaderOf(get('Boarding bridge light').material)
  assert.match(code.vertexShader,/max\(w,d\)/)
  assert.match(code.fragmentShader,/step\(\.72,lens\.z\)/)
})

test('27 tubular grips bridge both 36 mm sleeve offsets clear of the walking line',()=>{
  const rails=hardware('pipe').filter(({size})=>close(size.x,.046)&&size.y>1)
  assert.equal(rails.length,34)
  const transitions=hardware('pipe').filter(({size})=>close(size.x,.052))
  assert.equal(transitions.length,4)
  for(const {p,m} of transitions){
    near(Math.abs(m.elements[4]),.036)
    near(p.y-bridgeY(p.z),.968)
    assert.ok(Math.abs(p.x+12)-.026>1.20)
  }
})

test('28 L1 collars terminate on their respective jambs clear of a 1.2 m opening',()=>{
  for(const [model,x,folds] of [['b748',-3.276,18],['a380',-3.572,12]]){
    const hood=buildScene(model).bridge.getObjectByName('L1 retractable canopy')
    const p=hood.geometry.attributes.position
    assert.equal(hood.material.name,'rubber')
    for(let i=p.count-folds*20;i<p.count;i++){
      assert.ok(p.getX(i)<=x+.0001)
      if(p.getY(i)<6.96)assert.ok(Math.abs(p.getZ(i)+27.7)>.6)
    }
    near(p.getX(p.count-1),x)
  }
})

test('29 stair stanchion tops meet the inclined or level handrail',()=>{
  const rails=stairs.getObjectByName('Stair tubular guardrails')
  assert.equal(rails.geometry.type,'CylinderGeometry')
  assert.equal(rails.count,16)
  const posts=instances(stairs.children.find(c=>c.count>100)).filter(({size})=>close(size.y,1.26))
  assert.equal(posts.length,36)
  for(const {p,size} of posts){
    near(p.y+size.y/2,1.08+Math.min(5.6,.175-p.z*.175/.3))
    assert.ok(Math.abs(p.x)-size.x*.5>1.13+.31)
  }
})

test('30 each stair has a tread and nosing return, with no change to the 5.6 m climb',()=>{
  const steps=stairs.getObjectByName('Apron stair treads')
  const boxes=instances(steps)
  const treads=boxes.filter(({size})=>close(size.z,.31))
  assert.equal(treads.length,32)
  assert.equal(boxes.filter(({size})=>close(size.z,.007)).length,32)
  treads.forEach(({p,size},i)=>{
    near(p.y+size.y/2,(i+1)*.175)
    near(p.z,.15-(i+1)*.3)
  })
  const shader=shaderOf(steps.material)
  assert.match(shader.fragmentShader,/fwidth\(grid\)/)
  assert.ok(stairs.children.length<=4)
  assert.ok(bridge.children.length<=14)
})

test('45 acoustic panel resolves into average coverage away from the eye, ends fade at the frames',()=>{
  const {vertexShader,fragmentShader}=shaderOf(get('Boarding bridge soffit').material)
  assert.match(vertexShader,/position.z\*run,max\(0\.,-normal.y\),\.5\*run/)
  assert.match(fragmentShader,/soffitPos.w-abs\(soffitPos.y\)/)
  assert.match(fragmentShader,/mix\(hole,\.071,smoothstep/)
  assert.ok(Math.abs(Math.PI*(.0015/.01)**2-.071)<.0005)
  for(const {size} of hardware('soffit'))assert.ok(size.z>.39*2)
})

test('46 both sign faces sit 5 mm ahead of their frames and face incoming traffic',()=>{
  const signs=get('Bridge wayfinding')
  const {position:p,normal:n,uv}=signs.geometry.attributes
  assert.equal(p.count,8)
  for(let i=0;i<4;i++){
    near(n.getZ(i),-1)
    near(p.getZ(i),-30.2+3.818-.049-.005)
    near(n.getX(i+4),1)
    near(p.getX(i+4),-12-1.311+.05+.005)
    assert.ok(uv.getY(i)>uv.getY(i+4))
  }
  assert.ok(p.getX(0)>p.getX(1))
  assert.ok(p.getZ(4)>p.getZ(5))
  assert.equal(signs.material.map.colorSpace,T.SRGBColorSpace)
})
