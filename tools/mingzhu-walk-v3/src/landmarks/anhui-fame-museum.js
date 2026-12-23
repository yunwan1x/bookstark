import {applyFinish} from '../buildings/interior-finishes.js';
import {landmarkKit} from './landmark-kit.js';
import {tiledRoof} from './heritage-architecture.js';
import {ringMesh} from './swan/swan-lake.js';

// Binhu's Anhui Hall of Fame, not the Crossing-the-Yangtze memorial.
// © OpenStreetMap contributors / ODbL: https://www.openstreetmap.org/way/686735158
// Projected to the existing city UTM grid. The two east views establish the
// pale block, layered eaves, dark recessed frontage and unequal mapped wings:
// https://ah.ifeng.com/c/8QjjTeMmM98 (Anhui Dept. of Culture and Tourism)
// https://commons.wikimedia.org/wiki/File:安徽名人馆.jpg (lower viewpoint)
// Heights, side walls and roof depths are game fits, not measured dimensions.
// No access, forecourt, stair route or unverifiable interior is implied.
const ring=Object.freeze([
  [9404.76,7413.31],[9404.67,7458.55],[9432.10,7458.52],[9432.57,7501.02],
  [9404.30,7500.96],[9403.82,7546.28],[9475.02,7545.96],[9475.50,7511.12],
  [9482.99,7511.34],[9483.88,7449.71],[9476.59,7449.53],[9476.26,7413.73],
  [9465.64,7413.71],[9465.70,7382.46],[9417.86,7382.37],[9417.80,7413.34],
  [9404.76,7413.31]
].map(Object.freeze));
const A=ring[8],B=ring[9],span=Math.hypot(B[0]-A[0],B[1]-A[1]);
const east=Object.freeze([(A[0]+B[0])/2,(A[1]+B[1])/2]);
const c=(B[0]-A[0])/span,s=(A[1]-B[1])/span,yaw=Math.atan2(s,c);
const local=ring.map(([x,z])=>[(x-east[0])*c-(z-east[1])*s,(x-east[0])*s+(z-east[1])*c]);
// The full outer walls share one eave plane; the inboard pitched roofs do
// not enlarge the mapped ground obstacle or create a new floor above it.
const wallTop=14.76;
const apparentPortal=[[-19.40,-12.35,7.42],[-12.35,-7.52,8.48],[-7.52,7.52,9.42],
  [7.52,12.35,8.48],[12.35,19.40,7.42]];
export const anhuiFameMuseum=Object.freeze({ring,east,wallTop,range:380});

export function buildAnhuiFameMuseum(T,materials,ground,drawName){
  const root=new T.Group();root.name='安徽名人馆 · 滨湖新馆外观（拟合）';
  const base=ground(...east);
  root.position.set(east[0],base,east[1]);root.rotation.y=yaw;
  const k=landmarkKit(T,materials,root,()=>0);
  const v=[],uv=[],rgb=[],index=[],tint=new T.Color();
  const shades={white:0xd7d5cd,wing:0xd0cec6,side:0xc0beb3,foot:0x85837a,
    ledge:0xaaa99f,return:0x6c7070,cap:0xaaa9a0};
  function vertex(x,y,z,colour,u,w){
    tint.set(colour);v.push(x,y,z);uv.push(u,w);rgb.push(tint.r,tint.g,tint.b);
  }
  function face(a,b,loA,loB,hi,colour){
    const start=v.length/3,len=Math.hypot(b[0]-a[0],b[1]-a[1])/4;
    vertex(a[0],loA,a[1],colour,0,loA/4);vertex(b[0],loB,b[1],colour,len,loB/4);
    vertex(b[0],hi,b[1],colour,len,hi/4);vertex(a[0],hi,a[1],colour,0,hi/4);
    index.push(start,start+1,start+2,start,start+2,start+3);
  }
  function frontShoulder(l,r,windows){
    let u=l;
    for(const x of windows){
      const a=x-.445,b=x+.445,lo=2.48,hi=6.73;
      face([u,0],[a,0],.94,.94,wallTop,shades.white);
      face([a,0],[b,0],.94,.94,lo,shades.white);
      face([a,0],[b,0],hi,hi,wallTop,shades.white);
      face([a,-.195],[b,-.195],lo,lo,hi,0x647883);
      face([a,0],[a,-.195],lo,lo,hi,shades.return);
      face([b,-.195],[b,0],lo,lo,hi,shades.return);
      const sill=v.length/3;
      for(const [x,z,u,w] of [[a,0,0,0],[b,0,1,0],[b,-.195,1,1],[a,-.195,0,1]])
        vertex(x,lo,z,shades.ledge,u,w);
      index.push(sill,sill+2,sill+1,sill,sill+3,sill+2);
      u=b;
    }
    face([u,0],[r,0],.94,.94,wallTop,shades.white);
  }
  // The local region draws ground at K-.28; these perimeter walls continue
  // below it using K at each corner. No pad, grade edit or paved approach.
  for(let i=0;i<16;i++){
    const a=local[i],b=local[i+1];
    face(a,b,ground(...ring[i])-base-.50,ground(...ring[i+1])-base-.50,.94,shades.foot);
    const colour=i===8?shades.white:[6,7,9,10,11,12].includes(i)?shades.wing:shades.side;
    if(i!==8)face(a,b,.94,.94,wallTop,colour);
    else{
      frontShoulder(a[0],-19.4,[-28.32,-26.28,-24.24,-22.2]);
      frontShoulder(19.4,b[0],[22.2,24.24,26.28,28.32]);
      for(const [l,r,hi] of apparentPortal)face([l,0],[r,0],hi,hi,wallTop,colour);
    }
  }
  // The upper canopy really turns inwards. At normal player/vehicle height
  // a closed dark window/door skin is on the mapped collision line, not a
  // usable portal behind an invisible blocker. The reveal is entirely inside.
  for(const [i,[u0,u1,hi]] of apparentPortal.entries()){
    const u=(u0+u1)/2,w=u1-u0;
    k.box(u,1.655,-.081,w,1.43,.162,i===2?'#303b40':'#394548');
    const paneLow=2.37,paneHi=hi-.62;
    k.box(u,(paneLow+paneHi)/2,-1.34,w,paneHi-paneLow,.18,i===2?'#2c383c':'#37474b');
    k.box(u,hi-.33,-.71,w,.66,1.422,'#515656');
    k.box(u,2.37,-.62,w,.10,1.24,'#525b5d');
    // Short solid returns where the stair-profile fascia changes height.
    if(i<apparentPortal.length-1){
      const high=apparentPortal[i+1][2];
      const edge=u1+(hi<high?-.023:.023);
      face([edge,-.02],[edge,-1.35],Math.min(hi,high)-.65,
        Math.min(hi,high)-.65,Math.max(hi,high),shades.return);
    }
  }
  for(const u of [-19.4,-12.35,-7.52,7.52,12.35,19.4]){
    k.box(u,3.72,-.30,.62,5.56,.595,'#a8aba5');
    k.box(u,6.65,-.29,.87,.29,.58,'#b9bbb2');
  }
  for(const u of [-16.4,-10,-5.26,-2.63,0,2.63,5.26,10,16.4])
    k.box(u,3.72,-1.195,.128,3.0,.09,'#6b7577');
  for(const side of [-1,1])face([side*19.4,0],[side*19.4,-1.35],2.33,2.33,6.76,shades.return);
  const cap=ringMesh(T,local,[],()=>wallTop),p=cap.attributes.position,ci=cap.index;
  const start=v.length/3;
  for(let i=0;i<p.count;i++)vertex(p.getX(i),p.getY(i),p.getZ(i),shades.cap,p.getX(i)/6,p.getZ(i)/6);
  for(let i=0;i<ci.count;i+=3){
    const a=ci.getX(i),b=ci.getX(i+1),c=ci.getX(i+2);
    const turn=(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a))-(p.getX(c)-p.getX(a))*(p.getZ(b)-p.getZ(a));
    index.push(start+a,start+(turn>0?c:b),start+(turn>0?b:c));
  }
  cap.dispose();
  // One set of opaque vertical insets on the dark set-back upper wall.
  // Windows share the mounted wall batch instead of making window-box backs.
  for(let i=-10;i<=10;i++){
    const u=i*2.87;
    face([u-.36,-12.259],[u+.36,-12.259],18.58,18.58,20.52,i%3===0?0x485c65:0x51646b);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  const stone=applyFinish(T,materials.paint.clone(),'stone');
  stone.vertexColors=true;stone.roughness=.82;stone.side=T.DoubleSide;stone.forceSinglePass=true;
  const shell=new T.Mesh(g,stone);shell.name='安徽名人馆 · 原地图轮廓与石墙';shell.castShadow=shell.receiveShadow=true;root.add(shell);
  // A darker central raised hall and two lower roof wings. Only three
  // low-detail roof runs; their positions and eaves stay inside the map ring.
  const roofs=[
    [0,-24.68,69.6,29.5,22.45,4.96],
    [-47.12,-24.1,32.55,25.29,17.68,2.42],
    [62.65,-34.8,64.9,27.85,17.68,2.42]
  ];
  for(const [u,z,w,d,eave,rise] of roofs){
    k.box(u,(wallTop+eave)/2-.066,z,w-4.7,eave-wallTop+.13,d-4.8,'#a9a89f');
    k.box(u,eave-.34,z,w-.19,.67,d-.26,'#555b58');
    tiledRoof(k,T,u,z,w,d,eave,'#50565a','#3c4549',{rise,eavePitch:7.6});
  }
  k.box(0,21.31,-12.25,60.2,.34,.105,'#778589');
  // Narrow horizontal stone bands on the high light central face, separate
  // from the modeled canopy so the dark glyphs have no signboard.
  for(const y of [11.1,13.88])k.box(0,y,-.07,span-.26,.12,.132,'#c2c2b9');
  k.finish();
  for(const mesh of root.children)if(mesh.isInstancedMesh){
    mesh.name=mesh.material===materials.shape?'安徽名人馆 · 门廊、窄窗与屋身':'安徽名人馆 · 瓦屋面';
  }
  drawName(root,0,12.49,.020,25.7,3.62);
  return root;
}
