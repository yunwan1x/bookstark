import * as T from 'three'
import {boxes,group} from './primitives.js'
import {cylinders} from './ramp-parts.js'
import {dollyFloor} from './cargo-opening.js'

// AKE/LD3 nominal base and height in metres. The inclined face belongs
// against the outboard wall. Keep the base centred on the roller tracks.
export const container={base:1.562,depth:1.534,height:1.626,overhang:.445}
export const bridgeAxis=2.987
export function transferPose(p,time,sill){
  const deck=dollyFloor+(sill.y-dollyFloor)*p.height
  const ready=p.height===1&&p.pads===1&&p.door===1
  // The spare second at each end of transfer is used to unfold and clear
  // the nose plate. It must be clear before either platform starts moving.
  const bridge=ready?T.MathUtils.smoothstep(time,27,28)*(1-T.MathUtils.smoothstep(time,35,36)):0
  // Keep the LD3's outboard shoulder inboard of the complete swing of
  // the nose plate until it has locked horizontal.
  return {deck,angle:-(1-bridge)*Math.PI/2,span:bridgeAxis-sill.x-.019,
    cargoX:.54+5.21*p.cargo+3.67*p.handoff,cargoY:p.cargo===1?deck:sill.y}
}

// Localised pressure shadow only on the receiving rollers. Nothing is
// drawn in the transfer gap, or left behind on the concrete as the tug moves.
export function rollerDeck(parent,parts,radius){
  const mat=new T.MeshStandardMaterial({roughness:.36,metalness:.43})
  const contact={value:new T.Vector3(0,-10,0)}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.rollerLoad=contact
    shader.uniforms.rollerRadius={value:radius}
    shader.vertexShader='varying vec3 trackPoint,rollerPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        trackPoint=(instanceMatrix*vec4(position,1.)).xyz;
        rollerPoint=position;`)
    shader.fragmentShader='varying vec3 trackPoint,rollerPoint; uniform vec3 rollerLoad; uniform float rollerRadius;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 offset=trackPoint-rollerLoad;
        vec2 clearance=max(abs(offset.xz)-.765,vec2(0.));
        float weight=exp(-28.*dot(clearance,clearance))*(1.-smoothstep(.04,.33,abs(offset.y)));
        float angle=atan(rollerPoint.x,rollerPoint.z+.00001);
        float travel=rollerRadius>.05?rollerLoad.x:-rollerLoad.z;
        float wear=.94+.06*cos(angle*3.+3.*travel/rollerRadius);
        float ends=smoothstep(.423,.491,abs(rollerPoint.y));
        outgoingLight*=mix(1.,wear,weight)*(1.-.74*weight)*(1.-.35*ends);
        #include <opaque_fragment>`)
  }
  const deck=cylinders(parent,parts,mat)
  deck.receiveShadow=true
  deck.name='Cargo transfer rollers'
  return contact.value
}

export function loadingBridge(deck,mat,lip){
  const nose=group(deck,bridgeAxis,-.0725)
  nose.name='Loader hinged nose'
  const span=bridgeAxis-lip-.019
  const centre=-(span+.08)/2
  const parts=[[centre,-.029,0,span-.08,.058,2.165,0x475463]]
  const bearings=[]
  for(let i=0;i<8;i++){
    const x=-.08-(span-.08)*(i+.5)/8
    bearings.push([[x,.0365,-1.049],[x,.0365,1.049],.072,0xb3bdc2])
  }
  for(const k of [-1,1]){
    parts.push([centre,.012,k*1.086,span-.08,.116,.079,0xe4a223],
      [centre,-.07,k*.614,span-.08,.049,.056,0x313b43],
      [-.097,.008,k*1.076,.19,.12,.078,0x63707d])
    for(let i=0;i<4;i++)parts.push([-.183-i*.19,.017,k*1.128,.077,.051,.009,0x292c2d])
  }
  boxes(nose,mat,parts).castShadow=true
  cylinders(nose,bearings)
  return pose=>{
    nose.scale.x=pose.span/span
    nose.rotation.z=pose.angle
  }
}
