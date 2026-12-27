import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {desks} from '../src/sim/gate-layout.js'

const bundle=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export {fittings} from './src/render/gate-fittings.js'
    export {wayfinding} from './src/render/gate-signs.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty'}
})
const {T,fittings,wayfinding}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const root=new T.Group(),signs=[],texture=new T.Texture()
const floor=new T.Mesh()
floor.name='Departures terrazzo'
floor.material.userData.textures=[texture]
root.add(floor)
fittings({root,maps:[,,, (name,options)=>new T.MeshStandardMaterial({name,...options})],
  glass:{quad(){}},lit(){},solid(){},rod(){},sign:(...q)=>signs.push(q)})
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b)
test('41 • both honed counters reuse aggregate, fit desk bounds and meet cable trays',()=>{
  const counters=root.getObjectByName('Honed stone counters')
  assert.equal(counters.material.map,texture)
  assert.equal(counters.material.roughness,.35)
  const points=object=>{
    const {position:p}=object.geometry.attributes
    return Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i))
  }
  for(const [x,z,w,d] of desks){
    const top=points(counters).filter(p=>Math.abs(p.x-x)<3)
    const tray=points(root.getObjectByName('Gate mouldings')).filter(p=>Math.abs(p.x-x)<w+.001&&p.y>1.05&&p.y<1.09&&p.z>z+.44)
    const box=new T.Box3().setFromPoints(top),channel=new T.Box3().setFromPoints(tray)
    close(box.min.x,x-w);close(box.max.x,x+w)
    close(box.max.y,1.088);close(box.min.y,1.04)
    close(channel.max.y,box.max.y);close(channel.min.z,box.max.z)
    assert.ok(channel.max.z<z+d&&box.min.z>z-d)
  }
})

test('42 • workstation views have dedicated atlas cells, flight updates and no lost repeaters',t=>{
  const staff=signs.filter(q=>q[2]===1.405)
  assert.deepEqual(staff.map(q=>q[0]),['deskList','deskCabin','deskList','deskCabin'])
  assert.equal(signs.filter(q=>q[0]==='flight').length,6)
  const doc=globalThis.document,labels=[]
  const ctx=new Proxy({fillText:(...q)=>labels.push(q)},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  const a={region:{id:'hk'},ground:{stand:0},fmc:{flightNo:'CX748'},model:'b748'}
  const art=new T.Group(),atlas=wayfinding(art,a)
  for(const key of [0,1,2,3,'deskList','deskCabin','flight'])atlas.sign(key,0,0,0,1,1)
  atlas.finish()
  const display=art.children[0],uv=display.geometry.attributes.uv
  const cells=[]
  for(let i=0;i<uv.count;i+=4){
    const l=uv.getX(i),r=uv.getX(i+2),b=uv.getY(i),t=uv.getY(i+2)
    assert.ok(0<=l&&l<r&&r<=1&&0<=b&&b<t&&t<=1)
    for(const [x,y,u,v] of cells)assert.ok(x>=r||y<=l||u>=t||v<=b)
    cells.push([l,r,b,t])
  }
  assert.equal(cells.length,7)
  labels.length=0
  a.fmc.flightNo='NH100'
  display.onBeforeRender()
  assert.equal(labels.filter(([n,x,y])=>n==='NH100'&&x>=960&&y>768).length,2)
})
