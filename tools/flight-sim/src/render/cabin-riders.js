import {seatedSources} from './cabin-beams.js'
import {indoorAir} from './cabin-air.js'
import * as T from 'three'
import {upperRise} from '../sim/walk.js'
import {riders,upperPassengers,party,riderLight,riderMotion} from '../sim/cabin-riders.js'
import {captain} from './captain.js'
import {group,mesh} from './primitives.js'

// Attach to the pelvis so the lap strap stays seated when the torso leans.
export function lapBelt(model,compact=false){
  const hip=model.skeleton.getBoneByName('Pelvis')
  const belt=group(hip)
  belt.name='lap-belt'
  const width=compact?.218:.251
  const points=[[-width,-.076,.005],[-.154,.039,.118],[0,.061,.147],[.154,.039,.118],[width,-.076,.005]]
  const pos=[],index=[]
  for(const [i,[x,y,z]] of points.entries()){
    pos.push(x,y-.021,z+.008,x,y+.021,z-.008)
    const j=i*2
    if(i)index.push(j-2,j,j-1,j-1,j,j+1)
  }
  const strap=new T.BufferGeometry()
  strap.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  strap.setIndex(index)
  strap.computeVertexNormals()
  mesh(belt,strap,new T.MeshLambertMaterial({color:0x242b38,side:T.DoubleSide}))
  mesh(belt,new T.BoxGeometry(.073,.051,.018),new T.MeshStandardMaterial({color:0xa6abb0,metalness:.6,roughness:.34}),.018,.06,.151)
  return belt
}

// Independently lit actors share skin textures with the terminal queue.
// Keep the face shader and its cache key, attenuating only the exterior
// direct component. The strip contribution rotates with the aircraft.
function seatLighting(material,up){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-seated-light'
  material.onBeforeCompile=function(shader,...args){
    before.call(this,shader,...args)
    shader.uniforms.seatUp=up
    shader.fragmentShader='uniform vec3 seatUp;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        float upper=.5+.5*dot(inverseTransformDirection(normal,viewMatrix),seatUp);
        vec3 fill=mix(vec3(.107,.094,.078),vec3(.303,.275,.218),upper);
        outgoingLight+=diffuseColor.rgb*fill;
        #include <opaque_fragment>`)
  }
}

export async function cabinRiders(cabin,daylight,sources,aircraft='b748'){
  daylight=cabin.userData.cabinDay??daylight
  const root=group(cabin)
  root.name='seated-travellers'
  root.visible=false
  const originals=await Promise.all(party.map(([id],i)=>sources?.[i]||captain(id)))
  const up=cabin.userData.cabinUp??{value:new T.Vector3(0,1,0)}
  const actors=await Promise.all([...riders,...upperPassengers[aircraft]].map(async (seat,i)=>{
    const {x,z,scale,id}=seat
    const source=originals[party.findIndex(([n])=>n===id)]
    const actor=seat.party&&!sources?source:await captain(id,source.model,true)
    const {model}=actor
    model.scale.setScalar(scale)
    model.position.set(x,seat.upper?upperRise:0,z)
    model.rotation.y=Math.PI
    model.castShadow=false
    root.add(model)
    const compact=seat.compact??!seat.party
    const belt=lapBelt(model,compact)
    const pose={x,z,upper:seat.upper,phase:0,blend:0,sit:1,compact}
    const fabrics=[model.material,...belt.children.map(o=>o.material)]
    const tones=fabrics.map(material=>{
      seatLighting(material,up)
      return [material.color,material.color.clone()]
    })
    const sun=seatedSources(fabrics,cabin)
    return {actor,model,belt,seat,pose,sun,tones,phase:i*3.38}
  }))
  const eye=new T.Vector3(),clip=new T.Matrix4(),frustum=new T.Frustum()
  const bound=new T.Sphere(new T.Vector3(),.91)
  indoorAir(root)
  const sky=cabin.userData.cabinSky?.value
  return (a,camera,aboard,time=a.time)=>{
    root.visible=true
    cabin.updateWorldMatrix(true,false)
    camera.updateMatrixWorld()
    eye.copy(camera.position)
    cabin.worldToLocal(eye)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(cabin.matrixWorld)
    frustum.setFromProjectionMatrix(clip)
    for(const {actor,model,belt,seat,pose,sun,tones,phase} of actors){
      const {x,z,id}=seat
      bound.center.set(x,model.position.y+.81,z-.15)
      const dist=eye.distanceToSquared(bound.center)
      // Allow both decks around the open stairwell.
      const sameDeck=seat.upper?eye.y>2.45:eye.y<upperRise+.24
      model.visible=!(seat.party&&aboard)&&sameDeck&&dist<24*24&&frustum.intersectsSphere(bound)
      if(!model.visible)continue
      belt.visible=dist<64
      sun(seat,aircraft==='a380')
      const spill=sky?T.MathUtils.lerp(sky.x,sky.y,T.MathUtils.smoothstep(x,-.92,.92)):0
      const level=riderLight(a,z,daylight+spill,seat.upper)
      for(const [color,base] of tones)color.copy(base).multiplyScalar(level)
      pose.time=time+phase
      pose.ride=riderMotion(a,z,id)
      actor.pose(pose)
    }
  }
}
