import {applyFinish} from '../buildings/interior-finishes.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {hubFinish,panel,cloud,steel,charcoal} from '../landmarks/hub-kit.js';
import {rim,forecourt,height,xy,doors,front,fingers,levels,curbs,atriumLevels} from './terminal-plan.js';
const pi=Math.PI,tau=2*pi,ivory='#f7f1df',bronze='#ba8660';
const daylight='#fffcf2',ice='#a8dce8';
const N=432,outline=Array.from({length:N+1},(_,i)=>{
 const angle=i*tau/N;return {angle,R:rim(angle)};
});
export const voidRadius=y=>y===0?0:y===levels[1]?16:29;
export function upperEdge(a){
 return Math.min(rim(a),Math.max(76,forecourt(a)));
}
// Sweep a continuous skin round the actual walkable footprint. Interior and
// exterior use the same boundary, centre light and radial skylights.
export function terminalShell(ctx,root,v=null){
 const {T,materials}=ctx,inside=!!v,k=v?v.kit(root):landmarkKit(T,materials,root,()=>0);
 const mats=new Map();
 function sheet(name,n,m,point,color,lit=false,shine=.11){
  const points=[],idx=[],uv=[];
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const p=point(i/n,j/m,i,j);
   points.push(...p);uv.push(i/n,j/m);
   const a=i*(m+1)+j;
   if(i&&j)idx.push(a-m-2,a-1,a,a-m-2,a,a-m-1);
  }
  const court=name==='旅客楼板',key=court?'court':color;
  let mat=mats.get(key);
  if(!mat){
   const opts={color,side:T.DoubleSide,...(lit?{toneMapped:false}:{metalness:shine,roughness:.38,...(inside?{emissive:color,emissiveIntensity:color===ivory?.25:.105}:{})})};
   mat=v?v.material(opts,lit):lit?new T.MeshBasicMaterial(opts):new T.MeshStandardMaterial(opts);
   if(court)applyFinish(T,mat,'terminalCourt');
   mats.set(key,mat);
  }
  let geo;
  if(v)geo=v.geometry(points,idx,uv);
  else{
   geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
   geo.setIndex(idx);geo.computeVertexNormals();
  }
  if(court){
   // The increasing polar radius faces down by default. Use an upward normal for the terrazzo.
   const tri=geo.index.array;
   for(let i=0;i<tri.length;i+=3)[tri[i+1],tri[i+2]]=[tri[i+2],tri[i+1]];
   geo.computeVertexNormals();
  }
  const mesh=new T.Mesh(geo,mat);mesh.name=name;mesh.receiveShadow=true;root.add(mesh);return mesh;
 }
 const polar=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
 const aperture=a=>21/Math.cos(((a+pi/6)%(pi/3))-pi/6);
 function roof(a,r,off=0){
  const [x,z]=xy(a,r);
  return [x,height(x,z)+off,z];
 }
 sheet('凤凰翼 · 连续双曲屋面',N,34,(_,t,i)=>{
  const {angle:a,R}=outline[i],r=aperture(a);
  return roof(a,r+(R+6-r)*t);
 },inside?ivory:'#c78d59',false,inside?.03:.26);
 sheet('中央六边形天窗',72,6,(f,t)=>roof(f*tau,aperture(f*tau)*t,1.62*(1-t)),inside?'#cef2fc':'#63a2b8',inside);
 for(let j=0;j<36;j++){
  const a=j*tau/36;
  for(let i=0;i<4;i++)k.rod(...roof(a,aperture(a)*i/4,1.62*(1-i/4)),...roof(a,aperture(a)*(i+1)/4,1.62*(1-(i+1)/4)),j%6?.116:.29,ivory);
 }
 for(let j=1;j<=4;j++)for(let i=0;i<36;i++){
  const a=i*tau/36,b=(i+1)*tau/36;
  k.rod(...roof(a,aperture(a)*j/4,1.62*(1-j/4)),...roof(b,aperture(b)*j/4,1.62*(1-j/4)),j===4?.49:.14,ivory);
 }
 sheet('冠檐 · 银白包边',N,1,(_,t,i)=>roof(outline[i].angle,outline[i].R+6,.18-1.61*t),cloud);
 // Fine radial structural seams with a second tier of curved ribs.
 for(let i=0;i<N;i+=(inside?6:3)){
  const {angle:a,R}=outline[i],r=aperture(a);
  const rib=t=>roof(a,r+(R+5-r)*t,inside?-.27:.18);
  for(let j=0;j<12;j++)k.rod(...rib(j/12),...rib((j+1)/12),inside?.385:.225,inside?'#decbb4':'#f2c390');
 }
 for(const {a,length} of [...fingers,{a:pi,length:151}]){
  function windowPoint(f,t){
   const half=1.7+Math.sin(pi*f)**.67*5.12;
   const [x,z]=xy(a,24+(length-37)*f,(2*t-1)*half);
   return [x,height(x,z)+(inside?-.65:.64),z];
  }
  sheet('引导天窗 · 指廊光带',44,4,windowPoint,inside?'#e6f9ff':'#508394',inside);
  for(let i=0;i<44;i++){
   for(const t of [0,.5,1])k.rod(...windowPoint(i/44,t),...windowPoint((i+1)/44,t),t===.5?.14:.44,ivory);
   if(i%2===0)k.rod(...windowPoint(i/44,0),...windowPoint(i/44,1),.15,steel);
  }
 }
 // The open side of each trumpet faces the atrium. An elliptical cap
 // and a ring of diagonal ribs bring daylight down the inside of the C.
 for(let j=0;j<8;j++){
  const a=(j+.5)*tau/8,[x,z]=xy(a,51.5),top=height(x,z);
  function point(f,t){
   const b=a+pi+(f-.5)*pi*1.55,rad=2.14+13.36*t**4+.64*Math.sin(pi*t);
   const [dx,dz]=xy(b,rad);
   return [x+dx,height(x+dx,z+dz)*t-.28,z+dz];
  }
  if(inside){
   sheet('白色 C 形支撑',36,23,point,'#fffaf0',false,.015);
   for(let f=0;f<=12;f++)for(let t=0;t<16;t++){
    k.rod(...point(f/12,t/16),...point(f/12,(t+1)/16),f%12?.095:.38,f%12?'#e2d6c5':daylight);
   }
   k.cyl(x,.39,z,6.27,.78,6.27,bronze);
  }
  const cap=(f,t)=>{
   const [X,Z]=xy(f*tau,t*9.7);
   return [x+X,height(x+X,z+Z)+(inside?-1.1:.41+1.51*(1-t*t)),z+Z];
  };
  sheet('气泡天窗',36,4,cap,inside?'#f0fbff':'#79acbf',inside);
  for(let i=0;i<24;i++){
   k.rod(...cap(i/24,1),...cap((i+1)/24,1),.41,ivory);
   if(i%3===0)k.rod(...cap(i/24,0),...cap(i/24,1),.091,ivory);
  }
 }
 const glass=hubFinish(T,'glass');
 for(let i=0;i<N;i++){
  const {angle:a,R}=outline[i],{angle:b,R:r}=outline[i+1],[x,z]=xy(a,R),[X,Z]=xy(b,r);
  const len=Math.hypot(x-X,z-Z),count=Math.ceil(len/6.1),yaw=Math.atan2(z-Z,X-x);
  for(let j=0;j<count;j++){
   const u=x+(X-x)*(j+.5)/count,d=z+(Z-z)*(j+.5)/count,h=height(u,d),w=len/count;
   k.box(u,h*.5,d,.134,h,.18,steel,yaw);
   if(!inside||d<-157){
    k.finishBox(glass,u,h*.5,d,w+.027,h,.107,inside?'#bed2da':cloud,yaw);
   }else{
    k.box(u,.52,d,w+.08,1.04,.26,ivory,yaw);
    k.finishBox(glass,u,h-5.5,d,w+.027,11,.084,steel,yaw);
   }
   for(const y of [6.73,14.06,21.8,h-.4])k.box(u,y,d,w+.095,.21,.33,steel,yaw);
  }
 }
 if(!inside){k.finish();return;}
 for(const y of atriumLevels){
  const r=voidRadius(y),edge=a=>y===levels[2]?upperEdge(a):rim(a);
  // The outdoor apron reaches -.010 m under the arrivals hall. Only the
  // ground-floor finish must clear it. No change to the walking planes.
  sheet('旅客楼板',N,1,(_,t,i)=>{const a=outline[i].angle;return polar(a,r+t*(edge(a)-r),y?y-.035:0);},'#b9c5cf');
  if(!y)continue;
  sheet('楼板底面',N,1,(_,t,i)=>{const a=outline[i].angle;return polar(a,r+t*(edge(a)-r),y-.63);},'#d6cdbf');
  for(const radius of [()=>r,...(y===levels[2]?[edge]:[])]){
   sheet('中庭环廊 · 黄铜收边',N,1,(_,t,i)=>{const a=outline[i].angle;return polar(a,radius(a),y-.65+t*.78);},bronze);
   for(let i=0;i<144;i++){
    const a=tau*i/144,b=tau*(i+1)/144;
    if(radius===edge&&edge(a)>80)continue;
    k.rod(...polar(a,radius(a),y+1.16),...polar(b,radius(b),y+1.16),.106,charcoal);
    k.rod(...polar(a,radius(a),y),...polar(a,radius(a),y+1.17),.082,steel);
   }
  }
 }
 for(const y of atriumLevels)for(const r of [33,42,63,71]){
  const ring=y+.003;
  for(let i=0;i<112;i++)k.rod(...polar(i*tau/112,r,ring),...polar((i+1)*tau/112,r,ring),.085,bronze);
 }
 for(const {y,exit} of curbs)for(const [i,x] of doors.entries()){
  k.box(x,y+2.13,front+.22,12,4.36,.4,charcoal);
  k.finishBox(glass,x,y+1.94,front+.49,10.41,3.74,.21,steel);
  k.face(x,y+4.41,front+.58,11.5,1.07,panel((i+1)+' 号门    '+exit+'     EXIT','',charcoal),0,true,448);
 }
 // No physical 2F bridge yet; point back into the hall instead of drawing a door.
 for(const x of doors)k.staticTransitPanel(x,levels[1]+4.41,front+.58,11.5,1.07,{title:'⇅  乘电梯至 1F 地面交通',bg:charcoal},0,true,448);
}
