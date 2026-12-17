import {parkingRow} from '../world/district-mods.js';
import {MinHeap} from '../roads/street-navigation.js';
// Ground parking lots come from the same survey rows that paint the white lines.
export function parkingOptions(rows,portals,nav,free){
 const bays=rows.flatMap(([x,z,yaw,n],lot)=>{
  const {count,pitch,shape,angle,ev,rate,use}=parkingRow(x,z,yaw,n);
  return Array.from({length:count},(_,i)=>{
   const off=(i+.5-count/2)*pitch;
   const label=(ev===i?'充电标识 · ':use?use+' · ':'')+['地面车位','斜列车位','平行车位'][shape];
   return {x:x+Math.cos(yaw)*off,z:z-Math.sin(yaw)*off,yaw:yaw+angle,key:'bay-'+lot+'-'+i,
    name:label+' '+(lot+1)+'-'+(i+1)+(rate?' · 标价 ¥'+rate+'/小时':'')};
  });
 });
 function options(item){
  const [x,z]=item.coords;
  const garage=portals.find(p=>p.key===item.key||p.key==='parkingMallB'&&
   (/^(greenParty|mallGate|mallInterior|mallCinema|mallSecond|mallThird|mallFourth|mallFifth|mallSixth|mallBasement)/.test(item.key)||item.text.includes('正大广场'))||
   p.key==='parkingSamB'&&item.text.includes('山姆'));
  if(garage)return [{garage,coords:garage.spawn,key:garage.key,text:garage.name+' · 地库入口',exact:true}];
  const candidates=bays.map(b=>({...b,d:Math.hypot(b.x-x,b.z-z)})).filter(b=>b.d<220).sort((a,b)=>a.d-b.d);
  const result=[];
  for(const b of candidates){
   if(!free(b)||!nav.nearby(b,null,null,1).some(s=>s.gap<38))continue;
   result.push({key:b.key,coords:[b.x,b.z,b.yaw],text:b.name,exact:true,bay:b});
   if(result.length>=4)break;
  }
  return result;
 }
 return {bays,options,free};
}

// Small interior routes use the room's existing collision function in local
// coordinates. A visible, controllable walk takes place along every segment.
export function walkRoute(x,z,X,Z,clear,h=.3){
 const nodes=new MinHeap(),seen=new Set(),start={x,z,i:0,j:0,n:0};
 const dist=p=>Math.hypot(X-p.x,Z-p.z);
 function safe(p,q){
  const n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/.10);
  for(let i=1;i<=n;i++)if(!clear(p.x+(q.x-p.x)*i/n,p.z+(q.z-p.z)*i/n))return false;
  return true;
 }
 if(safe(start,{x:X,z:Z}))return [{x:X,z:Z}];
 nodes.push([0,start]);
 while(nodes.items.length&&seen.size<7000){
  const [,p]=nodes.pop(),id=p.i*10000+p.j;
  if(seen.has(id))continue;
  seen.add(id);
  if(dist(p)<h*1.5&&safe(p,{x:X,z:Z})){
   const path=[{x:X,z:Z}];
   for(let a=p;a.parent;a=a.parent)if(!safe(a.parent,path.at(-1)))path.push({x:a.x,z:a.z});
   return path.reverse();
  }
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]){
   const i=p.i+a,j=p.j+b;
   if(seen.has(i*10000+j))continue;
   const q={x:x+i*h,z:z+j*h,i,j,parent:p,n:p.n+Math.hypot(a,b)*h};
   if(safe(p,q))nodes.push([dist(q)+q.n,q]);
  }
 }
 return null;
}
export function followLeg(path,x,z,step){
 const p=path[0],d=Math.hypot(p.x-x,p.z-z),f=Math.min(1,step/(d||1e-8));
 if(f===1)path.shift();
 return [x+(p.x-x)*f,z+(p.z-z)*f,Math.atan2(p.x-x,p.z-z)];
}
