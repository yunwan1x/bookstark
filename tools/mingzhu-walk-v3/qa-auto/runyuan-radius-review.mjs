import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf-8'));
const data=read('../base/assets/site-map.json');
const center=data.find(r=>r.source==='way/846186629').wgs84;
const anchors=read('../../../docs/mingzhu-runyuan-radius-round2.json');
const toRad=x=>x*Math.PI/180;
function position([lon,lat]){
 const a=toRad(center[1]),b=toRad(lat),dl=toRad(lon-center[0]);
 const v=Math.sin((b-a)/2)**2+Math.cos(a)*Math.cos(b)*Math.sin(dl/2)**2;
 const distance=12742017.6*Math.asin(Math.sqrt(Math.min(1,v)));
 const angle=(Math.atan2(Math.sin(dl)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(dl))/Math.PI*180+360)%360;
 return [distance,distance<1?'中心':['北','东北','东','东南','南','西南','西','西北'][Math.floor((angle+22.5)/45)%8]];
}
const inside=data.flatMap((r,i)=>{
 if(!r.wgs84?.every(Number.isFinite)||r.wgs84.length!==2)return [];
 const [distance,sector]=position(r.wgs84);
 return distance<=3000?[{...r,i,distance,sector,ring:Math.min(2,Math.floor(distance/1000))}]:[];
}).sort((a,b)=>a.distance-b.distance);
assert.deepEqual([0,1,2].map(n=>inside.filter(r=>r.ring===n).length),[134,106,205]);
const reviewed=new Map();
for(const row of anchors){
 const matches=inside.filter(r=>(r.key??r.source)===row.id);
 assert.equal(matches.length,1,row.id);
 assert(!reviewed.has(matches[0].i),row.id);
 assert(/^(强|限|待)$/.test(row.level)&&row.known&&row.unknown&&row.url.startsWith('https://'),row.id);
 reviewed.set(matches[0].i,row);
}
const cell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
const header=['原表记录号','名称','类别','索引键','地图来源','直线距离（米）','距离圈（公里）','方位','第二轮状态','本次能核到','还不能核到','证据链接'];
if(process.argv[2]){
 const rows=inside.map(r=>{
  const a=reviewed.get(r.i);
  return [r.i+1,r.name,r.kind,r.key,r.source,Math.round(r.distance),['0–1','1–2','2–3'][r.ring],r.sector,
   a?({强:'权威材料可证部分事实',限:'仅核到历史或间接资料',待:'没有足够外部证据'})[a.level]:'已入范围，待逐项复核',
   a?.known,a?.unknown,a?.url].map(cell).join(',');
 });
 writeFileSync(process.argv[2],'\ufeff'+[header.map(cell).join(','),...rows].join('\r\n')+'\r\n');
}
console.log(JSON.stringify({total:data.length,inside:inside.length,byKilometre:[134,106,205],evidenceReviewed:reviewed.size,
 levels:Object.fromEntries(['强','限','待'].map(level=>[level,anchors.filter(a=>a.level===level).length])),
 anchors:inside.filter(r=>reviewed.has(r.i)).map(r=>[r.key??r.source,Math.round(r.distance),r.sector])},null,2));
