import {seedOf} from '../core/city-simulation.js';
import {quarter,heldPlot,roll} from '../world/district-mods.js';
import {routine} from '../characters/behavior-mods.js';
// Ground props are outside the cycle track. Leave a clear walking strip on
// the near side. Never put a generated vertical object on a traffic surface.
const sidewalk={primary:7,secondary:6,tertiary:5};
const profiles={
 home:['locker','fitness','bench','bin','hydrant','locker'],
 school:['bench','bollards','bin','advert','locker'],
 old:['kiosk','hydrant','bench','bin','cabinet','kiosk'],
 business:['kiosk','advert','bench','locker','bin','advert'],
 park:['fitness','bench','bin','bench','bollards'],
 lake:['bench','bin','fitness','bollards'],
 hospital:['bench','advert','bin','cabinet','hydrant'],
 industry:['cabinet','hydrant','site','bollards','cabinet'],
 works:['site','site','cabinet','bollards'],
 mixed:['kiosk','locker','cabinet','hydrant','advert','bench','bin','bollards']
};
const amenities={
 home:['guard','square','board','rack','charge','bed'],village:['square','board','bed'],
 old:['square','board','rack','bed'],business:['stop','charge','square','bed'],dense:['square','stop','rack','charge'],
 industry:['guard','charge','rack','board'],school:['stop','guard','board','rack'],
 hospital:['stop','water','rack','board'],park:['water','bed','square','board'],lake:['stop','bed','water','square'],
 mixed:['rack','stop','water','bed','square','charge','board']
};
// These models replace a candidate furnishing, not an additional obstacle.
const streetKits={
 home:['sortedWaste','utility'],old:['marketCrates','utility'],village:['marketCrates','utility'],
 school:['cycleMarker','utility'],business:['cycleMarker','utility'],dense:['cycleMarker','sortedWaste'],
 hospital:['utility','sortedWaste'],industry:['utility','sortedWaste'],works:['utility','sortedWaste'],
 lake:['cycleMarker','sortedWaste'],park:['cycleMarker','sortedWaste'],mixed:['utility','sortedWaste','cycleMarker']
};
export function hefeiProp(zone,base,seed,sample=false){
 if(!['cabinet','bin','bollards'].includes(base)||(!sample&&roll(seed,'hefei-streetscape',100)>=54))return base;
 const options=streetKits[zone]??streetKits.mixed;
 return options[roll(seed,'hefei-prop',options.length)];
}

// Bounded, fictional roadside forecourts on the actual game road network.
// Local +z faces the road. Drives at each end avoid the pump/column island.
export const forecourtSolids=[
 [-4.75,0,.65,2.35],[0,0,.65,2.35],[4.75,0,.65,2.35],
 [-3.7,-4.75,7.3,2.1],[8.55,4.0,.62,.64],
];
export function onForecourt(site,u,v){
 const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
 return [site.x+c*u+s*v,site.z-s*u+c*v];
}
export function fitForecourt(anchors,{layout,plan,city,trees,clear,water,obscures,ground}){
 if(!ground)return null;
 const tried=new Set();
 for(const [X,Z] of anchors){
  const roads=[];
  for(let x=X-96;x<=X+96;x+=48)for(let z=Z-96;z<=Z+96;z+=48)
   for(const s of layout.around(x,z)){
    const r=s.road;
    if(!r||tried.has(s)||s.len<62||!['primary','secondary','tertiary','residential','unclassified','service'].includes(r.type)||
       r.tags.bridge==='yes'||r.tags.tunnel==='yes'||r.tags.access==='private'||r.tags.motor_vehicle==='no'||r.tags.junction==='roundabout')continue;
    tried.add(s);roads.push(s);
   }
  roads.sort((a,b)=>layout.distance(a,X,Z)-layout.distance(b,X,Z));
  for(const s of roads.slice(0,22)){
   const off=s.road.width*.5,base=Math.max(24,Math.min(s.len-24,(X-s.x)*s.dx+(Z-s.z)*s.dz));
   for(const d of [base,base-13,base+13].filter(d=>d>=23&&d<=s.len-23))for(const side of [1,-1]){
    const roadX=s.x+s.dx*d,roadZ=s.z+s.dz*d,offset=off+15.4;
    const site={kind:'forecourt',x:roadX+s.dz*offset*side,z:roadZ-s.dx*offset*side,
      yaw:s.yaw-side*Math.PI/2,seed:seedOf(s.road.id+'/'+d+'/'+side),width:18,length:12,street:s.road.name};
    const baseline=ground(site.x,site.z);
    if(!Number.isFinite(baseline))continue;
    const valid=(u,v,lot)=>{
      const [x,z]=onForecourt(site,u,v);
      return !city.protectedAt(x,z)&&!heldPlot(x-.35,z-.35,x+.35,z+.35)&&!water(x,z)&&
       clear(x,z)&&!trees.nearPlant(x,z,lot?.9:.55)&&!obscures(x,z,.7)&&
       (!lot||layout.free(x,z,.7)&&!plan.reserved(x,z))&&Math.abs(ground(x,z)-baseline)<(lot?.46:.72);
    };
    // A grid rather than only four corners: thin obstructions may cross a lot.
    if(![-9,-6,-3,0,3,6,9].every(u=>[-6,-3,0,3,6].every(v=>valid(u,v,true))))continue;
    if(![-7.15,6.65].every(exit=>[-1.3,0,1.3].every(w=>[6,8,10,12,14].every(v=>valid(exit+w,v,false)))))continue;
    if(layout.around(roadX,roadZ).some(b=>b.road&&b!==s&&Math.abs(b.dx*s.dx+b.dz*s.dz)<.88&&layout.distance(b,roadX,roadZ)<26))continue;
    return site;
   }
  }
 }
 return null;
}
export const sizes={sortedWaste:[1.80,.66],marketCrates:[1.50,.64],utility:[1.16,.57],cycleMarker:[.48,.40],charge:[.86,.57],stop:[2.98,.84],guard:[1.74,1.21],board:[2.15,.36],
 rack:[2.43,.70],bed:[2.14,.82],water:[.68,.77],square:[2.69,.98],locker:[1.92,.54],fitness:[1.66,.88],bench:[2.05,.6],bin:[1.06,.56],
 hydrant:[.46,.42],cabinet:[1.16,.58],site:[2.65,.62],advert:[1.27,.35],kiosk:[2.2,.87],bollards:[2.45,.2]};
const tile=48;
export function detailPlan({layout,plan,city,trees,clear,water,obscures,ground,streetscape="all"}){
 const {distance,free,around}=layout;
 const centered=(x,z)=>Math.hypot(x-570,z+20)<1000;
 const forecourts=[];
 if(streetscape!=='off'){
  const pilots=[[560,75],[1220,266],[340,-520],[-230,-720],[840,410],[326,-1150]];
  const primary=fitForecourt(pilots,{layout,plan,city,trees,clear,water,obscures,ground});
  if(primary)forecourts.push(primary);
  if(streetscape==='all'){
   const areas=[
    [[-2480,320],[-2680,590],[-3200,1190]],
    [[-650,-4030],[-290,-4450],[1250,-3860]],
    [[3150,1620],[3390,2670],[2980,3100]],
    [[6450,-1500],[6900,-2420],[6940,-690]],
    [[7100,-4850],[6450,-4080],[5600,-4260]],
    [[-4850,-3960],[-5570,-4210],[-4700,-5060]],
    [[5000,4550],[5800,3800],[5400,6400]]
   ];
   for(const nodes of areas){
    const site=fitForecourt(nodes,{layout,plan,city,trees,clear,water,obscures,ground});
    if(site&&forecourts.every(p=>Math.hypot(p.x-site.x,p.z-site.z)>600))forecourts.push(site);
   }
  }
 }
 function cell(i,j){
  const X=i*tile+24,Z=j*tile+24,items=forecourts.filter(p=>Math.floor(p.x/tile)===i&&Math.floor(p.z/tile)===j);
  for(const s of around(X,Z)){
   const r=s.road;
   if(!r||s.len<13||r.tags.bridge==='yes'||r.tags.tunnel==='yes'||r.tags.access==='private'||
     r.tags.junction==='roundabout'||/link|motorway|trunk/.test(r.type)||r.width<3.2)continue;
   const n=Math.max(1,Math.floor(s.len/37)),step=s.len/n,at=(X-s.x)*s.dx+(Z-s.z)*s.dz;
   const angle=s.yaw;
   for(let k=Math.max(0,Math.floor((at-36)/step));k<Math.min(n,Math.ceil((at+36)/step));k++){
    const seed=seedOf([r.id,s.x,s.z,k].join('/')),d=step*(k+.39+.22*(seed%73)/72);
    const x=s.x+s.dx*d,z=s.z+s.dz*d;
    if(Math.floor(x/tile)!==i||Math.floor(z/tile)!==j||water(x,z)||city.protectedAt(x,z))continue;
    if(around(x,z).some(b=>b.road&&b!==s&&Math.abs(b.dx*s.dx+b.dz*s.dz)<.90&&distance(b,x,z)<b.road.width*.5+7))continue;
    const districtInfo=city.at(x,z),ctx=districtInfo?.context;
    const zone=districtInfo?.zone??'mixed',type=seed%7,side=seed%2?1:-1;
    const kind=type<3?'cover':type<5?'drain':zone==='old'||zone==='works'||type===6?'repair':'stud';
    const lane=side*(kind==='drain'||kind==='stud'?r.width*.5-.3:Math.min(1.2,r.width*.23));
    if(!city.protectedAt(x+s.dz*lane,z-s.dx*lane))
     items.push({kind,x:x+s.dz*lane,z:z-s.dx*lane,yaw:angle,zone,seed});
    // The registered 200 m surface and land-use class set the eligible
    // density. Sparse crop edges get fewer urban furnishings.
    if(ctx&&seed%100>=Math.round(100*(.74+.28*ctx.built-.29*ctx.field-.18*ctx.rough)))continue;
    if(s.len<16||r.tags.access==='destination'||!plan.eligible(r)&&r.type!=='service')continue;
    const pair=plan.opposite(s,x,z),one=plan.directed(r);
    for(const sign of [side,-side]){
     if(pair?pair.sign===sign:one&&sign===one)continue;
     const off=Math.max(r.width*.5,one?2.12:3.04),cycle=sidewalk[r.type];
     const verge=off+(r.width>=9?1.44:1.12)+.57;
     const shifted=plan.shifted(x+s.dz*sign*(off+1),z-s.dx*sign*(off+1),s,1.44,5.5);
     // Keep furnishings beyond the tactile strip, never on a cycle bypass.
     const delta=sign*((cycle?verge+cycle-.32:off+4.18)+(shifted?2.32:0));
     const X=x+s.dz*delta,Z=z-s.dx*delta;
     const id=(seed^(sign===1?0x47a7b2c1:0))>>>0;
     const district=city.at(X,Z)?.zone??zone,menu=profiles[district]??profiles.mixed;
     const sparse=ctx&&ctx.green>.57&&ctx.built<.44;
     const catalog=sparse&&district==='mixed'?profiles.park:menu;
     const q=quarter(X,Z,district);
     const special=amenities[q.key]??amenities.mixed;
     const upgrade=roll(id,'upgrade',100)<43&&!heldPlot(X-2,Z-2,X+2,Z+2);
     const base=upgrade?special[roll(id,'site',special.length)]:catalog[(id>>>5)%catalog.length];
     const prop=streetscape==='all'||streetscape==='sample'&&centered(X,Z)?hefeiProp(district,base,id,centered(X,Z)):base;
     const [w,b]=sizes[prop];
     // Preserve the pump bays, driveways and roadside price pylon clearance.
     if(forecourts.some(p=>{
      const dx=X-p.x,dz=Z-p.z;return Math.abs(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))<10.3&&
       dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)>-7.4&&dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)<15.8;
     }))continue;
     if(plan.shifted(X,Z,s,b+.8,w+.7)||obscures(X,Z,1.1))continue;
     const ok=(a,c,m)=>!city.protectedAt(a,c)&&free(a,c,m)&&!water(a,c)&&!plan.reserved(a,c)&&!trees.nearPlant(a,c,m)&&clear(a,c);
     if(![-.5,0,.5].every(t=>ok(X+s.dx*w*t,Z+s.dz*w*t,b*.5+.3)))continue;
     const yaw=angle-sign*Math.PI/2;
     const item={x:X,z:Z,yaw,seed:id,zone:district,kind:prop,width:w,length:b};
     const script=routine(prop);
     if(prop==='square'){
      const A=X-Math.sin(yaw)*.911,B=Z-Math.cos(yaw)*.911;
      if(ok(A,B,.45)&&!plan.shifted(A,B,s,.96,.96))item.host={x:A,z:B,seed:(id^0xa830)>>>0};
     }
     if(prop==='kiosk'){
      const A=X-Math.sin(yaw)*.59,B=Z-Math.cos(yaw)*.59;
      if(!ok(A,B,.42)||plan.shifted(A,B,s,.85,.85))continue;
      item.seller={x:A,z:B,seed:id^0xe73a};
     }
     if(script&&id%4!==0){
      const axis=sign>0?1:-1,dx=s.dx*axis,dz=s.dz*axis;
      const u=X-sign*s.dz*1.17,v=Z+sign*s.dx*1.17;
      if(!plan.shifted(u-1.9*dx,v-1.9*dz,s,.86,4.5)&&[0,.76,1.52,2.28,3.04,3.8].every(t=>ok(u-t*dx,v-t*dz,.5)))
       item.behavior={script,u,v,dx,dz};
     }
     items.push(item);break;
    }
   }
  }
  return items;
 }
 function* district(){
  const tiles=new Set(forecourts.map(p=>Math.floor(p.x/tile)*10000+Math.floor(p.z/tile)));
  for(const r of layout.ways)for(const s of r.segments){
   const n=Math.max(1,Math.floor(s.len/37));
   for(let k=0;k<n;k++){
    const d=s.len/n*(k+.39+.22*(seedOf([r.id,s.x,s.z,k].join('/'))%73)/72);
    tiles.add(Math.floor((s.x+s.dx*d)/tile)*10000+Math.floor((s.z+s.dz*d)/tile));
   }
  }
  for(const k of tiles){const i=Math.round(k/10000);yield* cell(i,k-i*10000);}
 }
 return {cell,district,forecourts};
}
