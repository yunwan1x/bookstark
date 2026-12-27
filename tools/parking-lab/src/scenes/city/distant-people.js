import {batch,upload} from './crowd-batch.js'
import * as T from 'three'
import {clamp} from './route.js'
import {seed,coat} from './roster.js'
import {rand} from './geom.js'
import {contact} from './hero-gear.js'

// Eight equally spaced samples from the original walk plus reading,
// sitting and waving. All instances of an appearance use the same geometry
// and pose texture. The only per-person animation data is eleven weights.
const capacity=48
const matrix=new T.Matrix4(),scale3=new T.Vector3(),tint=new T.Color()
const pose={morphTargetInfluences:new Float32Array(11)}
const weights=pose.morphTargetInfluences
export function distantPeople(scene,model){
  if(!model)return
  const root=new T.Group(),looks=new Map()
  root.name='远景行人'
  scene.add(root)
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0x101112,
    map:model.scene.children[0].material.map,alphaTest:.4})
  // Keep the same clothing tint while leaving skin and hair alone.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float _cloth;\n'+shader.vertexShader.replace('#include <color_vertex>',
      T.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;',
        'vColor.rgb *= mix(vec3(1.),instanceColor.rgb,_cloth);'))
  }
  const shadow=new T.MeshBasicMaterial({color:0x151820,vertexColors:true,transparent:true,depthWrite:false})
  const ground=batch(root,contact(),shadow,196,'Distant contact')
  model.scene.updateMatrixWorld(true)
  model.scene.traverse(o=>{
    if(!o.isMesh||o.geometry.morphAttributes.position?.length!==11)return
    const mesh=batch(root,o.geometry,material,capacity,'Distant pedestrian '+o.name)
    // Compile the same colour variant before and after the first actor.
    mesh.setColorAt(0,tint)
    mesh.setMorphAt(0,pose)
    mesh.castShadow=mesh.receiveShadow=true
    looks.set(o.name,{mesh,bind:o.matrixWorld,stride:o.userData.stride})
  })
  for(const mesh of root.children)scene.userData.cityBatches?.add(mesh)
  return {
    begin(){
      for(const {mesh} of looks.values())mesh.count=0
      ground.count=0
    },
    add(key,id,frame,yaw,t,walk,wave,options){
      const role=options.delivery?key==='resident'?'courier':'rider':key
      const look=looks.get(role)
      if(!look||look.mesh.count===capacity)return false
      const {mesh,bind,stride}=look,i=mesh.count++,n=seed(id)
      const scale=options.scale??(.95+.068*rand(n,7))
      const metres=options.phase??(t*(options.speed??1.25))
      const f=T.MathUtils.euclideanModulo(metres/(scale*stride)+rand(n,47),1)*8
      const first=Math.floor(f),mix=f-first,sit=clamp(+options.sit||0)
      const walking=clamp(walk)*(1-sit),standing=1-walking-sit
      const screen=clamp(+options.phone||0)
      weights.fill(0)
      weights[first]=walking*(1-mix)
      weights[(first+1)%8]=walking*mix
      weights[8]=standing*screen
      weights[9]=sit
      weights[10]=standing*(1-screen)*clamp(+wave||0)
      mesh.setMorphAt(i,pose)
      matrix.makeRotationY(Math.PI-frame.yaw-yaw).scale(scale3.setScalar(scale))
      matrix.setPosition(frame.x,frame.y+.002,frame.z)
      if(ground.count<ground.instanceMatrix.count)ground.setMatrixAt(ground.count++,matrix)
      mesh.setMatrixAt(i,matrix.multiply(bind))
      mesh.setColorAt(i,tint.setHex(coat(key,n,options.delivery)).multiplyScalar(options.delivery&&key!=='resident'?1.56:1.15))
      return true
    },
    end(){
      for(const {mesh} of looks.values())upload(mesh)
      upload(ground)
    },
    dispose(){
      for(const mesh of root.children)scene.userData.cityBatches?.delete(mesh)
      root.removeFromParent()
      for(const {mesh} of looks.values())mesh.dispose()
      ground.geometry.dispose()
      ground.dispose();shadow.dispose();material.dispose()
    }
  }
}
