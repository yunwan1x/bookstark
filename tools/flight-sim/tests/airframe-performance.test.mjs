import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {jet} from '../src/sim/aero.js'

const {outputFiles}=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {airframe} from './src/render/aircraft.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty'}
})
const {T,airframe}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

function materialStubs(t){
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({}))
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  const stubs={DOMParser:class {parseFromString(){return {querySelectorAll:()=>[]}}},
    document:{createElement:()=>({getContext:()=>ctx})}}
  for(const [key,value] of Object.entries(stubs)){
    const old=globalThis[key]
    t.after(()=>{if(old)globalThis[key]=old;else delete globalThis[key]})
    globalThis[key]=value
  }
}

for(const model of ['b748','a380']){
  test(model+' shares mirrored wing buffers and keeps all local and world transforms exact',async t=>{
    materialStubs(t)
    const plane=airframe({model}),a=createFlight('takeoff',{model})
    await plane.ready
    const {root}=plane,fixed=[],pairs=new Map()
    root.traverse(o=>{
      if(o.isMesh&&!o.matrixAutoUpdate)fixed.push(o)
      if(!o.morphTargetInfluences)return
      if(!pairs.has(o.geometry))pairs.set(o.geometry,[])
      pairs.get(o.geometry).push(o)
    })
    assert.ok(fixed.length>=350)
    assert.ok(pairs.size>50)
    for(const pair of pairs.values()){
      assert.equal(pair.length,2)
      assert.notEqual(pair[0].morphTargetInfluences,pair[1].morphTargetInfluences)
      assert.equal(pair[0].material,pair[1].material)
    }

    // Compare the same posed aircraft, counting each source mesh once.
    // Also check the submitted triangle count of the new instanced blades.
    a.flaps=30
    a.system.spoiler=1
    plane.update(a,false,false)
    let meshes=0,triangles=0
    root.traverseVisible(o=>{
      if(!o.isMesh)return
      meshes++
      triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
    })
    assert.ok(meshes<=(model==='b748'?432:438),model+' meshes '+meshes+', triangles '+triangles)
    const blades=root.getObjectByName('Exterior windshield wipers')
    assert.equal(blades.count,96)
    assert.equal(blades.geometry.index.count/3*blades.count,3072)
    // Curved trailing edges, flap noses and linkage mounts add 1744
    // or 2404 source triangles. Preserve the original draw budget.
    assert.equal(triangles,model==='b748'?311512+1744:343616+2404)
    const lamps=root.getObjectByName('Wing root landing lights')
    assert.equal(lamps.children.filter(o=>o.isMesh).length,2)
    const lens=lamps.children.find(o=>o.isMesh&&o.material.emissiveIntensity===1&&o.material.emissive.getHex()===0xfff3d9)
    assert.ok(lens)
    for(const [bus,landing] of [[true,false],[false,true],[true,true]]){
      Object.assign(a.system,{bus,landing})
      plane.update(a,false,false)
      assert.equal(lens.material.emissiveIntensity,+(bus&&landing))
      assert.equal(lamps.children.filter(o=>o.isSprite&&o.visible).length,bus&&landing?4:0)
      assert.ok(lamps.children.every(o=>o.isSprite||o.visible))
    }

    const composed=new T.Matrix4(),view={position:new T.Vector3()}
    for(const [flaps,gear,load,stick] of [[0,0,1,0],[30,1,1.1,.78],[7,.47,-.32,-.9],
      [5,.036,1.65,.45],[.02,.8,.5,-.36],[0,0,0,0],[28,1,.21,.16]]){
      Object.assign(a,{flaps,gear,pitch:.12*stick,bank:.19*stick,yaw:.75*stick,
        x:268349*stick,s:2676554,h:gear===1?0:4100,time:a.time+.248})
      Object.assign(a.air,{lift:a.mass*jet.g*load,alpha:.13*stick,beta:-.05*stick,airspeed:120})
      Object.assign(a.system,{aileron:stick,spoiler:flaps===30?1:0,elevator:-stick,rudder:stick,
        reversePower:gear===1?.65:0,landing:gear===1,beacon:true,nav:true,bus:true})
      // Exercise unequal deflection on the shared geometry without stepping
      // the flight model. The renderer must use the two independent states.
      a.wings.tip=[1.96*load,1.96*load-.15*stick]
      a.ground.steer=stick*.4
      a.ground.bodySteer=stick*.2
      a.ground.angle.fill(stick*4)
      a.spool.fill(.62)
      plane.update(a,true,true)
      view.position.copy(root.position).add(new T.Vector3(44,65,74))
      plane.view(view)
      root.updateMatrixWorld(true)
      for(const o of fixed){
        composed.compose(o.position,o.quaternion,o.scale)
        assert.ok(composed.equals(o.matrix),'articulated part froze its local transform')
        assert.ok(composed.premultiply(o.parent.matrixWorld).equals(o.matrixWorld))
      }
      let asymmetric=false
      for(const pair of pairs.values()){
        const [left,right]=pair
        if(left.morphTargetInfluences.some((v,i)=>v!==right.morphTargetInfluences[i]))asymmetric=true
        for(const [index,mesh] of pair.entries()){
          const vertical=new T.Vector3(0,a.wings.tip[index],0)
          const weights=mesh.morphTargetInfluences
          if(weights.length===1)assert.equal(weights[0],vertical.y)
          else assert.deepEqual(weights,vertical.applyQuaternion(mesh.parent.quaternion.clone().invert()).toArray())
        }
      }
      assert.equal(asymmetric,stick!==0)
    }
  })
}
