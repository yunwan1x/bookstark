import assert from 'node:assert/strict';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {roadsidePlan} from '../src/roads/road-gardens.js';

const row=(id,t,a,b,name='示例大道')=>['road',id,name,t,0,[a,b]];
for(const gap of [.8,3.4,6]){
 const z=4+gap/2;
 const rows=[row('a','primary',[-150,-z],[150,-z]),row('b','primary',[150,z],[-150,z]),
  row('c','secondary',[0,-60],[0,60],'交叉路'),row('d','service',[66,-45],[66,45],'小区路'),
  row('e','footway',[-62,-16],[-62,16],'过街通道')];
 const tags={oneway:'yes',width:8},layout=roadLayout(rows,{a:tags,b:tags});
 const plan=roadsidePlan(layout,rows,[[108,0]],(x,y)=>x< -115);
 const items=[];
 for(let i=-4;i<4;i++)for(let j=-1;j<1;j++)items.push(...plan.cell(i,j));
 const middle=items.filter(p=>p.median);
 assert.ok(middle.length>10&&items.some(p=>!p.median));
 assert.ok(middle.every(p=>p.kind===(gap<1?'rail':'median')&&Math.abs(p.z)<.01));
 for(const p of middle){
   assert.ok(Math.abs(p.x)>8&&Math.abs(p.x-66)>7&&Math.abs(p.x+62)>2&&Math.abs(p.x-108)>5.6);
   assert.ok(p.x>-115);
   assert.ok(layout.free(p.x,p.z,p.kind==='rail'?.15:p.width/2));
 }
 console.log('Gap',gap,'metres',items.length,'sections',middle.length,middle[0].kind);
}
