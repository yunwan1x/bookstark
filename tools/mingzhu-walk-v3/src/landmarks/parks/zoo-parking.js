import {cityFinish} from '../../rendering/city-surfaces.js';
import {parkingRow} from '../../roads/junction-surface.js';
import {landmarkKit,reflectiveBollard} from '../landmark-kit.js';
import {carPool} from '../../world/neighborhoods.js';
import {insideRing} from './qingyuan-terrain.js';
import {arrivingPeople,transitBoard} from '../../transit/transit-frontage.js';

// Parking polygons from OSM ways 807519763 and 499788539.
const lots=[
  {
    key:'zooEastParking',label:'动物园东侧停车区',gate:'东门',
    ring:[[-4927.7,-5748.7],[-4928.6,-5828.7],[-5038.9,-5827.9],[-5042.4,-5748.8],[-4927.7,-5748.7]],
    rows:[[-5028.4,-5819.2,0],[-5028.4,-5761.4,Math.PI]],board:[-4948.1,-5811.5,2.52],
    view:[-4983,-5807.4,-2.16],
  },
  {
    key:'zooSouthParking',label:'动物园南门停车区',gate:'南门',
    ring:[[-5751.4,-5872.2],[-5643.7,-5878.3],[-5639.3,-5878.6],[-5639.7,-5888.5],[-5637.8,-5897.1],
      [-5627.6,-5911.1],[-5621.3,-5929.3],[-5619.8,-5950.6],[-5740.6,-5942.5],[-5757.5,-5931.9],
      [-5752.9,-5886.8],[-5751.4,-5872.2]],
    rows:[[-5737.2,-5885.6,Math.PI],[-5737.2,-5930.25,0]],board:[-5739.7,-5906.9,1.57],
    view:[-5708.2,-5910,-.89],
  },
];
const paints=['#b3b8b6','#4e6270','#59665e','#c5ae84','#7b4b43','#ded9cf'];
const parkingBollard={shaft:[.47,.112,.87],band:[.837,.117,.068]};

function parkingSurface(T,ring,ground){
  const points=ring.slice(0,-1),triangles=T.triangulate(points.flat()),vertices=[];
  const distance=(a,b)=>(b[0]-a[0])**2+(b[1]-a[1])**2;
  function divide(a,b,c){
    const ab=distance(a,b),bc=distance(b,c),ca=distance(c,a);
    if(Math.max(ab,bc,ca)<5.3**2){
      for(const [x,z] of [a,b,c])vertices.push(x,ground(x,z)+.137,z);
      return;
    }
    if(bc>ab&&bc>=ca)return divide(b,c,a);
    if(ca>ab&&ca>bc)return divide(c,a,b);
    const m=[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
    divide(a,m,c);divide(m,b,c);
  }
  for(let i=0;i<triangles.length;i+=3)divide(points[triangles[i]],points[triangles[i+1]],points[triangles[i+2]]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
  return geometry;
}

export function zooParking(ctx,parent,ground,solid,mapFill,{load,glow,makePlate}){
  const {T,materials}=ctx,views={};
  const asphalt=cityFinish(new T.MeshStandardMaterial({color:'#6e7169',roughness:.92,side:T.DoubleSide}),'asphalt');
  const groups=lots.map(lot=>{
    const root=new T.Group();root.name=lot.label;parent.add(root);
    const mesh=new T.Mesh(parkingSurface(T,lot.ring,ground),asphalt);
    mesh.name='露天停车区铺装';mesh.receiveShadow=true;root.add(mesh);mapFill('paved-area',lot.ring,[]);
    const k=landmarkKit(T,materials,root,ground,solid),vehicles=[],routes=[];
    for(const [row,[x,z,yaw]] of lot.rows.entries()){
      const front=Math.cos(yaw),divider='#d8d4bf';
      parkingRow({x,z,stepX:2.86,stepZ:0,count:18},
        (X,Z)=>k.box(X,.158,Z,.082,.023,5.33,divider),
        (X,Z)=>k.box(X,.158,Z-2.68*front,2.88,.022,.080,divider));
      for(const i of (row?[0,3,7,11,15]:[1,4,8,12])){
        const px=x+(i+.50)*2.86,suv=(i+row)%4===0;
        vehicles.push({x:px,z,heading:yaw,model:suv?'suv':'sedan',color:paints[(i+2*row)%paints.length],
          style:{id:vehicles.length,electric:(i+row)%5===1}});
        solid(px,z,suv?1.02:.95,2.22,suv?1.68:1.48,0,yaw);
      }
      const v=z+4.23*front,c=row?11:4;
      routes.push({name:lot.label+' · 步行游客',waitingName:lot.label+' · 查找车位',
        points:[[x+(c+.5)*2.86,v],[x+15.3,v],[lot.board[0]+1.53,lot.board[1]+2.8+row*.95]],
        wait:2.8,offset:row*10.1,pace:.91});
    }
    const [bx,bz,yaw]=lot.board;
    transitBoard(k,root,bx,bz,yaw,{title:'P  游客停车区',rows:[['↑',lot.gate+'步行通道'],['P','请入位停放']],
      color:'#405b53',width:1.72,height:1.12,level:1.71});
    k.bench(bx+2.62*Math.cos(yaw),bz-2.62*Math.sin(yaw),1.64,yaw);
    for(let i=0;i<3;i++){
      const x=bx-2.37*Math.cos(yaw)+i*.79*Math.sin(yaw),z=bz+2.37*Math.sin(yaw)+i*.79*Math.cos(yaw);
      reflectiveBollard(k.cyl,x,z,'#7f8a80','#c9ab65',parkingBollard);
      solid(x,z,.066,.066,.91);
    }
    k.finish();
    views[lot.key]={label:'合肥野生动物园 · '+lot.label,pose:lot.view};
    const parked=carPool(T,root,load,glow,makePlate,lot.label+' · 停放车辆');
    const walkToGate=arrivingPeople(ctx,root,ground,routes,2);
    return {root,vehicles,parked,walkToGate,view:lot.view};
  });
  return {views,contains:(x,z)=>lots.some(q=>insideRing(q.ring,x,z)),update(p,t,dark){
    for(const {root,vehicles,parked,walkToGate,view} of groups){
      const gap=Math.hypot(p.x-view[0],p.z-view[1]);
      root.visible=p.overview||gap<290;
      parked.begin();
      if(root.visible&&!p.overview&&gap<188)for(const v of vehicles){
        parked.add(v,ground(v.x,v.z)+.139,v.model,v.color,0,dark>.8,false,0,0,v.style);
      }
      parked.end();
      if(root.visible)walkToGate(p,t);
    }
  }};
}
