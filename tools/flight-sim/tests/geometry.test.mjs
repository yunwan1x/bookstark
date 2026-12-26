import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {trucks,suspension} from '../src/sim/runway.js'
import {rad} from '../src/sim/regions.js'

// Exercise the product meshes and transforms with local Three.js in Node.
// Substitute plain materials so the test does not need a DOM canvas.
const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {makeWing,bending} from './src/render/wings.js'
    export {upholsteryBatch} from './src/render/upholstery.js'
    export {rounded} from './src/render/interior-materials.js'
    export {makeGear} from './src/render/undercarriage.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty'}
})
const {T,makeWing,bending,makeGear,upholsteryBatch,rounded}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const mats=new Proxy({},{get:(o,key)=>o[key]??=new T.MeshBasicMaterial()})

test('moving wing panels bend vertically without drifting off their hinges',()=>{
  for(const side of [-1,1]){
    const root=new T.Group(),wing=makeWing(root,mats,side)
    const a=createFlight('takeoff')
    a.system.spoiler=1
    const positions=load=>{
      wing(a,load)
      root.updateMatrixWorld()
      const points=[]
      root.traverse(obj=>{
        if(obj.morphTargetInfluences?.length!==3)return
        for(let i=0;i<obj.geometry.attributes.position.count;i+=5){
          const v=obj.getVertexPosition(i,new T.Vector3())
          points.push({v:v.applyMatrix4(obj.matrixWorld),x:obj.geometry.attributes.position.getX(i)})
        }
      })
      return points
    }
    for(const deflection of [-1,1]){
      a.system.aileron=deflection
      const rest=positions(0),flex=positions(1.96)
      assert.ok(rest.length>200)
      for(const [i,{v,x}] of rest.entries()){
        v.y+=1.96*bending(x)
        assert.ok(v.distanceTo(flex[i].v)<.001)
      }
    }
  }
})

test('the lowest rendered tyre is tangent to the runway while rotating',()=>{
  const root=new T.Group(),gear=makeGear(mats),a=createFlight()
  const mounts=trucks.map(([x,z])=>gear(root,x,z,!x))
  for(const pitch of [0,5,10])for(const bank of [0,4,-7]){
    a.pitch=pitch*rad;a.bank=bank*rad
    const pose=suspension(a)
    root.position.y=pose.height
    root.rotation.set(a.pitch,0,-a.bank,'YXZ')
    mounts.forEach((update,i)=>update(a,i,pose.extension[i]))
    root.updateMatrixWorld()
    let y=Infinity
    const p=new T.Vector3()
    root.traverse(obj=>{
      if(obj.material!==mats.rubber)return
      const pos=obj.geometry.attributes.position
      for(let i=0;i<pos.count;i++)y=Math.min(y,p.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld).y)
    })
    assert.ok(Math.abs(y)<.01,'minimum tyre height '+y)
  }
})

test('each scissor link stays pinned at full droop and compression',()=>{
  const root=new T.Group(),a=createFlight()
  const update=makeGear(mats)(root,0,-27,true)
  for(const extension of [-.15,0,.09,.18]){
    update(a,4,extension)
    const parts=[]
    root.traverse(mesh=>{
      if(mesh.geometry?.parameters?.height===.55)parts.push(mesh)
    })
    assert.equal(parts.length,4)
    for(let i=0;i<4;i+=2){
      const [top,bot]=parts.slice(i,i+2)
      const high=top.localToWorld(new T.Vector3(0,-.275,0))
      const low=bot.localToWorld(new T.Vector3(0,.275,0))
      assert.ok(high.distanceTo(low)<.0001)
    }
  }
})

test('interior panel bevels fit their mechanical bounds and retain valid UVs',()=>{
  for(const [w,h,d,r] of [[28,18,3,1.12],[9,278,27,3],[7,10,6,2],[1,1,1,.16]]){
    const geo=rounded(w,h,d,r)
    geo.computeBoundingBox()
    const size=geo.boundingBox.getSize(new T.Vector3())
    assert.ok(size.distanceTo(new T.Vector3(w,h,d))<.0001)
    for(const v of geo.attributes.uv.array)assert.ok(v>=-.0001&&v<=1.0001)
    for(const v of geo.attributes.normal.array)assert.ok(Number.isFinite(v))
  }
})

test('seat detail changes keep every row, tint and transform while walking',()=>{
  const root=new T.Group()
  root.userData.rows=[]
  const batch=upholsteryBatch(root,(_,options)=>new T.MeshStandardMaterial(options))
  for(let row=0;row<28;row++){
    batch.add('back',.46,.99,row,.54,.75,.19,.14,row%2?0xff0000:0x0000ff)
  }
  batch.build()
  assert.equal(root.children.length,2)
  const [near,far]=root.children
  assert.ok(near.geometry.index.count>far.geometry.index.count)
  for(const z of [-20,0,11,11.1,28,50,12]){
    root.userData.rows[0](z)
    const ids=new Set(),m=new T.Matrix4(),color=new T.Color()
    for(const part of root.children){
      assert.equal(part.visible,part.count>0)
      for(let i=0;i<part.count;i++){
        part.getMatrixAt(i,m)
        part.getColorAt(i,color)
        const row=m.elements[14]
        ids.add(row)
        assert.equal(part===near,Math.abs(row-Math.round(z*2)/2)<6.2)
        assert.equal(color.getHex(),row%2?0xff0000:0x0000ff)
      }
    }
    assert.equal(ids.size,28)
    assert.equal(near.count+far.count,28)
  }
})
