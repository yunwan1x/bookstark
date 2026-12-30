import * as T from 'three'
import {group,mesh} from './primitives.js'
import {standActor} from './terminal-people.js'

// Steering column, rim and grips share a basis. Local -X is forward and
// the wheel's horizontal diameter is parallel to the Z axis.
const hub=new T.Vector3(-1.53,1.337,-.438)
const mount=new T.Vector3(-1.854,1.076,-.438)
const axis=hub.clone().sub(mount).normalize()
const up=new T.Vector3(-axis.y,axis.x,0)
const radius=.189

function rim(height,side){
  const point=hub.clone().addScaledVector(up,height)
  point.z+=side*Math.sqrt(radius*radius-height*height)
  return point
}

// Same bind-space palm sample as the passenger rig. Move only the cloned
// driver's shoulder and elbow. The scanned mesh and all other actors share
// their original buffers and bind transforms.
export function palmAnchor(model,side){
  const hand=new T.Vector3(),v=new T.Vector3(),pos=model.geometry.attributes.position
  const elbow=model.skeleton.getBoneByName('Elbow'+side)
  let count=0
  for(let i=0;i<pos.count;i++){
    if(pos.getX(i)*side<.229||Math.abs(pos.getY(i)-.867)>.038)continue
    hand.add(v.fromBufferAttribute(pos,i))
    count++
  }
  if(!count)return hand.set(0,-.29,.04)
  return hand.divideScalar(count).applyMatrix4(model.skeleton.boneInverses[model.skeleton.bones.indexOf(elbow)])
}

function grip(model,side){
  const joint=name=>model.skeleton.getBoneByName(name)
  const arm=joint('Shoulder'+side),elbow=joint('Elbow'+side)
  const target=rim(.057,side)
  for(const frame of [model,joint('Pelvis'),joint('Spine')])
    target.sub(frame.position).applyQuaternion(frame.quaternion.clone().invert()).divide(frame.scale)
  target.sub(arm.position)
  const palm=palmAnchor(model,side)
  const upper=elbow.position.length(),lower=palm.length()
  const reach=T.MathUtils.clamp(target.length(),Math.abs(upper-lower)+.001,upper+lower-.001)
  const direction=target.normalize()
  const along=(upper*upper-lower*lower+reach*reach)/(2*reach)
  const pole=new T.Vector3(.43*side,-1,-.32)
  pole.addScaledVector(direction,-pole.dot(direction)).normalize()
  pole.multiplyScalar(Math.sqrt(Math.max(0,upper*upper-along*along))).addScaledVector(direction,along)
  arm.quaternion.setFromUnitVectors(elbow.position.clone().normalize(),pole.normalize())
  direction.multiplyScalar(reach).applyQuaternion(arm.quaternion.clone().invert()).sub(elbow.position)
  elbow.quaternion.setFromUnitVectors(palm.normalize(),direction.normalize())
}

export function tractorDriver(root,sources,night,trim,rails){
  const ring=mesh(root,new T.TorusGeometry(radius,.017,8,32),trim)
  ring.name='Tractor steering wheel'
  ring.position.copy(hub)
  ring.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis)
  rails.push([mount.toArray(),hub.toArray(),.055,0x36424a],
    [hub.clone().addScaledVector(axis,-.038).toArray(),hub.clone().addScaledVector(axis,.029).toArray(),.107,0x1c242a])
  for(const [y,s] of [[.022,-1],[.022,1],[-radius,0]])
    rails.push([hub.toArray(),rim(y,s).toArray(),.028,0x2b3339])

  const seat=group(root)
  // The default operator scan has a hand in a pocket. Reuse a two-handed
  // source from the same roster for the driver, keeping the outside agent.
  const crew=sources.slice()
  crew[7]=sources[5]??sources[7]
  standActor(seat,crew,0,night,[-1.116,.545,-.438,-Math.PI/2])
  const driver=seat.children[0],mat=driver.material
  const uniform=mat.onBeforeCompile
  mat.onBeforeCompile=shader=>{
    uniform(shader)
    // Use the same high-visibility workwear as the loader operator.
    shader.uniforms.safety.value=2
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // The belt travels with the jacket, not the window or the view.
      vec3 coat=garmentPosition;
      float belt=abs(coat.x+.62*(coat.y-1.251));
      float sash=(1.-smoothstep(.024,.036,belt))*smoothstep(.04,.075,coat.z)
        *smoothstep(.933,.97,coat.y)*(1.-smoothstep(1.479,1.517,coat.y));
      outgoingLight*=mix(.42,.96,smoothstep(.88,1.6,coat.y))*(1.-.90*sash);
      #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey=()=>night?'tug-driver-wet':'tug-driver'
  for(const side of [-1,1])grip(driver,side)
  const head=driver.skeleton.getBoneByName('Head')
  const yaw=head.rotation.y
  return reverse=>{
    // Check the near-side mirror when backing toward the loader.
    head.rotation.y=yaw-.48*reverse
  }
}
