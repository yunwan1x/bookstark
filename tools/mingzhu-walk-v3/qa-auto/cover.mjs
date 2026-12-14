assert.ok(await page.evaluate(()=>coverProbe.ready()));
const safety=await page.evaluate(()=>coverProbe.check());
console.log('protected',safety);
const tests=[['grove',-3303,-7537,1,[[39,49,61,3],[2.0,-17,24,4.8]]],
  ['farm',5897,-2737,2,[[9,-40,38,0],[2.35,12,-20,.25]]],
  ['park',1097,-2937,3,[[4,-12,-25,1]]],
  ['west',-4503,2063,1,[[19,-36,-39,0]]],
  ['north',-5303,-11137,2,[[9,42,12,0]]],
  ['lake',-4518,-10732,1,[[26,53,61,2]]],
  ['hill',-1103,-10337,1,[[27,-38,34,3]]],
  ['urban',-2303,-2937,1,[[26,42,-36,2]]],
  ['return',-3303,-7537,1,[]]];

const records=[];
for(const [name,x,z,kind,shots] of tests){
 const report=await page.evaluate(([x,z])=>coverProbe.move(x,z),[x,z]);
 records.push(report);console.log(name,JSON.stringify(report));
 if(!touch&&name!=='return'){
   for(const [i,args] of shots.entries()){
    const jpg=await page.evaluate(v=>coverProbe.view(...v),[x,z,...args]);
    writeFileSync('qa-cover/'+name+'-'+i+'.jpg',Buffer.from(jpg.split(',')[1],'base64'));
    if(i===0&&['grove','farm'].includes(name)){
     const old=await page.evaluate(v=>coverProbe.view(...v),[x,z,...args,55,true]);
     writeFileSync('qa-cover/'+name+'-base.jpg',Buffer.from(old.split(',')[1],'base64'));
    }
   }
 }
 if(touch&&['farm','grove','park'].includes(name))await shot('cover-'+name);
}
writeFileSync('qa-cover/'+device+'-ground.json',JSON.stringify(records,null,2));
assert.equal(safety.fail,0);assert.ok(safety.count>1000);assert.ok(safety.protected.every(v=>v===0));
for(const [i,r] of records.entries()){
 const kind=tests[i][3];
 assert.ok(r.inBounds&&r.shared&&r.visible&&r.active>0&&r.active<150);
 assert.equal(Math.ceil(r.value/4),kind);assert.equal(r.pending,0);
 assert.ok(r.results[kind-1]>10&&r.meshes[0]>0);
 assert.ok(kind===1?r.trees>80:r.grass>80);assert.deepEqual(r.bad,[]);
}
assert.ok(records[5].species['水杉']>0&&records[5].species['杨树']>0);
assert.ok(records[6].species['马尾松']>0&&records[6].species['麻栎']>0);
assert.ok(records[7].species['广玉兰']>0&&records[7].species['香樟']>0);
assert.equal(records[0].hash,records.at(-1).hash);
assert.deepEqual(errors,[]);console.log('Cover ground OK',device);
