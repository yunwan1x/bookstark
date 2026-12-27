import * as T from 'three'
import {clone} from '../../../vendor-local/examples/jsm/utils/SkeletonUtils.js'
import {clamp} from './route.js'
import {rand} from './geom.js'
import {joints,adjustPose,stepOver,boardStep} from './hero-pose.js'
import {gear} from './hero-gear.js'
import {roster,seed,coat} from './roster.js'

const point=new T.Vector3(),tint=new T.Color(),up=new T.Vector3(0,1,0)

// Keep the original maps and vertex buffers shared. Only the packed RGB
// clothing tint varies by actor. In particular, never dye the face or hands.
const templates=new WeakMap()
function layers(body,key,source){
  if(templates.has(source))return templates.get(source)
  const {position,skinIndex,skinWeight}=source.attributes
  const fabric=body.skeleton.bones.map(b=>!/hand|thumb|eye|jaw|head|neck|index|middle|ring|pinky|calf|thigh|foot|toe/i.test(b.name))
  const shirt=[],soles=new Map()
  for(let i=0;i<position.count;i++){
    body.getVertexPosition(i,point)
    if(point.y<.06){
      // Sample the lower envelope at the heel, ball, sides and toe. This
      // keeps contact when the boot rolls, without skinning every vertex.
      const cell=Math.floor(point.x/.04)*100+Math.floor(point.z/.034)
      if(!soles.has(cell)||point.y<soles.get(cell).y)soles.set(cell,{i,y:point.y})
    }else if(key==='mei'||key==='kenji'){
      if(point.y>.82)shirt.push(i)
    }else{
      let w=0
      for(let k=0;k<4;k++)if(fabric[skinIndex.getComponent(i,k)])w+=skinWeight.getComponent(i,k)
      const hem=key==='casual'&&point.y>.78&&point.y<1.12&&Math.abs(point.x)<.24
      if(w>.52||hem)shirt.push(i)
    }
  }
  const samples=Array.from(soles.values(),entry=>entry.i)
  const layer={shirt,samples}
  templates.set(source,layer)
  return layer
}
function clothes(body,key){
  const source=body.geometry,geometry=new T.BufferGeometry()
  geometry.setIndex(source.index)
  for(const [name,attr] of Object.entries(source.attributes))geometry.setAttribute(name,attr)
  const {position}=source.attributes
  const color=new T.BufferAttribute(new Uint8Array(position.count*3).fill(255),3,true)
  geometry.setAttribute('color',color)
  body.geometry=geometry
  body.material.vertexColors=true
  const {shirt,samples}=layers(body,key,source)
  let last
  return {
    dress(n,delivery){
      const hex=coat(key,n,delivery)
      if(last===hex)return
      last=hex
      tint.setHex(hex)
      for(const i of shirt)color.setXYZ(i,tint.r,tint.g,tint.b)
      body.material.color.setScalar(delivery&&key!=='resident'?1.56:1.15)
      color.needsUpdate=true
    },
    ground(){
      let min=Infinity
      for(const i of samples)min=Math.min(min,body.getVertexPosition(i,point).y)
      return Number.isFinite(min)?min:0
    }
  }
}

function animation(model,clips,j){
  const mixer=new T.AnimationMixer(model)
  const actions=['idle','walk','wave'].map(name=>{
    const clip=clips.find(c=>c.name.toLowerCase()===name)
    return mixer.clipAction(clip).play()
  })
  // Mixer skips unchanged tracks. Undo our procedural layer even after a
  // paused redraw, rewind or pool reuse, before sampling the next pose.
  const modified=[j.head,j.neck,j.spine,...j.sides.flatMap(({arm,leg})=>
    [arm.upper,arm.lower,arm.tip,...arm.fingers,leg.upper,leg.lower,leg.tip,leg.tip.children[0]]),
    ...j.sides[0].arm.fingers.map(finger=>finger.children[0])]
  const base=modified.map(b=>b.quaternion.clone()),hip=j.hips.position.clone()
  function sample(action,seconds,weight){
    const period=action.getClip().duration
    action.time=T.MathUtils.euclideanModulo(seconds,period)
    action.setEffectiveWeight(weight)
  }
  return {
    pose(t,offset,distance,walk,wave){
      j.hips.position.copy(hip)
      for(let i=0;i<modified.length;i++)modified[i].quaternion.copy(base[i])
      sample(actions[0],t+offset*5,(1-walk)*(1-wave))
      sample(actions[1],(distance+offset)*actions[1].getClip().duration,walk)
      sample(actions[2],t+offset*2,(1-walk)*wave)
      mixer.update(0)
      hip.copy(j.hips.position)
      for(let i=0;i<modified.length;i++)base[i].copy(modified[i].quaternion)
    },
    dispose(){mixer.stopAllAction();mixer.uncacheRoot(model)}
  }
}

// Walkers and cyclists share the same skin, clothing and accessories.
// Each clone owns its bones and colour attribute and borrows the GLB maps.
export function avatar(key,source,props){
  const model=clone(source.scene)
  model.updateMatrixWorld(true)
  const j=joints(model)
  let body
  model.traverse(o=>{
    if(!o.isSkinnedMesh)return
    // A fixed envelope includes the outstretched arms and all seated poses.
    o.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1.32)
    o.castShadow=o.receiveShadow=true
    const hair=o.name==='Hair'||o.material.name.endsWith('_opacity')
    const original=key==='kenji'||key==='mei'
    if(!j.rocket||(original?o.name==='Outfit_original':o.material.name.endsWith('_body')))body=o
    o.material=new T.MeshLambertMaterial({map:o.material.map,side:T.DoubleSide,alphaTest:hair?.43:0,emissive:0x101112})
  })
  const cloth=clothes(body,key)
  const bag=props.make('bag',key),helmet=props.make('helmet')
  j.chest.add(bag);j.head.add(helmet)
  // Rocketbox uses local X as the spine axis. Orient the wearable in a
  // neutral Y-up basis, then inherit every subsequent joint rotation.
  if(j.rocket){
    for(const prop of [bag,helmet])prop.quaternion.set(-.5,-.5,-.5,.5)
  }
  helmet.position.set(0,j.rocket?.12:.081,.003).applyQuaternion(helmet.quaternion)
  if(j.rocket){
    bag.position.set(0,-.048,-.013).applyQuaternion(bag.quaternion)
    if(key==='mei')bag.scale.set(.88,1,.82)
    if(key==='pupil'||key==='girl'){
      const small=key==='girl'
      bag.scale.set(.78,.81,small?.644:.75)
      bag.position.set(0,-.036,small?-.021:.002).applyQuaternion(bag.quaternion)
    }
    if(key==='resident'){
      helmet.scale.set(1.035,1.08,1.12)
      helmet.position.set(0,.124,-.008).applyQuaternion(helmet.quaternion)
    }
  }
  function dispose(){
    model.traverse(o=>{
      if(o.isSkinnedMesh){o.skeleton.dispose();o.material.dispose()}
    })
    body.geometry.dispose()
  }
  return {model,j,cloth,helmet,bag,dispose}
}

function actor(key,source,props){
  const {model,j,cloth,helmet,bag,dispose}=avatar(key,source,props)
  const root=new T.Group(),person=new T.Group()
  root.name='Near pedestrian '+key
  root.add(person);person.add(model)
  const shadow=props.make('contact'),phone=props.make('phone'),meal=props.make('meal')
  root.add(shadow);person.add(phone,meal)
  const motion=animation(model,source.animations,j)
  return {
    key,root,
    draw(id,frame,yaw,t,walk,wave,glance,options){
      const n=seed(id),offset=rand(n,47)
      const {scale=.95+.068*rand(n,7),delivery=false}=options
      const sit=clamp(+options.sit||0),screen=clamp(+options.phone||0)
      // A courier can check the next address with the free hand without
      // putting the meal away. Each prop remains on its own wrist.
      const pickup=clamp(+options.meal||0)
      const metres=options.phase??(t*(options.speed??1.25))
      cloth.dress(n,delivery)
      bag.visible=!!options.bag&&key!=='hiker'
      helmet.visible=!!(delivery||options.helmet)&&key!=='worker'
      phone.visible=screen>.08
      phone.scale.setScalar(clamp((screen-.08)*5))
      meal.visible=pickup>.08
      meal.scale.setScalar(clamp((pickup-.08)*5))
      motion.pose(t,offset,metres/(source.distance*scale),clamp(walk)*(1-sit),clamp(+wave)*(1-screen))
      // Solve locally to preserve precision at the far end of the 6 km route.
      person.matrixWorld.identity()
      model.updateMatrixWorld(true)
      // A rig's trouser surface can sit several centimetres below the
      // generic hip offset. Scale the furniture and clothing separately.
      const seat=(options.seatHeight??.45)/scale+(options.seatOffset??0)
      adjustPose(j,phone,meal,sit,seat,screen,pickup,options.look??glance,t,options)
      person.position.y=.002-cloth.ground()
      const {shoes,boarding}=options
      if(shoes)stepOver(j,shoes,scale)
      // During the blend both soles are on the same side. Recheck the
      // actual skinned outsole after rotating it back into the walk clip.
      if(boarding&&boardStep(j,boarding,scale,person.position.y)<1)person.position.y=.002-cloth.ground()
      shadow.position.y=shoes?shoes.road/scale:0
      const level=boarding?(_,z)=>{
        const x=boarding.distance-z*scale*boarding.direction
        return ((x<.984?.364:x>=boarding.kerb?0:-.128)-boarding.lift)/scale
      }:null
      props.ground(shadow,j,person.position.y,walk,sit,options.bag,level)
      root.position.set(frame.x,frame.y,frame.z)
      root.rotation.y=Math.PI-frame.yaw-yaw
      root.scale.setScalar(scale)
      if(options.lead){
        const hand=j.sides[0].arm.fingers[1].children[0]
        options.lead.setFromMatrixPosition(hand.matrixWorld).add(person.position)
          .multiplyScalar(scale).applyAxisAngle(up,root.rotation.y).add(root.position)
      }
      root.visible=true
    },
    dispose(){
      root.removeFromParent()
      shadow.dispose()
      motion.dispose()
      dispose()
    }
  }
}

// The caller owns GLTF scenes and textures. Keep a bounded pool of skeletons
// so moving through a crowd never creates a mixer for every passing address.
export function heroPeople(scene,models){
  const pool=[],props=gear(),actors=roster(models)
  let count=0,disposed=false
  return {
    begin(){count=0;for(const slot of pool)slot.root.visible=false},
    add(key,id,frame,yaw=0,t=0,walk=0,wave=false,glance=0,options={}){
      const source=actors[key]
      if(disposed||count>=6||!source?.scene||!source.animations?.length)return false
      let slot=pool.find(s=>!s.root.visible&&s.key===key)
      if(!slot){
        slot=actor(key,source,props)
        pool.push(slot)
        scene.add(slot.root)
      }
      slot.draw(id,frame,yaw,t,walk,wave,glance,options)
      count++
      return true
    },
    end(){
      // Keep one spare per appearance for short occlusions.
      const kept=new Set()
      for(let i=pool.length-1;i>=0;i--){
        const s=pool[i]
        if(s.root.visible)continue
        if(!kept.has(s.key))kept.add(s.key)
        else {s.dispose();pool.splice(i,1)}
      }
    },
    dispose(){
      if(disposed)return
      disposed=true
      for(const slot of pool)slot.dispose()
      pool.length=0
      props.dispose()
    }
  }
}
