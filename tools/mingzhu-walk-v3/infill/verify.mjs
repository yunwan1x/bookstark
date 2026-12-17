// Run in the game directory. Check decoded, packed release assets rather than build inputs alone.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {expandMap} from '../src/world/map-paths.js';
import {installDistricts,heldPlot} from '../src/world/district-mods.js';
import assert from 'node:assert/strict';
const dir=process.env.GIS_DIR??'/tmp/mz3103';
// The offline lane pass may fill these attributes only. Keep all geometry,
// road permissions, explicit counts and deck measurements byte-for-byte.
function checkLaneTags(packed,raw,deck=false){
 const keys=new Set(['lanes','width','frontage','divided','priority','tidal','lanes:forward','lanes:backward','turn:lanes','turn:lanes:forward','turn:lanes:backward','bus:lanes']);
 assert.deepEqual(Object.keys(packed).sort(),Object.keys(raw).sort());
 for(const [id,before] of Object.entries(raw)){
  const after=packed[id];
  for(const [k,v] of Object.entries(before)){
   if(k==='width'&&!deck&&id.startsWith('rim-')&&after.width!==v){
    assert.ok(+after.width>=+v&&after.width<=40&&!before.lanes,id);continue;
   }
   if(k==='lanes'&&+v===+after.lanes)continue;
   assert.deepEqual(after[k],v,id+' '+k);
  }
  for(const k of Object.keys(after))if(!(k in before))assert.ok(keys.has(k),id+' '+k);
  if(after.lanes)assert.ok(Number.isInteger(+after.lanes)&&+after.lanes>0,id);
  if(after.priority)assert.ok(+after.lanes>=3&&after.oneway);
  if(after.tidal)assert.ok(+after.lanes===5&&after.width>=16.25);
 }
}
function extract(version,file){
 return execFileSync('unzip',['-p','bookstark-mingzhu-walk-'+version+'.zip','assets/'+file],{maxBuffer:20000000});
}
function map(version,key){
 const raw=JSON.parse(extract(version,key+'.json'));
 return expandMap(raw,extract(version,raw.pathFile));
}
const old=map('3.102.0','district'),oldFootprints=map('3.102.0','footprints');
if(process.argv.includes('--baseline')){
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/district.json',JSON.stringify(old));writeFileSync(dir+'/footprints.json',JSON.stringify(oldFootprints));
}else{
 const ver=process.env.TARGET_VERSION??JSON.parse(readFileSync('release/tool.json')).version,now=map(ver,'district');
 const input=JSON.parse(readFileSync('infill/ground.json'));
 assert.deepEqual(now.features.slice(0,old.features.length),old.features);
 assert.deepEqual(now.features.slice(old.features.length),input.roads);
 assert.deepEqual(now.infill.houses,input.houses);
 assert.deepEqual(now.infill.regional,JSON.parse(readFileSync('infill/regional.json')));
 const transit=JSON.parse(readFileSync('infill/transport.json'));
 if(now.infill.outer){
  const {profiles,extra,access,...region}=JSON.parse(readFileSync('infill/outer.json'));
  checkLaneTags(now.infill.outer.tags,region.tags);
  assert.deepEqual({...now.infill.outer,tags:region.tags},region);
  for(const deck of transit.decks)if(profiles[deck[0]]){
   assert.ok(!transit.access[deck[0]]);
   deck[5]=profiles[deck[0]];
  }
  for(const id of Object.keys(access))assert.ok(!(id in transit.access));
  transit.decks.push(...extra);Object.assign(transit.access,access);
  const air=extract(ver,'hefei-air.bin');
  assert.equal(air.readUInt32LE(8),region.entrance.length);
  assert.ok(region.entrance.every(e=>!e.length||region.roads[e[1]]&&e[2]>=0&&e[2]<=3));
 }
 checkLaneTags(now.infill.transport.access,transit.access,true);
 assert.deepEqual({...now.infill.transport,access:transit.access},transit);
 assert.deepEqual(now.infill.guidance,JSON.parse(readFileSync('infill/guide-data.json')));
 assert.deepEqual(map(ver,'footprints'),oldFootprints);
 assert.ok(extract(ver,'hefei-cover.bin').equals(readFileSync('infill/cover.bin')));
 assert.ok(extract(ver,'hefei-air.bin').equals(readFileSync('infill/flight.bin')));
 const prev='3.114.1',asset=(v,key)=>JSON.parse(extract(v,key+'.json'));
 const sites=map(ver,'site-map');
 assert.deepEqual(sites,map(prev,'site-map'));
 const {doors,...districts}=JSON.parse(readFileSync('infill/blocks.json'));
 const frame=JSON.parse(readFileSync('infill/street-context.json'));
 assert.equal(frame.bands**2,frame.profile.length);
 assert.ok(frame.profile.every(x=>Number.isInteger(x)&&x>=0&&x<=4095));
 assert.ok(Object.values(frame.holds).length>0);
 for(const bounds of Object.values(frame.holds)){
  assert.equal(bounds.length%2,0);
  assert.ok(bounds.every((v,i)=>v>=0&&v<=frame.n&&(!i||v>bounds[i-1])));
 }
 const {walks,shops,arcades,refit}=JSON.parse(readFileSync('infill/streetscape.json'));
 const report=JSON.parse(readFileSync('infill/streetscape-audit.json'));
 const facilities=JSON.parse(readFileSync('infill/facility-lots.json'));
 const {facilities:packedFacilities,...rest}=now.infill.districts;
 assert.deepEqual(packedFacilities,facilities);
 const expectedDistricts={...districts,context:frame,walks,arcades,refit};
 assert.deepEqual(Object.keys(rest).sort(),Object.keys(expectedDistricts).sort());
 for(const [k,data] of Object.entries(expectedDistricts))assert.deepEqual(rest[k],data,'district '+k);
 assert.equal(walks.length,report.crossings);
 assert.ok(walks.every(w=>w.length===4&&w.every(Number.isFinite)&&w[3]>=4.5&&w[3]<=16.4));
 const previous=asset(prev,'blocks'),blocks=asset(ver,'blocks');
 assert.equal(blocks.length,previous.length);
 const before=asset('3.121.1','blocks'),stock=asset('3.122.0','blocks');
 assert.equal(stock.length,blocks.length);
 assert.equal(new Set(refit.map(r=>r.join(','))).size,report.refit);
 assert.deepEqual(walks,map('3.122.0','district').infill.districts.walks);
 assert.equal(blocks.length,before.length);
 // 3.134 resolves explicit names on ordinary blocks only. Derive the
 // permitted kind and floor count from the survey, never from the output.
 installDistricts(now.infill.districts);
 const survey=JSON.parse(readFileSync('qa-auto/building-survey.json')).result;
 const reclassified=new Map();
 if(+ver.split('.')[1]>=134)for(const [i,base] of before.entries()){
  const [id,x,z,,,,,width,name,,spec,,,zone]=base;
  if(!width||!(zone>0)||spec||shops[id]||doors[id]?.[1])continue;
  const kind=/实验楼|实验室|理化楼|实训楼|科研楼|教学馆|工程训练中心/.test(name)?3
    :/行政楼|办公楼/.test(name)?2:/住宅楼|居民楼|(?:苑|花园|小区|公馆)(?:[东西南北]区)?[- ]?[0-9]+号楼$/.test(name)?0:null;
  if(kind===null||kind===base[4])continue;
  const pad=Math.max(2,width/2);
  assert.ok(!heldPlot(x-pad,z-pad,x+pad,z+pad)&&!survey[i][7],name);
  assert.equal(survey[i][1],name);
  const levels=Math.max(1,Math.min(100,Math.floor(survey[i][4]/[3,4,3.65,3.6][kind]+.45)));
  reclassified.set(i,[kind,levels]);
 }
 if(ver==='3.134.0')assert.equal(reclassified.size,27);
 function classified(row,i){
  if(!reclassified.has(i))return row;
  const copy=row.slice();[copy[4],copy[5]]=reclassified.get(i);return copy;
 }
 let units=0,homes=0,fronts=0;
 const ids=new Set();
 for(const [i,row] of blocks.entries()){
  const list=shops[row[0]],base=classified(before[i],i);
  assert.deepEqual(row,list?[...base,list]:base);
  if(stock[i][14])assert.deepEqual(list.slice(0,stock[i][14].length),stock[i][14]);
  if(!list)continue;
  assert.ok(row[13]>0&&list.length>=1&&list.length<65536);
  fronts++;
  for(const [index,q] of list.entries()){
   const id=index<8?2**32+row[0]*8+index:2**36+row[0]*65536+index;
   assert.ok(!ids.has(id)&&Number.isSafeInteger(id)&&q.length===4&&q.every(Number.isFinite)&&q[3]>3);
   ids.add(id);units++;if(!row[4])homes++;
  }
 }
 assert.deepEqual([fronts,units,homes],[report.blocks,report.bays,report.zones.homeUnits]);
 assert.equal(Object.values(shops).filter(d=>d.length>6).length,report.longWalls);
 let bodies=0;
 for(const [seed,name,land,depth,slots] of arcades){
  assert.ok(slots.length&&slots.length<65536&&name&&[0,1,2].includes(land)&&depth>=6);
  for(const [i,q] of slots.entries()){
   const id=2**49+seed*65536+i;
   assert.ok(!ids.has(id)&&Number.isSafeInteger(id)&&q.length===4&&q.every(Number.isFinite)&&q[3]>3);
   if(!i||Math.hypot(q[0]-slots[i-1][0],q[1]-slots[i-1][1])>=q[3]+.14)bodies++;
   ids.add(id);
  }
 }
 assert.deepEqual([ids.size,ids.size-units,bodies,arcades.length],[report.total,report.arcades,report.bodies,report.rows]);
 console.log({fronts,units,homes,bodies,shops:ids.size,refitted:refit.length,crossings:walks.length});
 let kept=0,retail=0;
 for(const [i,row] of blocks.entries()){
  const prior=classified(previous[i],i);
  assert.deepEqual(row.slice(0,prior.length),prior);
  if(!doors[row[0]]){assert.deepEqual(row,prior);kept++;continue;}
  assert.equal(Math.abs(row[13]),doors[row[0]][0]+1);
  if(row[13]<0){assert.equal(row[4],1);assert.equal(doors[row[0]][1],1);retail++;}
 }
 const estate=v=>asset(v,'campus').graph.filter(r=>r[0]==='runyuan');
 assert.deepEqual(estate(ver),estate(prev));
 assert.ok(estate(ver).length>0);
 if(ver==='3.134.0'){
  const prior=asset('3.133.0','campus'),current=asset(ver,'campus');
  const oldRoads=prior.graph,newRoads=current.graph;
  assert.equal(oldRoads.length,newRoads.length);
  assert.deepEqual({...current,graph:oldRoads},prior);
  const edits=[];
  for(let j=0;j<oldRoads.length;j++){
   const a=oldRoads[j],b=newRoads[j];
   if(JSON.stringify(a)===JSON.stringify(b))continue;
   assert.deepEqual([...a.slice(0,2),...a.slice(3)],[...b.slice(0,2),...b.slice(3)]);
   assert.ok(['public','home'].includes(a[0]));
   for(const path of [a[2],b[2]])for(let n=1;n<path.length;n++){
    const [x,z]=path[n-1],[X,Z]=path[n];
    assert.ok(!heldPlot(Math.min(x,X)-3,Math.min(z,Z)-3,Math.max(x,X)+3,Math.max(z,Z)+3));
   }
   edits.push(j);
  }
  assert.deepEqual(edits,[579,710,712,783,844,933,1112,1143,1159,1882,3128,3209,3564,3619,4008,5423,5735,6930]);
 }
 const bySeed=new Map(blocks.map(row=>[row[0],row])),dropoffs=new Set();
 let furthestDoor=0;
 for(const [kind,seed,path] of asset(ver,'campus').graph){
  if(kind==='runyuan'||kind==='loop')continue;
  assert.ok(bySeed.has(seed)&&!dropoffs.has(seed),'missing or ambiguous drop-off for '+seed);
  const [,x,z]=bySeed.get(seed);
  dropoffs.add(seed);
  furthestDoor=Math.max(furthestDoor,Math.hypot(x-path[0][0],z-path[0][1]));
 }
 console.log({dropoffs:dropoffs.size,furthestDoor});
 const communities=v=>execFileSync('unzip',['-p','bookstark-mingzhu-walk-'+v+'.zip','community-sites.js']);
 assert.ok(communities(ver).equals(communities(prev)));
 console.log({ver,sites:sites.length,entries:blocks.length,kept,retail,estate:estate(ver).length});
 console.log('Verified original features',old.features.length,'footprints',oldFootprints.length,'new roads',input.roads.length,'flight and transit layers');
}
