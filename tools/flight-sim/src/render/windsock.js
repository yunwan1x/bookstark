import * as T from 'three'
import {coneProfile} from '../sim/wind.js'
import {surfaceBatch,structural} from './structures.js'
import {mesh,boxes} from './primitives.js'
import {obstacle} from './ground-obstacles.js'

// Field wind is constant over a plan. Build both tapered fabrics once,
// sharing a single vertex-colour batch with their mouth and tail edges.
export function windCones(root,r,side,a,dusk){
  const {yaw,rings}=coneProfile(a)
  const fabric=surfaceBatch(),posts=[]
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const orange=0xff5613,white=0xfaf4e6
  for(const station of [338,r.length-338]){
    const x=-side*79,z=-station
    obstacle(root,'mast',x,z,.9,.9,6.1)
    root.userData.barriers.push([x,z,.5,.5])
    posts.push([x,.14,z,1,.26,1,0x747574],[x,5.47,z,.19,.24,.19,0x414548])
    for(let n=0;n<7;n++)posts.push([x,.6+n*.74,z,.128,.75,.128,n%2?white:orange])
    const vertex=(ring,j)=>{
      const angle=j*Math.PI/10
      const lateral=ring.radius*Math.cos(angle),v=ring.radius*ring.opening*Math.sin(angle)
      const down=ring.z+v*Math.sin(ring.slope)
      return [x+c*lateral+s*down,5.55+ring.y+v*Math.cos(ring.slope),z-s*lateral+c*down]
    }
    for(let i=0;i<25;i++)for(let j=0;j<20;j++){
      const p=rings[i],q=rings[i+1]
      fabric.quad(vertex(p,j),vertex(p,j+1),vertex(q,j+1),vertex(q,j),Math.floor(i/5)%2?white:orange)
    }
  }
  structural(boxes(root,new T.MeshLambertMaterial(),posts))
  structural(mesh(root,fabric.geometry(),new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide,emissive:dusk?0x482514:0
  })))
}
