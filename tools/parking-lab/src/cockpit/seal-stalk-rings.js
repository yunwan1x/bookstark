// Stock 2023 Seal DM-i 121km 尊荣: outboard master ring, thin silver
// separator, black rear-fog ring, stationary white index towards column.
// Coordinates are axial metres, not screen-space hit rectangles.
import {Mesh,LatheGeometry,Vector2,BufferGeometry,Float32BufferAttribute,MeshBasicMaterial,DoubleSide} from 'three'

function sleeve(lever,profile,material,id){
  const g=new LatheGeometry(profile.map(([x,r])=>new Vector2(r,x)),36)
  g.rotateZ(-Math.PI/2)
  const mesh=new Mesh(g,material);mesh.userData.cockpitControl=id;mesh.name=id
  lever.add(mesh);return mesh
}
// Small printed marks follow the curved surface. Axial +X points outwards
// (screen left at this stalk); angular direction advances circumferentially.
function marks(part,radius,x,angle,strokes,color=0xe7e9e3){
  const p=[],unit=.001
  const point=(u,v)=>{const phi=angle+v*unit/radius;return [x-u*unit,radius*Math.sin(phi),radius*Math.cos(phi)]}
  for(const line of strokes)for(let i=1;i<line.length;i++){
    const [u,v]=line[i-1],[a,b]=line[i],n=Math.hypot(b-v,a-u)||1,dx=-(b-v)*.43/n,dy=(a-u)*.43/n
    const A=point(u+dx,v+dy),B=point(a+dx,b+dy),C=point(a-dx,b-dy),D=point(u-dx,v-dy)
    p.push(...A,...B,...C,...A,...C,...D)
  }
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(p,3))
  part.add(new Mesh(g,new MeshBasicMaterial({color,side:DoubleSide})))
}
const zero=[[[-1.5,-2.5],[1.5,-2.5],[2,-1.6],[2,1.6],[1.5,2.5],[-1.5,2.5],[-2,1.6],[-2,-1.6],[-1.5,-2.5]]]
const fog=[[[-1.5,-2.9],[-3.2,-2.9],[-4.7,-1.8],[-5.1,0],[-4.7,1.8],[-3.2,2.9],[-1.5,2.9],[-1.5,-2.9]],
  ...[-2.1,0,2.1].map(y=>[[.1,y],[5,y]]),[[2.5,-3.4],[1.8,-1.6],[2.7,0],[1.9,1.7],[2.4,3.4]]]
const dip=[...fog.slice(0,1).map(line=>line.map(([x,y])=>[-x,y])),...[-2.1,0,2.1].map(y=>[[-.4,y],[-5,y+1.7]])]
const INDEX=-.47,TURN=.84
export function sealStalkRings(lever,finish){
  const inner=sleeve(lever,[[.1452,.0164],[.1465,.01735],[.1687,.01755],[.1708,.0163]],finish,'rearFogRing')
  const main=sleeve(lever,[[.1736,.0168],[.1746,.01755],[.193,.01755],[.1955,.01725]],finish,'mainLampRing')
  // The detent ANGLE used to turn the printed wheel is a visual approximation.
  marks(inner,.01766,.1576,INDEX,zero)
  marks(inner,.01766,.1576,INDEX+TURN,fog)
  marks(main,.0177,.1842,INDEX,zero)
  marks(main,.0177,.1842,INDEX+TURN,dip)
  marks(lever,.01675,.1391,INDEX,[[[-2.1,0],[1.6,-1.6],[1.6,1.6],[-2.1,0]]])
  return (lit,fogOn)=>{main.rotation.x=lit?TURN:0;inner.rotation.x=fogOn?TURN:0}
}
