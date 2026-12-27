import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {fixtures as blocks,levels as levelY} from '../src/sim/terminal.js'

const result=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export {captain} from './src/render/captain.js'
    export {terminalPeople} from './src/render/terminal-people.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.bin':'binary','.webp':'empty'}
})
const {T,captain,terminalPeople}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const root=new T.Group()
let update,sources,actors
test.before(async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  sources=await Promise.all([1,2,4,3,6,5,8,7].map(i=>captain(i)))
  root.position.set(-12,0,-92)
  update=terminalPeople(root,sources,new T.Texture(),{time:0})
  actors=root.children[0].children.filter(m=>m.isSkinnedMesh&&m.name!=='Road driver')
})
function frame(level,x,d,time=0){
  update({x:x-12,z:-92-d,time,first:true},level)
  root.updateMatrixWorld(true)
  return actors.filter(m=>m.visible)
}
test('independent rigs reuse scanned meshes, preserve faces and switch floors without double rendering',()=>{
  assert.equal(actors.length,20)
  const bone=sources[0].model.skeleton.getBoneByName('Spine')
  const saved=bone.quaternion.clone()
  for(const [level,x,d] of [[2,0,17],[2,0,50],[1,0,17],[0,0,86],[1,0,86],[2,0,65]]){
    const active=frame(level,x,d,4)
    assert.ok(active.length>1&&active.length<=20)
    for(const m of active){
      assert.notEqual(m.skeleton.getBoneByName('Spine'),bone)
      assert.ok(sources.some(s=>s.model.geometry===m.geometry))
      assert.ok(!sources.some(s=>s.model.material===m.material))
      assert.equal(m.position.y,levelY[level])
      assert.ok(Math.hypot(m.position.x-x,-m.position.z-d)<36.001)
      const shader={...T.ShaderLib.standard,uniforms:{}}
      m.material.onBeforeCompile(shader)
      assert.ok(shader.uniforms.portraitMap&&shader.uniforms.jacket)
      assert.ok(!shader.fragmentShader.includes('NaN'))
    }
  }
  assert.ok(bone.quaternion.equals(saved))
  assert.equal(frame(2,0,-90).length,0)
})
test('clerks, queue passengers and walking streams avoid obstacles',t=>{
  const jobs=new Set(),collisions=new Set()
  let seen=0
  for(const level of [0,1,2]){
    for(const d of [5,17,26,37,48,63,78,86,92])for(const x of [-43,-19,0,17,44]){
      for(const time of [0,13.4,73]){
        for(const m of frame(level,x,d,time)){
          jobs.add(m.name)
          if(m.name==='Terminal seated')continue
          const a=m.position.x,b=-m.position.z
          seen++
          for(const [u,v,w,h] of blocks[level])
            if(Math.abs(a-u)<w+.25&&Math.abs(b-v)<h+.25)
              collisions.add([level,m.name,a,b,u,v].join(','))
        }
      }
    }
  }
  t.diagnostic(seen+' non-seated samples')
  assert.deepEqual([...collisions],[])
  assert.equal(jobs.size,7)
})
test('cases have four grounded wheels, moving grips and separate contact shadows',t=>{
  const wheels=root.getObjectByName('Spinner wheels')
  const cases=root.getObjectByName('Terminal luggage and housekeeping')
  const contacts=root.getObjectByName('Terminal contacts')
  const m=new T.Matrix4(),point=new T.Vector3()
  let rolling=0
  for(const [level,x,d] of [[2,0,17],[2,0,66],[1,0,17],[0,0,86],[1,0,86]]){
    for(let i=0;i<14;i++){
      const active=frame(level,x,d,i*.875)
      const bags=wheels.count/4
      rolling+=bags
      assert.equal(contacts.count,active.length*2+bags)
      for(const pool of [wheels,cases,contacts]){
        for(let k=0;k<pool.count;k++){
          pool.getMatrixAt(k,m)
          assert.ok(m.elements.every(Number.isFinite))
          point.setFromMatrixPosition(m)
          if(pool===wheels)assert.ok(Math.abs(point.y-levelY[level]-m.elements[5]/2)<.00001)
          if(pool===contacts)assert.ok(Math.abs(point.y-levelY[level]-.0125)<.001)
        }
      }
    }
  }
  assert.ok(rolling>150)
  t.diagnostic(rolling+' moving or waiting cases and carts')
})

test('the grip meets the scanned palm during turns and both trolley hands follow its bar',t=>{
  const equipment=root.getObjectByName('Terminal luggage and housekeeping')
  const modelSamples=new Map(),v=new T.Vector3(),palm=new T.Vector3(),m=new T.Matrix4()
  let cases=0,carts=0,worst=0
  function check(point,side,model){
    if(!modelSamples.has(model.geometry)){
      const points=model.geometry.attributes.position,indices=[[],[]]
      for(let j=0;j<points.count;j++){
        if(Math.abs(points.getX(j))>.229&&Math.abs(points.getY(j)-.867)<.038)
          indices[+(points.getX(j)>0)].push(j)
      }
      modelSamples.set(model.geometry,indices)
    }
    const selected=modelSamples.get(model.geometry)[+(side>0)]
    assert.ok(selected.length)
    palm.set(0,0,0)
    for(const j of selected)palm.add(model.getVertexPosition(j,v))
    palm.divideScalar(selected.length).applyMatrix4(model.matrixWorld)
    worst=Math.max(worst,palm.distanceTo(point.applyMatrix4(root.matrixWorld)))
  }
  for(const time of [0,2,8.5,17,22,45,46.5,47.5,48,83,130]){
    const people=frame(2,time<22?0:42,17,time)
    for(let i=0;i<equipment.count;i++){
      equipment.getMatrixAt(i,m)
      const h=m.elements[5]
      if(Math.abs(h-.034)>.0001&&Math.abs(h-.038)>.0001)continue
      const point=new T.Vector3().setFromMatrixPosition(m)
      const nearest=people.reduce((a,b)=>a.position.distanceTo(point)<b.position.distanceTo(point)?a:b)
      if(h<.036){
        check(point,-1,nearest)
        cases++
      }else{
        assert.equal(nearest.name,'Terminal cleaner')
        for(const side of [-1,1])check(new T.Vector3(side*.5,0,0).applyMatrix4(m),side,nearest)
        carts++
      }
    }
  }
  t.diagnostic(JSON.stringify({cases,carts,worst}))
  assert.ok(cases>12&&carts>2&&worst<.035)
})

test('rolling accessories keep clear of the three storeys’ fixture footprints',t=>{
  const wheels=root.getObjectByName('Spinner wheels'),m=new T.Matrix4(),p=new T.Vector3()
  let samples=0
  const hits=new Set()
  for(const level of [0,1,2])for(const d of [5,17,53,61,86]){
    for(const x of [-43,-13,13,43])for(const time of [0,15,38.5,45,69,98]){
      frame(level,x,d,time)
      for(let i=0;i<wheels.count;i++){
        wheels.getMatrixAt(i,m)
        p.setFromMatrixPosition(m)
        samples++
        for(const [u,v,w,h] of blocks[level])
          if(Math.abs(p.x-u)<w+.065&&Math.abs(p.z+v)<h+.065)
            hits.add([level,p.x.toFixed(2),(-p.z).toFixed(2),u,v].join(','))
      }
    }
  }
  t.diagnostic(samples+' wheel centres')
  assert.deepEqual([...hits],[])
})

test('guests share the physical seats in the restaurant and lounge',()=>{
  const seated=(x,d)=>frame(2,x,d).filter(m=>m.name==='Terminal seated'&&-m.position.z>19)
  const dinner=seated(12.5,24)
  assert.equal(dinner.length,5)
  for(const m of dinner){
    const x=m.position.x,d=-m.position.z
    assert.ok(blocks[2].some(([u,v,w,h])=>Math.abs(u-x)<.001&&Math.abs(v-d)<.001&&w<.34&&h<.36))
  }
  const lounge=seated(-41,24)
  assert.equal(lounge.length,2)
  assert.ok(lounge.every(m=>Math.abs(m.rotation.y)===Math.PI/2))
})

import {motion,passing,car} from '../src/render/terminal-traffic.js'
test('R18 • drivers follow the right-hand seat, head below roof, with no duplicate visible at B1',t=>{
  const cars=[],kit={hk:true,car:c=>cars.push(c)}
  car(kit,9.54,105.085,Math.PI/2,0,true,1)
  passing(kit,1)
  const active=()=>root.children[0].children.filter(m=>m.name==='Road driver'&&m.visible)
  const head=[],shoes=[],checked=new Set()
  let samples=0
  for(let f=0;f<16;f++){
    const time=1+f*.37
    update({x:-3,z:-193,time,first:true},1,cars)
    root.updateMatrixWorld(true)
    const visible=active()
    assert.ok(visible.length>=1&&visible.length<=6)
    for(const actor of visible){
      const {x,y,z}=actor.position
      const c=cars.find(c=>Math.abs(motion(c,time).u+.178-x)<.001)
      assert.ok(c&&Math.abs(c.d+z-.394)<.001)
      const skull=actor.skeleton.getBoneByName('Head')
      const p=new T.Vector3().setFromMatrixPosition(skull.matrixWorld)
      const h=p.y-y
      assert.ok(h>.94&&h<(c.wagon?1.41:1.34),h)
      head.push(h)
      if(!checked.has(actor.geometry)){
        checked.add(actor.geometry)
        const p=new T.Vector3(),a=actor.geometry.attributes.position
        let low=10,high=0
        for(let i=0;i<a.count;i++){
          actor.getVertexPosition(i,p)
          low=Math.min(low,p.y*actor.scale.y)
          high=Math.max(high,p.y*actor.scale.y)
        }
        shoes.push([low,high])
      }
      samples++
    }
  }
  t.diagnostic(JSON.stringify({samples,shoes,neck:[Math.min(...head),Math.max(...head)]}))
  assert.ok(samples>20)
  for(const [low,high] of shoes){
    assert.ok(low>.184,'sole below cabin floor '+low)
    assert.ok(high<1.447,'head protrudes through roof '+high)
  }
  frame(0,0,38)
  assert.equal(active().length,0)
})

test('R18 · waiting groups flank each belt without exceeding the original actor pool',()=>{
  for(const s of [-1,1]){
    const group=frame(1,17*s,52,4.25)
    assert.ok(group.length<=20)
    const waiting=group.filter(m=>m.name==='Terminal waiting'&&m.position.x*s>6&&
      Math.abs(m.position.z+52)<5)
    assert.ok(waiting.length>=9)
    for(const m of waiting){
      const p=m.position
      assert.ok(Math.abs(p.z+52)>3.7)
      for(const other of waiting)if(m!==other)assert.ok(p.distanceTo(other.position)>1)
      for(const [u,d,w,h] of blocks[1])assert.ok(Math.abs(p.x-u)>=w+.28||Math.abs(p.z+d)>=h+.28)
    }
  }
})
