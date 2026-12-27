import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {axlesFor,trucksFor,wheelRadius} from '../src/sim/runway.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {makeGear} from './src/render/undercarriage.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,makeGear}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

for(const model of ['a380','b748'])test(model+' shares rolling buffers and keeps hoses fixed to the truck',()=>{
  const m=new Proxy({},{get:(o,key)=>o[key]??=new T.MeshStandardMaterial()})
  const gear=makeGear(m,model==='a380')
  const a={model,gear:1,pitch:0,bank:0,h:0,system:{},ground:{angle:Array(5).fill(.28),steer:.07,bodySteer:.08}}
  const buffers=new Set()
  for(const [i,[x,z]] of trucksFor(a).entries()){
    const root=new T.Group(),pose=gear(root,x,z,!x)
    pose(a,i,0)
    const leg=root.children[0],truck=leg.children[0]
    const axles=truck.children.filter(o=>o.isGroup)
    assert.equal(axles.length,axlesFor(a,x).length)
    if(x){
      const hose=truck.children.find(o=>o.material===m.carbon)
      assert.ok(hose.geometry.attributes.position.count>350)
      root.updateMatrixWorld(true)
      const old=hose.matrixWorld.clone()
      a.ground.angle[i]=1.9
      pose(a,i,0)
      root.updateMatrixWorld(true)
      assert.deepEqual(hose.matrixWorld,old)
    }else{
      const badge=leg.children.find(o=>o.material?.color?.getHex()===0xb01b25)
      badge.geometry.computeBoundingBox()
      const b=badge.geometry.boundingBox
      assert.ok(b.min.x<-.57&&b.max.x>.57)
    }
    for(const axle of axles){
      const tyre=axle.children.find(o=>o.material===m.rubber).geometry
      const rim=axle.children.find(o=>o.material===m.white).geometry
      tyre.computeBoundingBox()
      rim.computeBoundingBox()
      assert.ok(Math.abs(tyre.boundingBox.max.y-wheelRadius(!x,a))<1e-5)
      assert.ok(rim.boundingBox.max.y<tyre.boundingBox.max.y*.5)
      assert.ok(rim.boundingBox.max.x>tyre.boundingBox.max.x)
      buffers.add(tyre)
    }
  }
  assert.equal(buffers.size,2)
  const {width,height,data}=m.rubber.map.image
  const level=y=>data[(Math.floor(y*height)*width+45)*4]
  assert.ok(level(.5)>level(.5375))
})
