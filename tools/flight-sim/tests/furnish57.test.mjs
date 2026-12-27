import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {readers,belts,banks,desks,planters} from '../src/sim/gate-layout.js'

const bundle=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export * from './src/render/gate-fittings.js'
    export * from './src/render/gate-signs.js'
    export {surfaceBatch} from './src/render/structures.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty'}
})
const {T,fittings,waiting,wayfinding,surfaceBatch}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
function scene(draw){
  const root=new T.Group(),solids=[],lights=[],signs=[],skin=surfaceBatch()
  const maps=[,,, (name,options)=>new T.MeshStandardMaterial({name,...options})]
  draw({root,maps,skin,glass:surfaceBatch(),hk:true,solid:(...v)=>solids.push(v),
    lit:(...v)=>lights.push(v),sign:(...v)=>signs.push(v),rod(){},timber(){}})
  return {root,solids,signs,lights,skin}
}
const {root,solids,lights,signs}=scene(fittings)
function vertices(object){
  const p=object.geometry.attributes.position
  return Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i))
}
const alloy=root.getObjectByName('Gate brushed aluminium')
test('11 • curved aluminium pedestals stay within the reader envelope',()=>{
  assert.equal(alloy.material.name,'alloy')
  for(const [x,z,w,d] of readers){
    const body=vertices(alloy).filter(v=>Math.abs(v.x-x)<.3&&Math.abs(v.z-z)<.9&&v.y<1)
    assert.ok(body.length>200)
    assert.ok(body.every(v=>Math.abs(v.x-x)<=w&&Math.abs(v.z-z)<=d))
    assert.ok(body.some(v=>Math.abs(v.x-x)>.15&&Math.abs(v.x-x)<.17))
  }
})
test('12 • two service covers and eight fasteners on every cabinet',()=>{
  for(const [x,z] of readers)for(const k of [-1,1]){
    const side=solids.filter(([u,y,v])=>Math.abs(u-x-k*.189)<.001&&Math.abs(v-z)<.6)
    assert.equal(side.filter(a=>a[5]===.012).length,4)
    assert.equal(side.filter(a=>a[5]===.229).length,6)
  }
})
test('13 • pass stays over a clear scanner with four registration corners',()=>{
  for(const [x,z] of readers){
    const optical=lights.filter(([u,y,v])=>Math.abs(u-x)<.12&&Math.abs(v-z+.307)<.15&&y>1.075)
    assert.equal(optical.length,9)
    assert.ok(optical.every(a=>a[1]+a[4]/2<=1.084))
    assert.ok(optical.some(a=>a[0]===x&&a[2]===z-.267))
  }
})
test('14 • both faces of the reader display clear trim and hinges',()=>{
  const parts=root.children.flatMap(vertices)
  for(const [x,z] of readers){
    const screens=signs.filter(([,u,y])=>u===x&&y===1.5)
    assert.deepEqual(screens.map(a=>a[0]),['scan','flight'])
    for(const [,,y,v,w,h,dir=-1] of screens){
      assert.ok(Math.abs(w/h-(dir===1?2.5:3.84))<.02)
      const near=parts.filter(p=>Math.abs(p.x-x)<.2&&Math.abs(p.y-y)<.0915&&Math.abs(p.z-z-.4)<.1)
      assert.ok(near.length&&near.every(p=>(p.z-v)*dir<-.001))
    }
  }
})
test('15 • panelled desks and eased tops fit the service desk footprint',()=>{
  const fronts=vertices(root.getObjectByName('Gate oak cabinets'))
  for(const [x,z,w,d] of desks){
    const panels=fronts.filter(v=>Math.abs(v.x-x)<3)
    assert.equal(panels.length,10*96)
    assert.ok(panels.every(v=>Math.abs(v.x-x)<w&&Math.abs(v.z-z)<d))
    const top=vertices(root.getObjectByName('Gate mouldings')).filter(v=>v.y<2&&Math.abs(v.x-x)<=w+.001&&Math.abs(v.z-z)<=d)
    assert.ok(Math.abs(Math.max(...top.map(v=>v.y))-1.088)<.0001)
  }
})
test('16 • all six circular stanchions and their rims stay inside queue belts',()=>{
  const parts=root.children.flatMap(vertices)
  for(const [x,z,w,d] of belts){
    const row=parts.filter(p=>p.z<z+d&&Math.abs(p.x-x)<1)
    assert.ok(row.every(p=>Math.abs(p.x-x)<w&&Math.abs(p.z-z)<d))
    for(const i of [-1,0,1]){
      const ring=row.filter(p=>p.y<.001&&Math.abs(p.z-z-i*2.46)<.2)
      assert.ok(new Set(ring.map(p=>p.x)).size>=12)
    }
  }
})
const lounge=scene(waiting)
test('17 • every bank retains sixteen contoured seats and eighteen arm pads',()=>{
  for(const [name,count] of [['Lounge leather',16],['Lounge arm pads',18]]){
    const item=lounge.root.getObjectByName(name)
    assert.equal(item.count,banks.length*count)
    const local=vertices(item),m=new T.Matrix4()
    for(let i=0;i<item.count;i++){
      const [x,z,w,d]=banks[Math.floor(i/count)]
      item.getMatrixAt(i,m)
      for(const v of local){
        const p=v.clone().applyMatrix4(m)
        assert.ok(Math.abs(p.x-x)<w&&Math.abs(p.z-z)<d&&p.y>0)
      }
    }
  }
})
test('18 • tapered planters and arched leaf tips fit all eleven planter bays',()=>{
  const pots=lounge.root.getObjectByName('Lounge planters')
  assert.equal(pots.count,planters.length)
  const foliage=vertices(lounge.root.getObjectByName('Lounge foliage'))
  assert.equal(foliage.length,planters.length*28*2*9*4)
  foliage.forEach((p,i)=>{
    const [x,z,w,d]=planters[Math.floor(i/(28*2*9*4))]
    assert.ok(Math.abs(p.x-x)<=w&&Math.abs(p.z-z)<=d&&p.y>.65)
  })
})
function artwork(t,region){
  const previous=globalThis.document,labels=[],fills=[],g=new Proxy({
    fillText(...args){labels.push(args)},
    fillRect(...args){fills.push(args)}
  },{get:(obj,key)=>obj[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>g})}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const a={region:{id:region},model:'b748',ground:{stand:0},fmc:{flightNo:'CX748'}}
  const parent=new T.Group(),art=wayfinding(parent,a)
  art.sign('gate',0,0,0,1,1)
  art.finish()
  return {labels,fills,a,display:parent.children[0]}
}
test('19 • both local languages fit separate ticket and desk sign columns',t=>{
  for(const region of ['hk','jp']){
    const {labels}=artwork(t,region)
    const signs=labels.filter(([,x,y])=>x>1460&&y>400)
    assert.equal(signs.length,6)
    for(const [,x,,w] of signs)assert.ok(x+w<=2020)
    assert.ok(labels.every(([text])=>text!=='✓'))
    assert.ok(signs.some(([text])=>text===(region==='hk'?'優先登機':'優先搭乗')))
  }
})
test('20 • current flight, gate, aircraft and status invalidate only on change',t=>{
  const {a,display,labels}=artwork(t,'hk')
  let last=display.material.map.version
  display.onBeforeRender()
  assert.equal(display.material.map.version,last)
  for(const [field,value,expect] of [
    [a.ground,{stand:1},'G02'],[a.fmc,{flightNo:'ABCD1234'},'ABCD1234'],
    [a,{model:'a380'},'A380-800'],[a.ground,{tug:true},'CLOSED'],
    [a.ground,{afterLanding:true},'ARRIVED']]){
    labels.length=0
    Object.assign(field,value)
    display.onBeforeRender()
    assert.equal(display.material.map.version,++last)
    assert.ok(labels.some(([str])=>str===expect))
    const [,x,,w]=labels.find(([str])=>str===a.fmc.flightNo)
    const [,right,,max]=labels.find(([str])=>str==='A380-800'||str==='747-8')
    assert.ok(x+w<right-max)
  }
})

test('20 • three suspended displays meet their carrier beam via paired metal brackets',()=>{
  const mounts=vertices(alloy).filter(v=>v.y>3.79)
  for(const x of [-17.035,-12,-7.172])for(const k of [-1,1]){
    const u=x+k*(x===-12?1.98:1.18)
    assert.ok(mounts.some(p=>Math.abs(p.x-u)<.05&&Math.abs(p.z+62)<.06))
  }
})

test('49 • curved leaf normals share a smooth seam along each half blade and UVs follow its midrib',()=>{
  const plant=lounge.root.getObjectByName('Lounge foliage')
  const {normal,uv}=plant.geometry.attributes
  for(let j=0;j<uv.count;j+=4){
    const v=i=>new T.Vector3().fromBufferAttribute(normal,j+i)
    assert.ok(Math.abs(v(0).length()-1)<1e-5)
    assert.equal(uv.getX(j),.5)
    assert.equal(uv.getX(j+3),.5)
    assert.equal(Math.abs(uv.getX(j+1)-.5),.5)
    if(j%36!==32)assert.ok(uv.getX(j+1)===1?v(3).distanceTo(v(4))<1e-5:v(0).distanceTo(v(7))<1e-5)
  }
  const shader={...T.ShaderLib.standard}
  plant.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/fwidth\(branch\)/)
})
