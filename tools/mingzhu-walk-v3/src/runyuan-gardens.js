// Building numbers follow the estate map. Door thresholds and garden furniture are game placements.
import {runyuanPorch} from './runyuan-porch.js';
import {garden} from './runyuan-square.js';

const limestone='#ccbea5',bronze='#595e55';
function directory(k,blocks,west,paths){
 const b=k.box;
 for(const x of [-1.16,1.16]){b(x,1.11,0,.12,2.22,.13,bronze);k.solid(x,0,.08,.09,2.2);}
 b(0,1.60,.0,2.74,1.79,.13,limestone);b(0,2.54,0,2.93,.11,.44,bronze);
 k.face(0,1.60,.084,2.61,1.64,(g,w,h)=>{
  const u=w/800,v=h/500;g.scale(u,v);g.fillStyle='#eee8d8';g.fillRect(0,0,800,500);g.fillStyle='#314e42';g.fillRect(0,0,800,77);
  g.fillStyle='#f2e9d4';g.font='bold 40px sans-serif';g.fillText('华地润园　楼栋导览',23,54);
  g.font='23px sans-serif';g.textAlign='right';g.fillText(west?'西门':'南门',770,51);g.textAlign='center';
  const px=x=>39+(x-435)*1.86,pz=z=>95+(z+320)*1.1;
  g.fillStyle='#d7dec9';g.fillRect(26,83,746,351);
  g.strokeStyle='#f9f6e8';g.lineWidth=7;g.lineJoin='round';g.lineCap='round';
  for(const path of paths){
   g.beginPath();
   for(const [x,z] of path)g.lineTo(px(x),pz(z));
   g.stroke();
  }
  for(const {number,xz:[x,z]} of blocks){
   const X=px(x),Z=pz(z);g.fillStyle=number===3?'#86643c':'#4c6456';g.fillRect(X-24,Z-14,48,27);g.fillStyle='white';g.font='bold 21px sans-serif';g.fillText(number,X,Z+8);}
  const door=blocks.find(b=>b.number===3).entrance;
  g.fillStyle='#e29837';g.fillRect(px(door[0])-6,pz(door[1])-9,12,6);
  for(const [j,site] of garden.entries()){const X=px(site.x),Z=pz(site.z);g.fillStyle=['#408794','#947853','#a86a48'][j];g.beginPath();g.arc(X,Z,7,0,7);g.fill();}
  g.fillStyle='#334f43';g.font='20px sans-serif';g.fillText('北 ↑',734,115);g.fillText('中庭　石喷泉 · 穹顶圆亭 · 组合滑梯',398,476);
  const X=px(west?470:630),Z=pz(west?-158:-30);g.fillStyle='#ae583d';g.beginPath();g.arc(X,Z,7,0,7);g.fill();g.textAlign='left';g.font='bold 18px sans-serif';g.fillText('您在此',X+10,Z+5);
 },0,true);
}
export function runyuanSites(blocks,paths){
 const sites=blocks.filter(b=>b.number!==3).map(({number:n,entrance:[x,z,yaw]})=>({
  key:'runyuanDoor'+n,name:'华地润园 · '+n+' 栋门楼',x,z,yaw,distance:100,
  spawn:[x+Math.sin(yaw)*2.48,z+Math.cos(yaw)*2.48,yaw+Math.PI],build:(k,context)=>runyuanPorch(k,context,n)
 }));
 sites.push(...garden);
 for(const [west,x,z,yaw] of [[false,638.6,-37.4,.56],[true,474.1,-156.4,-1.72]]){
  sites.push({key:west?'runyuanWestIndex':'runyuanSouthIndex',name:'华地润园 · '+(west?'西门':'南门')+'楼栋导览',x,z,yaw,
   spawn:[x+Math.sin(yaw)*2.85,z+Math.cos(yaw)*2.85,yaw+Math.PI],build:k=>directory(k,blocks,west,paths)});
 }
 return sites;
}
