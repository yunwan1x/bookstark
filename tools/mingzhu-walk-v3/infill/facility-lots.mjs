// Offline join. Use the same metre projection and survey IDs as the street
// doors and the flight tiles. Geometry and private game state stay out of the table.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {outerDoor} from '../src/world/outer-city.js';
import {installDistricts,heldPlot} from '../src/world/district-mods.js';

const asset=name=>read('release/assets/'+name),packed=JSON.parse(asset('district.json'));
const {districts,outer}=expandMap(packed,asset(packed.pathFile)).infill;
installDistricts(districts);
globalThis.fetch=async()=>new Response(asset('hefei-air.bin'));
const core=JSON.parse(asset('blocks.json')),source=JSON.parse(read('qa-auto/building-survey.json')).result;
const air=await outerFootprints(),grid=new Map();
const key=(x,z)=>Math.floor(x/150)*10000+Math.floor(z/150);
const lots=JSON.parse(read(process.env.GIS_DIR+'/zones.json')).lots;
const out=[],summary={};
for(const [id,tag,name,ring] of lots){
 const type=['university','school','college'].includes(tag)?'school':tag==='industrial'?'industry':
  tag==='hospital'?'hospital':!['retail','commercial'].includes(tag)?null:
  /大酒店|宾馆|酒店/.test(name)?'hotel':/万象城|万达广场|购物中心|商城|商业广场|百货|商场|银泰城|大悦城|购物广场|五彩城/.test(name)?'mall':
  /办公楼|写字楼|金融中心|商务中心|办公区/.test(name)?'office':null;
 if(!type)continue;
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,area=0;
 for(let i=0;i<ring.length;i++){
  const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length];
  left=Math.min(x,left);top=Math.min(z,top);right=Math.max(x,right);bottom=Math.max(z,bottom);area+=x*v-z*u;
 }
 area=Math.round(Math.abs(area)/2);
 const lot={id,type,name,tag,area,ring,rows:[]};
 for(let i=Math.floor(left/150);i<=Math.floor(right/150);i++)for(let j=Math.floor(top/150);j<=Math.floor(bottom/150);j++){
  const k=i*10000+j;
  if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push(lot);
 }
 out.push(lot);
}
function inside(x,z,ring){
 let hit=false;
 for(let j=ring.length-1,i=0;i<ring.length;j=i++){
  const [a,b]=ring[j],[c,d]=ring[i];
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
function assign(row,survey){
 const [seed,x,z,yaw,kind,levels,size,w,,,spec,,,zone,shops]=row;
 if(!zone||zone<0||!w||shops||!kind)return;
 const rad=Math.max(2,w/2);
 if(heldPlot(x-rad,z-rad,x+rad,z+rad))return;
 const u=x-1.85*Math.sin(yaw),v=z-1.85*Math.cos(yaw);
 const lot=grid.get(key(u,v))?.filter(l=>inside(u,v,l.ring)).sort((a,b)=>a.area-b.area||a.id-b.id)[0];
 if(!lot||spec&&spec!==lot.type)return;
 const name=survey?.[1]??'',use=survey?.[2]??'';
 // Do not rezone named housing, street shops or a known non-matching use.
 if(!spec){
  if(/住宅|社区服务|公寓|宿舍|停车|车库|门卫|食杂|超市|幼儿园附属|厕所|配电|物业|银行|公厕|加油|派出所/.test(name))return;
  if(!({school:[3],hospital:[3,6],mall:[1],hotel:[5],industry:[4],office:[2]})[lot.type].includes(kind))return;
  if(lot.type==='hospital'&&/学校|学院|教学|实验|school|university/.test(name+use))return;
  if(lot.type==='mall'&&(levels<2||size===0||name&&!/商城|商场|购物|百货/.test(name)))return;
 }
 lot.rows.push({seed,score:size*1000+Math.min(12,levels)*10+w,kind,levels,spec});
}
core.forEach((row,i)=>assign(row,source[i]));
air.forEach((house,i)=>{const row=outerDoor(i,house,outer,districts.palette);if(row)assign(row);});
const table=[];
for(const l of out.sort((a,b)=>a.id-b.id)){
 if(!l.rows.length)continue;
 const members=l.rows.sort((a,b)=>Number(!!b.spec)-Number(!!a.spec)||b.score-a.score||a.seed-b.seed);
 const {type,name,tag,id,area}=l;
 (summary[type]??={lots:0,doors:0,outer:0,multi:0}).lots++;
 const s=summary[type];
 s.doors+=members.length;s.outer+=members.filter(r=>r.seed>=2**41).length;s.multi+=+(members.length>1);
 table.push([id,type,name,tag,area,members.map(r=>r.seed)]);
}
console.log(summary);
write('infill/facility-lots.json',JSON.stringify(table));
