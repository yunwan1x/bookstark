import * as T from 'three'
import {boxes,group} from './primitives.js'
import {tubing,structural} from './structures.js'
import {pools} from './apron.js'

// Grooved anti-slip treads and a darker return against each riser.
// The landing uses the same grit without repeating the riser shadow.
function stairFinish(){
  const mat=new T.MeshStandardMaterial({metalness:.28,roughness:.57})
  mat.onBeforeCompile=shader=>{
    const vary='varying vec4 treadPos;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 span=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
      treadPos=vec4(position.xz*span,max(0.,normal.y)*step(3.,span.x)*step(.1,span.y),span.y);`)
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 grid=treadPos.xy*vec2(160.,77.);
      vec2 footprint=fwidth(grid);
      float grip=cos(grid.y*6.283)*(1.-smoothstep(.19,.61,footprint.y));
      float tooth=sin(grid.x*6.283)*(1.-smoothstep(.19,.61,footprint.x));
      float recess=(1.-smoothstep(-.15,-.036,treadPos.y))*(1.-step(.32,treadPos.w));
      float edge=smoothstep(1.29,1.56,abs(treadPos.x));
      outgoingLight*=1.+treadPos.z*(.14*grip+.05*tooth-.36*recess-.31*edge);
      #include <opaque_fragment>`)
  }
  return mat
}

export function gateStairs(root){
  const frame=group(root,12.5,0,-42.9),treads=[],rails=[],beams=[]
  const steel=0x8f979f,dark=0x545b5c,white=0xe5e2db,warning=0xcfa948
  for(let i=1;i<=32;i++){
    const y=i*.175,z=-i*.3
    treads.push([0,y-.037,z+.15,3.18,.074,.31,dark],[0,y-.106,z+.299,3.18,.139,.027,steel],
      [0,y+.002,z+.269,3.16,.006,.043,i===1||i===32?warning:0xc6c6bd],
      [0,y-.035,z+.314,3.16,.043,.007,i===1||i===32?warning:0x7c8181])
    for(const k of [-1,1]){
      const x=k*1.515
      if(i%2){
        treads.push([x,y+.485,z+.24,.045,1.26,.045,white],
          [x,y+.019,z+.24,.098,.038,.11,steel])
      }
      if(i%8===0)treads.push([x,y/2-.16,z+.155,.13,y-.27,.17,steel],
        [x,.083,z+.155,.302,.165,.284,dark])
    }
  }
  treads.push([0,5.487,-10.37,3.22,.22,1.54,steel])
  for(const k of [-1,1]){
    const x=k*1.515
    for(const z of [-9.48,-10.98])treads.push([x,6.05,z,.052,1.26,.052,white],
      [x,5.616,z,.107,.036,.116,steel])
    // First and last nosings are 31 runs apart. Continue at constant
    // height along the landing, with sockets directly on the posts.
    for(const h of [-.128,.22,.52,.82,1.08]){
      const w=h<0?.212:h>1?.051:.024,col=h<0?dark:h>1?0xcdd1cb:steel
      const batch=h<0?beams:rails
      batch.push([[x,h+.175,0],[x,h+5.6,-9.3],w,col],[[x,h+5.6,-9.3],[x,h+5.6,-11.1],w,col])
    }
  }
  const rail=structural(new T.InstancedMesh(new T.CylinderGeometry(.5,.5,1,20),
    new T.MeshStandardMaterial({metalness:.72,roughness:.31}),rails.length))
  const transform=new T.Object3D(),up=new T.Vector3(0,1,0)
  rails.forEach(([start,end,d,tint],i)=>{
    const a=new T.Vector3(...start),b=new T.Vector3(...end)
    transform.position.lerpVectors(a,b,.5)
    transform.scale.set(d,a.distanceTo(b)+.018,d)
    transform.quaternion.setFromUnitVectors(up,b.sub(a).normalize())
    transform.updateMatrix()
    rail.setMatrixAt(i,transform.matrix)
    rail.setColorAt(i,new T.Color(tint))
  })
  rail.name='Stair tubular guardrails'
  frame.add(rail)
  structural(boxes(frame,stairFinish(),treads)).name='Apron stair treads'
  tubing(frame,new T.MeshStandardMaterial({metalness:.46,roughness:.49}),beams)
  pools(frame,[[0,-5.5,5.4,15.6]])
}
