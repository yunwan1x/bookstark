// One simulation-only shuttle on the surveyed ground-level section by 利辛路.
// No new track, passenger stop, real service number, or timetable.
const way='1254891815',name='合新高速线';
const survey=[
 [3444.5,-13347.6],[3524,-13459.2],[3596.9,-13561.5],[3605.5,-13573.5],[3776.7,-13813.9],
 [3790.6,-13833.3],[3915.7,-14008.8],[3943.8,-14046.1],[3972.4,-14081.2],[4004.5,-14114.7],
 [4038.5,-14143.8],[4071.8,-14169.5],[4106.1,-14192.1],[4143.2,-14212.1],[4180.4,-14230.6],
 [4223.8,-14247.2],[4272.1,-14262.4],[5021.6,-14464.7],[5093.4,-14484.8],[5149.6,-14502.3],[5906.1,-14755.6]
];
// Distances refer to the same forward car pivot in both directions. Its full
// consist occupies [1465.35,2097.02]m inside the surveyed [1430,2124]m block.
const low=1430,high=2124,from=1608,to=2088,dwell=8,run=60,period=2*(run+dwell),cars=6;
const wrap=(t,p)=>((t%p)+p)%p;
const ramp=u=>u*u*u*(10+u*(-15+6*u));
const smooth=u=>u<=.5?ramp(u):1-ramp(1-u);
const inBox=(a,b,[x,X,z,Z],m)=>Math.max(a[0],b[0])>=x-m&&Math.min(a[0],b[0])<=X+m&&
 Math.max(a[1],b[1])>=z-m&&Math.min(a[1],b[1])<=Z+m;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function gapTo(p,a,b){
 const x=b[0]-a[0],z=b[1]-a[1],d=x*x+z*z;
 const t=d?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/d)):0;
 return (p[0]-a[0]-x*t)**2+(p[1]-a[1]-z*t)**2;
}
function segmentGap(a,b,c,d){
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
 return Math.min(gapTo(a,c,d),gapTo(b,c,d),gapTo(c,a,b),gapTo(d,a,b));
}

export function hefeiXinLixinService(data,linePose){
 const row=data.rail.find(r=>r[0]===way),points=row?.[3];
 if(row?.[1]!==name||row?.[2]!==0||points?.length!==survey.length||
    !points.every(([x,z,y],i)=>x===survey[i][0]&&z===survey[i][1]&&y===0))return null;
 const path=linePose(points),section=[path.point(low)];let d=0;
 for(let i=1;i<points.length;i++){
  d+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
  if(d>low&&d<high)section.push(points[i]);
 }
 section.push(path.point(high));
 const xs=section.map(p=>p[0]),zs=section.map(p=>p[1]),box=[Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)];
 const otherRoutes=[...data.train.map(([,p])=>p),data.rail.find(r=>r[0]==='444747951')?.[3]??[]];
 // A future existing service on either nearby running axis invalidates the
 // block. Check intervening segments too, not just vertices or route names.
 for(const p of otherRoutes)for(let i=1;i<p.length;i++){
  const a=p[i-1],b=p[i];
  if(inBox(a,b,box,9)&&section.some((q,j)=>j>0&&segmentGap(a,b,section[j-1],q)<9**2))return null;
 }
 return {path,stockId:way,cars,period,section,
  stateAt(time){
   const t=wrap(time,period),u=t<dwell?0:t<dwell+run?smooth((t-dwell)/run):
    t<2*dwell+run?1:1-smooth((t-2*dwell-run)/run);
   // Change which lamp leads halfway through each complete standstill.
   return {d:from+(to-from)*u,reverse:t<dwell*.5||t>=run+dwell*1.5};
  },
  nearby(x,z,limit){
   // Bound the complete block, not the lead pivot, before sampling the clock.
   const [a,b,c,d]=box,dx=Math.max(0,a-x,x-b),dz=Math.max(0,c-z,z-d);
   if(dx*dx+dz*dz>limit*limit)return false;
   const viewer=[x,z];
   return section.some((p,i)=>i>0&&gapTo(viewer,section[i-1],p)<=limit*limit);
  }
 };
}

// Fit only this stock's two existing shoes to the existing wire. The other
// stock, rails, colour buffers and model materials remain shared and untouched.
export function prepareLixinStock({T,materials},stock){
 const {root}=stock;
 const pose=new T.Matrix4(),adjust=new T.Matrix4().makeScale(1,(5.6-4.39)/(5.917-4.39),1);
 adjust.elements[13]=4.39*(1-adjust.elements[5]);
 const edits=[];
 for(const n of [1,4]){
  const parts=[];
  for(const mesh of root.children[n]?.children??[]){
   if(!mesh.isInstancedMesh||mesh.material!==materials.shape||
      mesh.geometry!==materials.unit&&mesh.geometry!==materials.round)continue;
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,pose);
    const m=pose.elements,x=m[12],y=m[13],z=m[14],box=mesh.geometry===materials.unit;
    const shoe=box&&Math.abs(x)<.001&&Math.abs(y-5.88)<.001&&Math.abs(z+11.41)<.001;
    const arm=!box&&Math.abs(Math.abs(x)-.41)<.001&&Math.abs(y-(y<5?4.755:5.495))<.001&&Math.abs(z+(y<5?12.43:12.42))<.001;
    if(shoe||arm)parts.push({mesh,i,shoe});
   }
  }
  if(parts.length!==5||parts.filter(p=>p.shoe).length!==1)return null;
  edits.push(...parts);
 }
 const ends=[root.children[0],root.children.at(-1)].map(car=>car?.getObjectByName(root.userData.variant+' · 流线头罩'));
 if(ends.some(m=>!m?.isMesh))return null;
 for(const {mesh,i} of edits){mesh.getMatrixAt(i,pose);mesh.setMatrixAt(i,pose.premultiply(adjust));}
 for(const mesh of new Set(edits.map(p=>p.mesh))){
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.computeBoundingBox();
 }
 const skins=ends.map(({geometry,material})=>({geometry,material}));let reversed=false;
 return reverse=>{
  if(reverse===reversed)return;reversed=reverse;
  ends.forEach((mesh,i)=>Object.assign(mesh,skins[reverse?1-i:i]));
 };
}
