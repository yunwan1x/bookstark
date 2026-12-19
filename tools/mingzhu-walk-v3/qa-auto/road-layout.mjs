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
 assert.equal(layout.onPavement(30,0,.28),false,'clear median');
 assert.ok(layout.onPavement(30,z),'traffic lane');
 assert.ok(layout.onPavement(30,z+4.2,.28),'trunk overlaps curb');
 assert.equal(layout.onPavement(30,z+4.4,.28),false,'roadside tree');
 assert.ok(layout.onPavement(0,0)&&layout.onPavement(66,0),'cross streets through median');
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

const diagonal=roadLayout([row('bend','residential',[40,40],[52,52])],{bend:{width:4}});
assert.ok(diagonal.onPavement(48,49));
assert.ok(diagonal.onPavement(53,53));
assert.equal(diagonal.onPavement(54,54),false);
for(const [level,tags] of [[1,{}],[-1,{}],[0,{bridge:'yes'}],[0,{tunnel:'yes'}]]){
 const way=row('bypass','primary',[-50,0],[50,0]);
 way[4]=level;
 assert.equal(roadLayout([way],{bypass:tags}).onPavement(0,0,.28),false);
}
