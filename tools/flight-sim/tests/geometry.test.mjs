import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {trucks,suspension} from '../src/sim/runway.js'
import {rad} from '../src/sim/regions.js'
import {footX,headX,steps,floorHeight} from '../src/sim/walk.js'

// Exercise the product meshes and transforms with local Three.js in Node.
// Substitute plain materials so the test does not need a DOM canvas.
const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {airstairs} from './src/render/airport-walk.js'
    export {captain} from './src/render/captain.js'
    export {makeWing,bending} from './src/render/wings.js'
    export {upholsteryBatch} from './src/render/upholstery.js'
    export {rounded} from './src/render/interior-materials.js'
    export {makeGear} from './src/render/undercarriage.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.glb':'binary','.bin':'binary'}
})
const {T,captain,airstairs,makeWing,bending,makeGear,upholsteryBatch,rounded}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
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

test('airport service lots clear each other, the light masts and the two concourses',async()=>{
  const {serviceLots}=await import('../src/render/service-lots.js')
  for(const [length,side] of [[3800,-1],[3000,1]]){
    const lots=serviceLots(length,side)
    assert.equal(new Set(lots.map(l=>l.type)).size,3)
    lots.forEach(({x,z,w,d},i)=>{
      assert.ok(Math.abs(x)-w/2>440&&Math.abs(x)+w/2<806)
      assert.ok(-z+d/2<500||length+z+d/2<350)
      for(const b of lots.slice(i+1))
        assert.ok(Math.abs(b.x-x)>(w+b.w)/2+3||Math.abs(b.z-z)>(d+b.d)/2+3)
    })
  }
})

test('skinned shoe soles clear stair risers and keep one planted foot in both directions',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const {model,pose}=await captain()
  const pos=model.geometry.attributes.position,p=new T.Vector3(),sole=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)<.04)sole.push(i)
  const run=(headX-footX)/steps,rise=floorHeight/steps
  for(const sign of [-1,1])for(let i=0;i<=128;i++){
    const x=footX+run*(14.5+i/64),height=(x-footX)*rise/run
    const facing=sign*Math.PI/2
    pose({zone:'stairs',x,height,phase:.76,blend:1,facing,time:0})
    model.position.set(x,height,0)
    model.rotation.y=Math.PI-facing
    model.updateMatrixWorld(true)
    let gap=Infinity
    for(const vertex of sole){
      model.getVertexPosition(vertex,p).applyMatrix4(model.matrixWorld)
      gap=Math.min(gap,p.y-rise*Math.ceil((p.x-footX)/run))
    }
    assert.ok(gap>=0&&gap<.001,'sole gap '+gap+' at '+x+' direction '+sign)
  }
})

test('passenger sleeves stay closed and palms and soles reach the reader, armrests and floor',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const roster=[[1,.884],[2,.947],[4,.86],[3,.976],[6,.895],[5,.933],[8,.913],[7,.942]]
  let poses=0,maxSole=0,maxHand=0,stretched=0,open=0
  for(const [id,size] of roster){
    const {model,pose,scanGrip,scanHand}=await captain(id)
    const {attributes:{position:p},index}=model.geometry
    const rest=[],points=[],weld=[],shared=new Map(),edges=new Map()
    // UV seams split vertex indices. Compare directed edges by position,
    // including the new inside lining at the wrist and trouser cuff.
    for(let i=0;i<p.count;i++){
      const v=new T.Vector3().fromBufferAttribute(p,i)
      rest.push(v)
      points.push(new T.Vector3())
      const key=v.toArray().join()
      if(!shared.has(key))shared.set(key,i)
      weld.push(shared.get(key))
    }
    for(let k=0;k<index.count;k++){
      const a=weld[index.getX(k)],b=weld[index.getX(k%3===2?k-2:k+1)]
      const key=Math.min(a,b)*p.count+Math.max(a,b)
      const edge=edges.get(key)||{a,b,len:rest[a].distanceTo(rest[b]),balance:0}
      edge.balance+=a<b?1:-1
      edges.set(key,edge)
    }
    for(const edge of edges.values())if(edge.balance)open++
    assert.equal(open,0,'open seam on person '+id)
    function check({phase=0,blend=0,scan=0,sit=0,bench=false}){
      poses++
      model.scale.setScalar(size*(bench?.985:1))
      pose({phase,blend,scan,sit,bench,seat:id%2?-.39:-1.855,bag:true,open:sit,time:phase})
      model.updateMatrixWorld(true)
      const foot=[1,1],centre=new T.Vector3()
      let underside=Infinity
      let count=0
      for(let i=0;i<p.count;i++){
        const {x,y}=rest[i]
        const point=model.getVertexPosition(i,points[i]).applyMatrix4(model.matrixWorld)
        if(y<.04)foot[+(x>0)]=Math.min(foot[+(x>0)],point.y)
        if(x>.229&&y>=.75&&y<=.905)underside=Math.min(underside,point.y)
        if(x>.229&&Math.abs(y-.867)<.038){
          centre.add(point)
          count++
        }
      }
      for(const {a,b,len} of edges.values()){
        if(len<.004||len>.12)continue
        const deformed=points[a].distanceTo(points[b])
        if(deformed>.07&&deformed>len*size*2.5)stretched++
      }
      assert.equal(stretched,0,'stretched clothing on person '+id)
      const palm=scanHand.clone().applyMatrix4(scanGrip.matrixWorld)
      if(scan===1||sit===1){
        maxHand=Math.max(maxHand,palm.distanceTo(centre.divideScalar(count)))
        assert.ok(maxHand<.012,'palm drift on person '+id)
      }
      if(scan===1)assert.ok(palm.distanceTo(new T.Vector3(.49,1.145,.145))<.002)
      if(sit===1){
        maxSole=Math.max(maxSole,...foot.map(Math.abs))
        assert.ok(maxSole<.001,'shoe clearance on person '+id)
        if(bench)assert.ok(Math.abs(palm.y-.755)<.004)
        else assert.ok(Math.abs(underside-(id%2?.7725:.800))<.003)
      }
    }
    for(let i=0;i<8;i++)check({phase:i*Math.PI/4,blend:1})
    for(let i=1;i<=4;i++){
      check({scan:i/4})
      check({sit:i/4})
    }
    check({sit:1,bench:true})
    const clone=await captain(id,model)
    assert.notEqual(clone.model.material,model.material)
    assert.equal(clone.model.material.map,model.material.map)
    assert.notEqual(clone.model.geometry.attributes.color.array,model.geometry.attributes.color.array)
    assert.notEqual(clone.scanGrip,scanGrip)
    const original=scanGrip.quaternion.clone()
    clone.pose({time:0,blend:0,phase:0,scan:1})
    assert.ok(scanGrip.quaternion.equals(original))
  }
  t.diagnostic(JSON.stringify({poses,open,stretched,maxSole,maxHand}))
})

test('both L1 sills connect the door to the carpet with no gap or exposed apron',()=>{
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})}
  try{
    for(const wide of [false,true]){
      const room=new T.Group()
      airstairs(room,wide,true)
      room.updateMatrixWorld(true)
      const ray=new T.Raycaster()
      for(let x=-3.04;x>=-(wide?3.59:3.29);x-=.009)for(const z of [-.5,0,.5]){
        ray.set(new T.Vector3(x,floorHeight+.1,-27.7+z),new T.Vector3(0,-1,0))
        const hit=ray.intersectObject(room,true)[0]
        assert.ok(hit&&Math.abs(hit.point.y-floorHeight)<.04,'gap at '+[wide,x,z])
      }
    }
  }finally{globalThis.document=previous}
})

test('facial detail stays in its assigned atlas cell for travellers and their waiting clones',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  let shared
  for(let id=1;id<=8;id++){
    const {model}=await captain(id)
    const clone=await captain(id,model)
    for(const actor of [model,clone.model]){
      const material=actor.material
      const shader={...T.ShaderLib.standard,uniforms:{}}
      material.onBeforeCompile(shader)
      const {portraitMap,portraitUV}=shader.uniforms
      shared??=portraitMap.value
      assert.equal(portraitMap.value,shared)
      assert.equal(portraitMap.value,material.portraitMap)
      assert.equal(shared.flipY,false)
      assert.equal(shared.colorSpace,T.SRGBColorSpace)
      assert.match(shader.vertexShader,/headLocal=vec3/)
      assert.match(shader.fragmentShader,/texture2D\(portraitMap/)
      // The feathered ellipse must have a gutter on all four sides.
      for(const x of [192-124,192+124])for(const y of [184-150,184+150]){
        const u=x+portraitUV.value.x,v=y+portraitUV.value.y
        assert.equal(Math.floor(u/264),(id-1)%4)
        assert.equal(Math.floor(v/320),Math.floor((id-1)/4))
        assert.ok(u%264>=4&&u%264<=260&&v%320>=4&&v%320<=316)
      }
    }
  }
})
