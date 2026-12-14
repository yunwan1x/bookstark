// Bake only surface entrances in the loaded game so ground, waterways,
// collision bodies and protected handcrafted places agree with the runtime.
window.houseSurvey=()=>{
 const result=[],skip={},missing=[],seen=new Set(),used=new Set();
 const omit=k=>skip[k]=(skip[k]??0)+1;
 const existing=[...__mzDoors.gates,...__mzDoors.shops,...__mzPortals];
 const points=__mzFlyover.zones.filter(r=>r[0]==='building');
 const index=new Map(),code=(x,z)=>Math.floor(x/40)*10000+Math.floor(z/40);
 for(const p of existing){
  const k=code(p.x,p.z);
  if(!index.has(k))index.set(k,[]);index.get(k).push(p);
 }
 const safe=(x,z)=>__mzSafeStreetPose([x,z,0,0])&&!__mzLandmarks.blocks(x,z,0,false)&&!__mzGateBlocks(x,z,false);
 function add(id,name,use,ring,height,family,custom=false){
  if(!ring||ring.length<3||['roof','grandstand','pavilion'].includes(use)){omit('structure');return;}
  const pts=ring.slice();if(pts[0][0]===pts.at(-1)[0]&&pts[0][1]===pts.at(-1)[1])pts.pop();
  const sides=pts.map(([x,z],i)=>{const [a,b]=pts[(i+1)%pts.length],dx=a-x,dz=b-z,len=Math.hypot(dx,dz);return{x,z,dx,dz,len,cross:x*b-z*a};});
  const area=sides.reduce((s,e)=>s+e.cross,0)*.5,sign=Math.sign(area);
  if(Math.abs(area)<9||height<2.4){omit('small');return;}
  const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,cz=pts.reduce((s,p)=>s+p[1],0)/pts.length;
  const k=Math.round(cx*4)+','+Math.round(cz*4);
  if(seen.has(k)){omit('duplicate');return;}seen.add(k);
  if(!cityBounds(cx,cz,-90)&&!pts.some(p=>cityBounds(...p,-10))){omit('outside');return;}
  const near=[];
  for(const e of sides){
   const a=code(e.x+e.dx/2,e.z+e.dz/2);
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const p of index.get(a+i*10000+j)??[]){
    const u=Math.max(0,Math.min(1,((p.x-e.x)*e.dx+(p.z-e.z)*e.dz)/(e.len*e.len)));
    if(Math.hypot(e.x+u*e.dx-p.x,e.z+u*e.dz-p.z)<(p.shop?2.8:6))near.push(p);
   }
  }
  if(near.some(p=>!p.shop&&p.key.startsWith('visit-'))||/正大广场|华地润园|骆岗机场航站|合肥南站站房|山姆会员商店/.test(name)){omit('existing');return;}
  const road=__mzNavigation.nearby({x:cx,z:cz})[0];
  for(const e of sides){
   e.u=sign*e.dz/e.len;e.v=-sign*e.dx/e.len;
   const x=e.x+e.dx/2,z=e.z+e.dz/2;
   e.cost=(road?Math.hypot(x-road.point.x,z-road.point.z):0)-Math.min(10,e.len);
  }
  sides.sort((a,b)=>a.cost-b.cost);
  let pos;
  // Rounded façades can consist entirely of short segments. Check their
  // midpoints with the same street clearance, without widening the sign.
  const short=sides.every(e=>e.len<1.45);
  outer:for(const d of [1.22,2.25,3.5,5.3,8,12,18,25,36,54,80])for(const f of [.5,.25,.75,.13,.87])for(const e of sides.slice(0,16)){
   if(short?(e.len<.35||f!==.5):e.len*Math.min(f,1-f)<.72||e.len<1.45)continue;
   const x=e.x+e.dx*f,z=e.z+e.dz*f;
   const a=Math.round((x+d*e.u)*100)/100,b=Math.round((z+d*e.v)*100)/100;
   if(used.has(Math.round(a/3)+':'+Math.round(b/3))||near.some(p=>Math.hypot(p.x-a,p.z-b)<4.5))continue;
   if(!safe(a,b)||!safe(a+e.u*.71,b+e.v*.71))continue;
   used.add(Math.round(a/3)+':'+Math.round(b/3));
   pos=[a,b,Math.round(Math.atan2(e.u,e.v)*10000)/10000,d,Math.round(e.len*Math.min(f,1-f)*20)/10];break outer;
  }
  if(!pos){missing.push([id,name,Math.round(cx),Math.round(cz)]);return;}
  result.push([id,name,use,family,Math.round(height*10)/10,Math.round(Math.abs(area)),road?.s.name??'',custom,...pos]);
 }
 for(const [,id,name,use,h,ring] of points){
  const height=J7.get(ring)??(h>2?h:10);
  add(id,name,use,ring,height,facadeStyle(use,0,height),!J7.has(ring));
 }
 for(const [i,[height,family,ring]] of __mzFill.houses.entries()){
  const [x,z]=ring[0];
  add('i'+Math.round(x*10)+'_'+Math.round(z*10),'','',ring,height,family);
 }
 return {skip,missing,result};
};
