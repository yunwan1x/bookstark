import * as T from 'three'
import {batch,upload} from './crowd-batch.js'
import {rise} from './route.js'
import {rand} from './geom.js'
import {nearRiders} from './cycle-flow.js'

const coats=[0xf5bc68,0xa7382d,0x5991b1,0x338b74,0xd15952,0x406d9f,0xe8e6d9,0x6d615d,
  0x73a293,0xc3a085,0x445462,0xccc1ab,0x78a274,0x5488a5,0xa2976d,0x76444b]
const caps=[0xf2f0e8,0x293644,0xd7e5e1,0x973c33,0xf0e3c8,0x368ba0,0xe8e9ed,0x414549]
const tint=new T.Color(),shell=new T.Color(),world=new T.Matrix4()
const pack=(a,b)=>Math.round(a*1023)*1024+Math.round(b*1023)

// The normalised base pose is riding at zero crank angle. Each bank
// contains one revolution. Only the second bank has a planted left foot,
// keeping the right shoe on its pedal even when the traffic light changes.
function sample(weights,steps,phase,motion,glance){
  const u=T.MathUtils.euclideanModulo(phase/(2*Math.PI),1)*steps
  const a=Math.floor(u),b=(a+1)%steps,f=u-a
  weights.fill(0)
  if(a)weights[a-1]+=(1-f)*motion
  if(b)weights[b-1]+=f*motion
  weights[steps-1+a]+=(1-f)*(1-motion)
  weights[steps-1+b]+=f*(1-motion)
  weights[2*steps-(glance<0?1:0)]=Math.abs(glance)
}

export function cyclePeople(scene,model){
  if(!model)return
  const root=new T.Group(),looks=new Map()
  root.name='近景骑行者'
  scene.add(root)
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0x111318,
    map:model.scene.children[0].material.map,alphaTest:.4})
  // Store jacket and helmet in the same per-instance colour buffer. Both
  // tints follow the instance when a mirror compacts the batch.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float _cloth, _shell;\n'+shader.vertexShader.replace('#include <color_vertex>',
      T.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;',`
        vColor.rgb *= mix(vec3(1.),floor(instanceColor.rgb / 1024.) / 1023.,_cloth);
        vColor.rgb *= mix(vec3(1.),mod(instanceColor.rgb,1024.) / 1023.,_shell);
      `))
  }
  model.scene.updateMatrixWorld(true)
  model.scene.traverse(o=>{
    if(!o.isMesh)return
    const steps=o.userData.steps
    if(o.geometry.morphAttributes.position?.length!==2*steps+1)return
    const mesh=batch(root,o.geometry,material,nearRiders,'Cyclist '+o.name)
    const pose={morphTargetInfluences:new Float32Array(2*steps+1)}
    // Compile the same colour variant before and after the first actor.
    mesh.setColorAt(0,tint)
    mesh.setMorphAt(0,pose)
    mesh.castShadow=mesh.receiveShadow=true
    scene.userData.cityBatches?.add(mesh)
    looks.set(o.name,{mesh,bind:o.matrixWorld,steps,pose})
  })
  return {
    begin(){for(const {mesh} of looks.values())mesh.count=0},
    add(id,frame,vehicle,delivery,t,speed,phase){
      const n=Math.floor(rand(id,37)*16384)
      const key=(vehicle.powered?'scooter_':'bicycle_')+(delivery||n%2?'resident':'visitor')
      const look=looks.get(key)
      if(!look||look.mesh.count>=nearRiders)return false
      const {mesh,bind,steps,pose}=look,i=mesh.count++
      const riding=rise(.12,1.45,speed)
      const glance=Math.sin(t*.87+n*2.39)*(.72-.58*riding)
      sample(pose.morphTargetInfluences,steps,phase,riding,glance)
      mesh.setMorphAt(i,pose)
      mesh.setMatrixAt(i,world.multiplyMatrices(frame,bind))
      tint.setHex(delivery?0xffc634:coats[n%coats.length])
      shell.setHex(delivery?0xffbc25:caps[Math.floor(rand(n,23)*caps.length)])
      tint.setRGB(pack(tint.r,shell.r),pack(tint.g,shell.g),pack(tint.b,shell.b))
      mesh.setColorAt(i,tint)
      return true
    },
    end(){for(const {mesh} of looks.values())upload(mesh)},
    dispose(){
      root.removeFromParent()
      for(const {mesh} of looks.values()){
        scene.userData.cityBatches?.delete(mesh)
        mesh.dispose()
      }
      material.dispose()
    }
  }
}
