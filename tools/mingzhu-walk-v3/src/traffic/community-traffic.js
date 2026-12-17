// The crossing is at distance zero. Cars keep right and follow rounded corners of the mapped lane.
const wrap=(v,n)=>((v%n)+n)%n;
export const phases = time => {
  const t=wrap(time,40);
  return {vehicle:t<19?'green':t<22?'amber':'red',walk:t>=24&&t<36,admit:t>=24&&t<28,
    remaining:Math.ceil(t<24?24-t:t<36?36-t:64-t)};
};
export function laneLoop(site, route) {
  if (!route.length) return null;
  const center=[site.x,site.z], pts=[center,...route.slice(1),route[0],center];
  const samples=[center];
  for(let j=1;j<pts.length-1;j++){
    const a=pts[j-1],p=pts[j],b=pts[j+1];
    const prev=Math.hypot(p[0]-a[0],p[1]-a[1]),next=Math.hypot(b[0]-p[0],b[1]-p[1]);
    const trim=Math.min(2.7,prev*.26,next*.26);
    const s=p.map((v,i)=>v+(a[i]-v)*trim/prev),e=p.map((v,i)=>v+(b[i]-v)*trim/next);
    for(let i=0;i<=6;i++){const t=i/6; samples.push(p.map((v,k)=>(1-t)**2*s[k]+2*t*(1-t)*v+t*t*e[k]));}
  }
  const curb=Math.min(site.width*.20,1.25);
  const points=samples.map((p,j)=>{
    const a=samples[(j+samples.length-1)%samples.length],b=samples[(j+1)%samples.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
    return [p[0]-curb*dz/l,p[1]+curb*dx/l];
  });
  points.push(points[0]);
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=lengths.at(-1);
  function at(distance){
    const d=wrap(distance,total);let lo=0,hi=points.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(lengths[mid]<=d)lo=mid;else hi=mid;}
    const a=points[lo],b=points[lo+1],t=(d-lengths[lo])/(lengths[lo+1]-lengths[lo]||1);
    return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,heading:Math.atan2(b[0]-a[0],b[1]-a[1])};
  }
  return {total,at};
}

export function advanceLane(site,dt,obstructed) {
  const car=site.car;if(!car)return;
  const loop=car.route??site.loop;
  const phase=phases(site.time),lineDistance=car.route?
    ((site.x-car.pose.x)*site.sin+(site.z-car.pose.z)*site.cos)-5.05:loop.total-car.distance-5.05;
  const approaching=lineDistance>=-.06&&lineDistance<25&&(!car.route||
    Math.cos(car.pose.heading-site.yaw)>.7&&Math.hypot(site.x-car.pose.x,site.z-car.pose.z)<lineDistance+8);
  const mustStop=site.crossing.inside || (site.signal?phase.vehicle!=='green':site.crossing.waiting);
  let target=car.route&&Math.hypot(site.x-car.pose.x,site.z-car.pose.z)>21?7.5:3.05;
  if(approaching&&mustStop)target=Math.min(target,Math.sqrt(3.5*Math.max(0,lineDistance)));
  const probe=loop.at(car.distance+Math.max(1.05,car.speed*.95));
  if(obstructed(probe))target=0;
  car.speed+=Math.sign(target-car.speed)*Math.min(Math.abs(target-car.speed),dt*(target<car.speed?2.25:1.22));
  let delta=car.speed*dt;
  if(approaching&&mustStop)delta=Math.min(delta,Math.max(0,lineDistance));
  const next=loop.at(car.distance+delta);
  if(obstructed(next)){delta=0;car.speed=0;}
  if(delta<.0001&&target<.13)car.speed=0;
  car.distance=car.route?car.distance+delta:wrap(car.distance+delta,loop.total);
  car.pose=loop.at(car.distance);car.braking=target<car.speed-.12||car.speed<.3;
}

export function advanceCrossing(s,dt,occupied) {
  const p=s.crossing,phase=phases(s.time),edge=s.width/2+.82;
  if(!p.inside){
    const run=Math.floor((s.time-24)/40);
    p.waiting=!phase.admit || occupied;
    if(phase.admit&&run!==p.lastRun&&!occupied){
      p.inside=true;p.waiting=false;p.lastRun=run;p.progress=0;
    }
  }
  if(p.inside){
    p.progress=Math.min(1,p.progress+dt*1.32/(2*edge));
    p.x=p.from*edge*(1-2*p.progress);
    if(p.progress>=1){p.inside=false;p.from=-p.from;}
  }else p.x=p.from*edge;
  // On informal crossings the next arriving pedestrian claims priority shortly before stepping off.
  p.waiting=!p.inside && (wrap(s.time,40)>=19 && wrap(s.time,40)<28 && p.lastRun!==Math.floor((s.time-24)/40));
  if(!p.inside && wrap(s.time,40)>=19 && wrap(s.time,40)<24)p.waiting=true;
}
