// Run against the same two map layers used for baking shop codes.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {expandMap} from '../src/world/map-paths.js';
import {outerFootprints} from '../src/world/flight-city.js';
import {outerDoor} from '../src/world/outer-city.js';
import {heldPlot,installDistricts,precinct,streetStyles,parkingRow} from '../src/world/district-mods.js';
import {assignFronts} from '../src/buildings/frontage-plan.js';
import {prepareFacilities} from '../src/buildings/building-plan.js';
import {gardenMix} from '../src/world/regional-park.js';
import {canopy,fixture} from '../src/roads/street-detail-art.js';
import {frontage} from '../src/buildings/estate-kit.js';
import {sizes} from '../src/roads/street-detail-plan.js';
const asset=n=>readFileSync('release/assets/'+n);
const source=JSON.parse(asset('district.json'));
const {districts,outer,regional}=expandMap(source,asset(source.pathFile)).infill;
installDistricts(districts);
globalThis.fetch=async()=>new Response(asset('hefei-air.bin'));
const air=await outerFootprints();
const {palette,arcades}=districts;
const core=JSON.parse(asset('blocks.json'));
const rows=core.concat(air.map((b,i)=>outerDoor(i,b,outer,palette)).filter(Boolean));
const models=prepareFacilities(rows,districts.facilities);
const groups=streetStyles.map(d=>({name:d.name,form:d.form,core:0,outer:0,shops:0,parks:0,equipment:0}));
const footprints=new Map(),views={},examples={};
const anchors=[[6114,-9374,0],[0,-3650,1],[-2761,248,2],[-36,-51,3],[7744,5537,4],[7010,-113,5],[8487,-11878,6],[567,-10333,6],[-6301,-9000,7],[15195,-2531,11]];
for(const [x,z,n] of anchors)assert.equal(precinct(x,z).id,n);
for(const [i,row] of rows.entries()){
 const [seed,x,z,,kind,levels,,width,,,spec,,,area]=row;
 const radius=Math.max(2,width/2),protectedSite=heldPlot(x-radius,z-radius,x+radius,z+radius);
 const group=frontage({spec,width,x,z,zone:palette[Math.abs(area)-1]});
 if(spec||protectedSite)assert.equal(group,undefined);
 const {id}=precinct(x,z);
 if(models.has(seed)){assert.ok(!protectedSite);groups[id].equipment++;}
 if(!group)continue;
 groups[id][i<core.length?'core':'outer']++;
 if(!kind&&width>=5&&levels>3)(views['home-'+id]??=[]).push([x,z,row[3],width]);
}
let held=0,stylesInRow=0,near=0,same=0;
const byRow=new Map();
for(const {row,pos,anchor} of assignFronts(rows,arcades,palette)){
 const [x,z,yaw,w]=pos,r=w/2;
 if(row[10]||heldPlot(x-r,z-r,x+r,z+r)||(!row.arcade&&heldPlot(row[1],row[2]))){held++;continue;}
 const d=precinct(anchor[0],anchor[1]);
 const old=byRow.get(row);
 if(old){near++;if(old===d)same++;else stylesInRow++;}
 byRow.set(row,d);groups[d.id].shops++;
 if(!examples[d.id])examples[d.id]=anchor.slice(0,2);
 if(w>=3.5){
  const k=(row.arcade?'arcade-':'shop-')+d.id;
  (views[k]??=[]).push([x,z,yaw,w]);
 }
}
assert.equal(held,523);assert.equal(same,near);
const lots=[];
for(const lot of districts.bays.concat(outer.bays)){
 const p=parkingRow(...lot);
 if(p.fixed)assert.ok(!p.use&&!p.band);
 else {assert.equal(p.band,precinct(...lot).trim);lots.push(lot);}
}
const parks={};
for(const site of regional.parks){
 const [x,z]=site.center,r=site.r;
 const mix=gardenMix({...site,x,z});
 if(!mix)continue;
 assert.ok(!heldPlot(x-r,z-r,x+r,z+r));
 groups[precinct(x,z).id].parks++;
 parks[mix.name]=(parks[mix.name]||0)+1;
 (views[mix.name]??=[]).push([x-r*.31,z+r*.31,0,r]);
}
assert.equal(Object.keys(parks).length,18);
assert.equal(new Set(streetStyles.map(d=>d.form)).size,14);
assert.equal(streetStyles.length,24);
assert.ok(groups.every(g=>g.shops>0));
for(const [x,z,n] of [[2550,-3443,2],[3896,-7913,4],[3648,-2385,7],[5651,2858,8],[5926,-5176,9]])
 assert.notEqual(precinct(x,z).id,n,'named precinct outside its catchment');
assert.equal(new Set(streetStyles.flatMap(d=>d.posters)).size,48);
const shapes=new Set();
let trials=0;
for(const d of streetStyles){
 const xy=examples[d.id]??views['home-'+d.id];
 assert.ok(xy,d.name);
 const [x,z]=Array.isArray(xy[0])?xy[0]:xy;
 footprints.set(d.id,[x,z]);
 const out=[];
 const draw=(...args)=>{assert.ok(args.every(v=>typeof v==='string'||Number.isFinite(v)));out.push(args.slice(0,6));};
 const k={box:draw,finishBox:draw,ball:draw,cyl:draw,rod:draw,leaves:draw,bench:draw};
 canopy(k,(...v)=>v,0,4,3,.81,d,19);
 shapes.add(JSON.stringify(out));
 for(const [kind,[width,length]] of Object.entries(sizes))for(let seed=0;seed<11;seed++){
  fixture(k,{x,z,kind,yaw:1.53,width,length,seed},()=>3.44,1,true,()=>{});
  trials++;
 }
}
assert.ok(shapes.size>=14);
installDistricts(districts);
for(const [n,[x,z]] of [...footprints].reverse())assert.equal(precinct(x,z).id,n);
console.table(groups);
const report={groups,parks,held,lots:lots.length,near,same,stylesInRow,trials};
console.log('STYLES OK',JSON.stringify(report));
if(process.env.MZ_REPORT){
 for(const list of Object.values(views)){
  list.sort((a,b)=>b[3]-a[3]);list.length=Math.min(list.length,28);
 }
 writeFileSync(process.env.MZ_REPORT+'/districts.json',JSON.stringify({...report,views,lots},null,1));
}
