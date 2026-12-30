import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {openCourse} from '../src/courses/catalog.js'
import {buildStage,adjustGlass} from '../src/scene/stage.js'
import {glassOptions,mirrors,mirror} from '../src/model/optics.js'
import {viewOf} from '../src/scene/cameras.js'
import {glassInFrame} from '../src/scene/prune.js'

const {record:b}=openCourse('merge')
const bytes=readFileSync(new URL('../assets/vehicles.glb',import.meta.url))
const library=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
const stage=buildStage(library,null,b,b.glass)
const surface=id=>stage.mounts[id].getObjectByName('MirrorSurface_'+id)
const camera=new T.PerspectiveCamera()
function project(f,key,config,aspect){
  const shot=viewOf(f,key,config)
  camera.aspect=aspect
  camera.fov=shot.fov;camera.near=key==='wheel'?.154:.095;camera.far=180
  camera.position.copy(shot.pos);camera.lookAt(shot.at)
  camera.updateMatrixWorld();camera.updateProjectionMatrix()
  return new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
}
test('the wheel camera keeps the visible left rim and skips the overhead mirror',()=>{
  const f=b.frames[344]
  stage.setFrame(f)
  for(const aspect of [1419/798,795/447,16/9]){
    const vp=project(f,'wheel',b.glass,aspect)
    assert.equal(glassInFrame(surface('left'),vp),true)
    assert.equal(glassInFrame(surface('center'),vp),false)
    assert.equal(glassInFrame(surface('right'),vp),false)
    const driver=project(f,'driver',b.glass,aspect)
    assert.equal(glassInFrame(surface('center'),driver),true)
  }
})
test('a rejected glass mesh is entirely outside a common clip plane at all eye limits',()=>{
  // Test every vertex in homogeneous coordinates, independently of the
  // Three.js bounding volumes. A single common plane proves that none of
  // the edges or triangle interiors can cross into the image either.
  const p=new T.Vector4()
  let removed=0,present=0
  for(const e of [-1,0,1])for(const t of [-1,0,1]){
    const config=glassOptions(b,{eyeX:e*.07,eyeY:e<0?-.06:e*.08,eyeZ:t*.1,mirrorYaw:t*6,mirrorPitch:e*7})
    for(const id of mirrors)adjustGlass(stage.mounts[id],id,mirror(id,config).orientation)
    for(const i of [0,149,344,657,960]){
      const f=b.frames[i]
      stage.setFrame(f)
      for(const key of ['driver','wheel','shoulder'])for(const aspect of [1.2,16/9,2.2]){
        const vp=project(f,key,config,aspect)
        for(const id of mirrors){
          const mesh=surface(id)
          if(glassInFrame(mesh,vp)){present++;continue}
          const a=mesh.geometry.getAttribute('position')
          let common=63
          for(let j=0;j<a.count;j++){
            p.set(a.getX(j),a.getY(j),a.getZ(j),1).applyMatrix4(mesh.matrixWorld).applyMatrix4(vp)
            common&=(p.x<-p.w?1:0)|(p.x>p.w?2:0)|(p.y<-p.w?4:0)|(p.y>p.w?8:0)|(p.z<-p.w?16:0)|(p.z>p.w?32:0)
          }
          assert.ok(common,key+' '+id+' '+i)
          removed++
        }
      }
    }
  }
  console.log('lens frustum tests',present+removed,'kept',present,'rejected',removed)
  assert.ok(present>100&&removed>100)
})

import {depthGeometry,vehicleDepth} from '../src/scene/shadow-body.js'
test('shadow packets retain each vertex of every face across GLB seams',()=>{
  let faces=0,before=0,after=0
  const batches=new Set()
  stage.hero.traverse(parent=>{
    const input=parent.children.filter(o=>o.isMesh).map(o=>o.geometry)
    const key=input.map(g=>g.id).join('/')
    if(!key||batches.has(key))return
    batches.add(key)
    const packet=depthGeometry(input),merged=packet.attributes.position
    const index=packet.index.array
    let n=0
    for(const g of input){
      const pos=g.attributes.position
      before+=pos.count
      for(let j=0;j<(g.index?.count??pos.count);j++){
        const p=g.index?.getX(j)??j,q=index[n++]
        if(pos.getX(p)!==merged.getX(q)||pos.getY(p)!==merged.getY(q)||pos.getZ(p)!==merged.getZ(q))
          assert.fail('altered position on '+parent.name+' index '+j)
      }
    }
    assert.equal(n,index.length)
    faces+=n/3;after+=merged.count
    packet.dispose()
  })
  console.log('unique hero geometry, faces / vertices before / after',faces,before,after)
  assert.ok(after<.93*before)
})
test('changing views, models, wheels and turn signals keeps a physical depth pass',()=>{
  for(const id of ['merge','overhang','encounter']){
    const {record,cache}=openCourse(id)
    const stage=buildStage(library,null,record,record.glass)
    stage.root.updateMatrixWorld(true)
    const depth=vehicleDepth(stage,new T.MeshBasicMaterial())
    const records=id==='overhang'?[record,cache.read({variant:2}),record]:[record]
    for(const r of records)for(const i of [0,205,348,540,744]){
      stage.setFrame(r.frames[i])
      for(const traffic of stage.traffic?[true,false]:[false]){
        const expected=new Map(),actual=new Map()
        function add(m,o){
          const key=o.matrixWorld.elements.join('/')
          m.set(key,(m.get(key)||0)+(o.geometry.index?.count??o.geometry.attributes.position.count))
        }
        ;(traffic?stage.traffic:stage.hero).traverseVisible(o=>{
          if(o.isMesh&&!o.material.transparent&&!o.userData.noShadow&&o.material.name!=='Joint')add(expected,o)
        })
        const packet=depth.select(traffic)
        for(const o of packet.children)add(actual,o)
        assert.deepEqual(actual,expected)
        if(i===348)console.log('depth draws',id,r.car.id,traffic,packet.children.length)
      }
    }
    depth.dispose()
  }
})


test('a stationary hold invalidates on control changes and moving neighbours',async()=>{
  const {unchangedVehicle}=await import('../src/scene/prune.js')
  const {record:o}=openCourse('overhang')
  const f=o.frames[950]
  assert.ok(unchangedVehicle(f,o.frames[972]))
  for(const change of [{model:'golf'},{x:.1},{pitch:.1},{yaw:.1},{wheel:1},{speed:.1},{brake:.12},
    {gas:.01},{gear:'R'},{flash:1},{roll:[1,2,3,4]},{front:[.1,0]},{traffic:[{}]}]){
    assert.equal(unchangedVehicle(f,{...f,...change}),false,Object.keys(change)[0])
  }
  assert.equal(unchangedVehicle(b.frames[344],b.frames[344]),false)
})
