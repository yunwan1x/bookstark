// Offline repair pass. Move only the bend or setback of a procedural road.
// Preserve its cut, every shared junction and all handcrafted estates.
window.yardClearance=({graph,cuts},ids)=>{
 const fixed=new Set(Object.values(cuts).flat().map(String)),owners=new Map();
 for(const [i,[kind,,path]] of graph.entries())for(const p of path){
   const k=String(p);
   if(!owners.has(k))owners.set(k,[]);
   owners.get(k).push(i);
   if(kind==='runyuan')fixed.add(k);
 }
 const hits=(p,q)=>{
   const [x,z]=p,dx=q[0]-x,dz=q[1]-z,len=Math.hypot(dx,dz),n=Math.ceil(len/.52),h=Math.atan2(dx,dz);
   if(len<3.6)return 1e4;
   let count=0;
   for(let j=0;j<=n;j++){
    const X=x+dx*j/n,Z=z+dz*j/n;
    if(__mzCanMove(X,Z,h,null)===null||__mzTrees().nearPlant(X,Z,1.5))count++;
   }
   return count;
 };
 const test=path=>path.reduce((v,p,i)=>i?v+hits(path[i-1],p):0,0);
 const updates=[],failed=[],bends=[];
 for(const id of ids){
  const path=graph[id][2];
  if(!test(path))continue;
  let ok=false;
  outer:for(let r=.36;r<=7.5;r+=.36)for(const p of path){
   const k=String(p),rows=owners.get(k);
   if(fixed.has(k)||!rows)continue;
   for(let j=0;j<16;j++){
    const a=j*Math.PI/8;
    const q=[p[0]+Math.sin(a)*r,p[1]+Math.cos(a)*r].map(n=>Math.round(n*100)/100);
    const trial=rows.map(i=>graph[i][2].map(z=>String(z)===k?q:z));
    if(trial.some(test))continue;
    for(const [i,row] of rows.entries())graph[row][2]=trial[i];
    owners.set(String(q),rows);
    updates.push([rows,p,q]);ok=true;break outer;
   }
  }
  if(!ok&&path.length===2&&graph[id][0]!=='runyuan'){
   const [[x,z],[X,Z]]=path,l=Math.hypot(X-x,Z-z),sn=(X-x)/l,cs=(Z-z)/l;
   detour:for(let r=.6;r<=12;r+=.6)for(const sign of [-1,1])for(const f of [.75,.25,.5,.88,.12]){
    const q=[x+(X-x)*f+cs*r*sign,z+(Z-z)*f-sn*r*sign].map(n=>Math.round(n*100)/100);
    if(!test([path[0],q,path[1]])){bends.push([id,q]);ok=true;break detour;}
   }
  }
  if(!ok&&path.length===2&&graph[id][0]!=='runyuan'){
    const [[x,z],[X,Z]]=path,l=Math.hypot(X-x,Z-z),sn=(X-x)/l,cs=(Z-z)/l;
    if(owners.get(String(path[0]))?.length===1&&!fixed.has(String(path[0]))){
      detour:for(let gap=.9;gap<=9;gap+=.9)for(const d of [6,12,20,30])for(const sign of [-1,1])for(let off=.6;off<=8;off+=.6){
        const a=[x+sn*gap,z+cs*gap].map(n=>Math.round(n*100)/100);
        const b=[X-sn*d+cs*off*sign,Z-cs*d-sn*off*sign].map(n=>Math.round(n*100)/100);
        if(!test([a,b,path[1]])){updates.push([[id],path[0],a]);bends.push([id,b]);ok=true;break detour;}
      }
    }
  }
  if(!ok)failed.push([id,test(path),path.map(([x,z])=>[x,z,__mzCanMove(x,z,Math.atan2(path[1][0]-path[0][0],path[1][1]-path[0][1]),null)])]);
 }
 return {updates,bends,failed,body:__mzPlayerBody(),driving:d9};
};

window.laneAudit=()=>{
 const sites=__mzRoadSigns.junctions.sites;
 const arms=sites.flatMap(s=>s.arms);
 const measured=arms.filter(a=>a.way&&a.laneCount>0);
 const lanes={},issues=[];
 for(const a of measured){
  if(a.inbound>a.width+.01||!Number.isFinite(a.inbound)||a.inbound/a.laneCount<1.92)issues.push([a.way,a.laneCount,a.width,a.inbound]);
  lanes[a.laneCount]=(lanes[a.laneCount]??0)+1;
 }
 const byWay=new Map();
 for(const s of __mzNavigation.segments){
   if(!s.policy?.priority&&!s.policy?.tidal)continue;
   byWay.set(s.way,s);
 }
 return {sites:sites.length,arms:arms.length,matched:measured.length,lanes,issues,
   tidal:[...byWay.values()].filter(s=>s.policy.tidal).length,bus:[...byWay.values()].filter(s=>s.policy.priority).length,
   yards:__mzCampusRoads.streets.length,segments:__mzNavigation.segments.length};
};
window.lanePhoto=(name,index,stage)=>{
 const outer=__mzFill.outer;
 const pool=outer.roads.filter(r=>r[2]===name&&(outer.tags[r[1]].priority||outer.tags[r[1]].tidal));
 const picks=[];
 for(const [,id,,,level,path] of pool){
  if(level)continue;
  for(let k=1;k<path.length;k++){
   const [x,z]=path[k-1],[X,Z]=path[k],dx=X-x,dz=Z-z;
   const size=Math.hypot(dx,dz),count=Math.ceil(size/75);
   if(size/count<29)continue;
   const tag=outer.tags[id],sign=tag.tidal||(tag.oneway==='-1'?-1:1);
   for(let j=0;j<count;j++){
    const t=(j+.5)/count;
    picks.push({x:x+dx*t,z:z+dz*t,s:sign*dx/size,c:sign*dz/size,id,tag,l:size,count});
   }
  }
 }
 const {x,z,s,c,id,tag}=picks.sort((a,b)=>b.l-a.l)[index];
 const g=K(x,z);
 day.select(stage);day.offset+=stage===0?60:stage===2?26:0;
 __mzBusExit(x,z,Math.atan2(s,c));__mzFirstPerson=true;__mzSurvey.arrive(x,z);window.qa.tick(46,true);
 for(let k=0;k<9;k++){__mzFill.stream.update(x,z);__mzSections.update(x,z,false);}
 _7.position.set(x-s*17,g+12,z-c*17);
 _7.lookAt(x+s*4,g,z+c*4);v7.render(U,_7);
 return {id,name,x,z,lanes:tag.lanes,flow:tag.activeFlow,tidal:tag.tidal,bus:tag.priority,minute:day.minute};
};
