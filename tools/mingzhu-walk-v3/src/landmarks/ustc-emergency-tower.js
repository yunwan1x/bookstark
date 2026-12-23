import {landmarkKit} from './landmark-kit.js';
import {hubFinish} from './hub-kit.js';

// 中国科大附一院本部，真实具名 way/468171037。
// https://files.sciconf.cn/upload/file/20230726/20230726193002_41847.pdf#page=25
// https://www.ahslyy.com.cn/col339/891288
// 改造后照片及12层记载支持上部外形。原四层底楼、真实游戏F及室内不变。
// 上部高度、内收深度、非照片侧面均为游戏拟合，非实测或新增可访问楼层。
const oldRing=Object.freeze([
 [5829,-8741.4],[5879.9,-8751],[5884.7,-8726],[5833.9,-8716.3],[5829,-8741.4]
].map(Object.freeze));
const oldTop=16.2,top=42.8,crownTop=46,stone=0xc8cecc,range=560;
const [westNorth,eastNorth,eastSouth,westSouth]=oldRing;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function point(u,depth){
 return mix(mix(westNorth,westSouth,u),mix(eastNorth,eastSouth,u),depth)
  .map(v=>Math.round(v*1000)/1000);
}
const ring=(a,b,front,back)=>Object.freeze([
 point(a,front),point(a,back),point(b,back),point(b,front),point(a,front)
].map(Object.freeze));
const upper=ring(.08,.92,.035,.855);
const crown=ring(.64,.81,.035,.29);
const westSpan=Math.hypot(upper[3][0]-upper[0][0],upper[3][1]-upper[0][1]);
const anchor=Object.freeze(mix(upper[0],upper[3],.5));
const yaw=Math.atan2(upper[0][1]-upper[3][1],upper[3][0]-upper[0][0]);
const westT=Object.freeze([.13,.207,.284,.361,.438,.515,.592,.80,.872,.946]);
export const emergencyTower=Object.freeze({oldRing,oldTop,top,crownTop,upper,crown,anchor,yaw,westSpan,westT,range});

// Main mapped footprint identity, not a building name guess or a mutable array index.
// The existing X c=true path registers genuine triangulated elevated Z/J7/Y7 solids
// immediately, including the same height and silhouette in the flight surface index.
// With c=false, a deferred base>0 face could be absent from the aerial pending list.
export function registerEmergencyTower(id,name,ring,height,draw){
 if(String(id)!=='468171037'||name!=='安徽省急救医学中心'||height!==oldTop||
    ring?.length!==oldRing.length||
    !oldRing.every(([x,z],i)=>ring[i][0]===x&&ring[i][1]===z))return null;
 const tile=Math.floor(anchor[0]/360)+','+Math.floor(anchor[1]/360);
 draw(upper,top,oldTop,stone,tile,[],0,false,true,4,8,
  undefined,undefined,undefined,4,true,{plainWalls:[3],plainWallColor:stone});
 draw(crown,crownTop,top,stone,tile,[],0,false,true,4,1,
  undefined,undefined,undefined,4,true,{plainWalls:[0,1,2,3],plainWallColor:stone});
 return emergencyTower;
}

// One transparent print uses the actual post-renovation lettering. The red
// exterior does not have 省; the original named entrance continues to have it.
export function paintEmergencyTitle(g,w,h){
 g.clearRect(0,0,w,h);
 g.textAlign='center';g.textBaseline='middle';
 const draw=(text,x,size,color)=>{
  const letters=[...text],first=h*.06+size*.5,last=h*.94-size*.5;
  g.fillStyle=color;
  g.font='bold '+Math.round(size)+'px "Noto Sans CJK SC", sans-serif';
  letters.forEach((ch,i)=>g.fillText(ch,x,first+(last-first)*i/(letters.length-1),size));
 };
 draw('中国科学技术大学附属第一医院',w*.28,w*.29,'#294e6b');
 draw('安徽急救医学中心',w*.72,w*.43,'#a33d39');
}

// Draw only the recognizable west upper detail. The opaque stone plane is
// already owned by X; these real attached glass/trim pieces do not duplicate
// the old lower shell or overlay a generic window atlas on the new face.
export function buildEmergencyTowerFacade(T,materials,ground,spec=emergencyTower){
 const {upper,crown,oldTop,top,crownTop,anchor,yaw,westSpan,westT}=spec;
 const root=new T.Group();root.name='中国科大附一院 · 急救医学中心上部外观（拟合）';
 const start=upper[0],end=upper[3],g0=ground(...start),g1=ground(...end),base=(g0+g1)*.5;
 root.position.set(anchor[0],base,anchor[1]);root.rotation.y=yaw;
 // X interpolates the ground height between the two actual wall vertices.
 // Match that same plane, keeping the panes attached even on sloping terrain.
 const floor=x=>g0+(g1-g0)*(x/westSpan+.5)-base;
 const k=landmarkKit(T,materials,root,floor);
 const glass=hubFinish(T,'window'),height=top-oldTop,storey=height/8;
 const at=t=>(t-.5)*westSpan,tint='#b5cbd1',frame='#aeb8b6',pale='#c6cfcc';
 const pane=(x,lo,hi,w)=>k.finishBox(glass,x,(lo+hi)/2,.032,w,hi-lo,.054,tint);
 for(const [i,u] of westT.entries()){
  const x=at(u),w=westSpan*(i===7?.028:.048);
  const lo=oldTop+.70,hi=oldTop+6*storey-.40;
  pane(x,lo,hi,w);
  // Five intermediate transoms are part of the continuous blue belt, not
  // disconnected square storeys. The upper two rows deliberately break it.
  for(let j=1;j<6;j++)k.box(x,oldTop+j*storey,.067,w,.115,.05,'#58707a');
  for(const side of [-1,1])
   k.box(x+side*(w*.5+.038),(lo+hi)/2,.06,.076,hi-lo+.12,.068,frame);
  for(let j=6;j<8;j++){
   const mid=oldTop+storey*(j+.51);
   pane(x,mid-storey*.31,mid+storey*.31,w);
   k.box(x,mid,.067,w,.085,.05,'#71848a');
  }
 }
 // The slightly projecting, pale inscription band follows the photographed
 // tall solid strip. It is new upper cladding, not a solid signboard.
 const band=at(.704),boardWidth=westSpan*.16,boardHeight=height*.89;
 k.box(band,oldTop+height*.5,.022,boardWidth,height-.06,.068,pale);
 const boardIndex=root.children.length;
 k.face(band,oldTop+height*.52,.075,boardWidth-.06,boardHeight,paintEmergencyTitle,0,false,224);
 const board=root.children[boardIndex];
 board.name='急救医学中心 · 双列竖向院名';
 // Only this existing face helper's newly owned material is alpha-tested.
 board.material.alphaTest=.35;board.material.transparent=false;board.material.depthWrite=true;board.material.needsUpdate=true;
 const capNorth=crown[0],capSouth=crown[3],capWidth=Math.hypot(capSouth[0]-capNorth[0],capSouth[1]-capNorth[1]);
 const dot=(p)=>(p[0]-start[0])*(end[0]-start[0])/westSpan+(p[1]-start[1])*(end[1]-start[1])/westSpan-westSpan*.5;
 const capX=dot(capNorth)+capWidth*.87;
 pane(capX,top+.51,crownTop-.46,capWidth*.12);
 k.finish();
 for(const mesh of root.children)if(mesh.isInstancedMesh)
  mesh.name=mesh.material===glass?'急救医学中心 · 原共享蓝灰窗材':'急救医学中心 · 浅石窗边与横格';
 return root;
}
