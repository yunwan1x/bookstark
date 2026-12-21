import {pointRailDistanceSq,railSegmentsDistanceSq,straightRailOutside,prepareSurveyedFreightStock} from './hefei-feidong-yunhewan-freight.js';

// An extra game freight consist on the separate ground-level Hewu bypass
// track. Keep the station's own ride and all its 14 source ways separate.
const railWay='1254891803',stationKey='railHub9922691109',line='合武绕行线';
const chord=[[3384.8,-13254.5,0],[3190.7,-12982,0]];
const guardStart=20,guardEnd=320,centerStart=83,centerEnd=257,headOffset=8+1.5*19.78;
const dwell=4,travel=39,period=2*(dwell+travel);
const quintic=f=>f*f*f*(10+f*(-15+6*f));
const ease=f=>f<=.5?quintic(f):1-quintic(1-f);
const title='合武绕行线 · 桃花店罐车货列';
const matches=(values,expected)=>values?.length===expected.length&&values.every((v,i)=>v===expected[i]);

export function taohuadianFreight(data,regional,linePose,ground){
 const {rail,train,decks,piers}=data,types=regional?.trackTypes,stations=regional?.stations;
 if(!types||!Array.isArray(stations))return null;
 const at=rail.findIndex(r=>r[0]===railWay),row=rail[at],first=row?.[3]?.slice(0,2);
 const site=stations.find(s=>s.key===stationKey);
 if(row?.[1]!==line||row[2]!==0||types[at]!=='f'||site?.kind!=='freight'||site.line!==line||!site.path?.length||
    first?.length!==2||!first.every((p,i)=>matches(p,chord[i])))return null;
 // The verified fixed station mullion nearest the chord has only about
 // half a metre to spare. A different surveyed station layout needs review.
 if(site.major||!matches(site.center,[3218.4,-13046.5,2.52444])||!matches(site.door,[-41,0])||
    !matches(site.edges,[-17,17])||site.platforms?.length!==1||!matches(site.platforms[0],[6,0,7,139]))return null;
 const groundLine=first.map(([x,z,y])=>[x,z,y+ground(x,z)]);
 if(groundLine.some(p=>!Number.isFinite(p[2]))||Math.abs(groundLine[0][2]-groundLine[1][2])>.009)return null;
 const path=linePose(groundLine);
 if(path.length<=guardEnd)return null;
 const a=path.point(guardStart),b=path.point(guardEnd),x0=Math.min(a[0],b[0]),z0=Math.min(a[1],b[1]),
  x1=Math.max(a[0],b[0]),z1=Math.max(a[1],b[1]);
 function conflicts(points,r){
  for(let i=1;i<points.length;i++){
   const u=points[i-1],v=points[i];
   if(Math.max(u[0],v[0])<x0-r||Math.min(u[0],v[0])>x1+r||Math.max(u[1],v[1])<z0-r||Math.min(u[1],v[1])>z1+r)continue;
   if(railSegmentsDistanceSq(a,b,u,v)<r*r)return true;
  }
  return false;
 }
 // Includes the adjacent mast width as well as the locomotive half width;
 // also reserve the swept bodies of other actual services, not just rails.
 if(rail.some(([id,,,p])=>id!==railWay&&conflicts(p,4.6))||train.some(([,p])=>conflicts(p,7))||
    decks.some(([,,,w,,p])=>conflicts(p,w/2+3.2))||piers.some(p=>pointRailDistanceSq(p,a,b)<3.4**2))return null;
 for(const s of stations)for(const signed of s.path??[]){
  const p=rail[Math.abs(signed)-1]?.[3];if(!p||conflicts(p,7))return null;
 }
 // Match the original rail mesh's height interpolation on this chord. The
 // wheel starts at -.02 and the rail head is +.21 in the ground frame.
 path.carAt=d=>{const pose=path.at(d,8);pose.y+=.23;return pose;};
 const [p,q]=groundLine;
 return {path,railWay,cars:4,period,stockId:'桃花店站 · 罐车场外',
  railTile:[(p[0]+q[0])/2,(p[1]+q[1])/2],outside:straightRailOutside(path,guardStart,guardEnd),
  nearby(x,z,r){return x>=x0-r&&x<=x1+r&&z>=z0-r&&z<=z1+r&&pointRailDistanceSq([x,z],a,b)<=r*r;},
  stateAt(time){
   const t=((time%period)+period)%period;
   const f=t<dwell?0:t<dwell+travel?ease((t-dwell)/travel):t<period-travel?1:1-ease((t-period+travel)/travel);
   return {d:centerStart+(centerEnd-centerStart)*f+headOffset,reverse:t<dwell/2||t>=travel+1.5*dwell};
  }
 };
}
export function prepareTaohuadianStock(ctx,stock){
 return prepareSurveyedFreightStock(ctx,stock,{variant:'HX 1 罐车',title,railWay,tailName:'桃花店货列 · 端部标灯'});
}
