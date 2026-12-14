const audit=await page.evaluate(()=>laneAudit());
console.log('LANES',JSON.stringify(audit));assert.ok(audit.matched>audit.arms*.65);
assert.deepEqual(audit.issues,[]);assert.ok(audit.tidal>1&&audit.bus>5);
assert.equal(audit.yards,8350);
const dir=process.env.MZ_LANE_SHOTS||'../mingzhu-roads-'+version.replaceAll('.','')+'/';
(await import('node:fs')).mkdirSync(dir,{recursive:true});
writeFileSync(dir+'live-'+device+'.json',JSON.stringify(audit,null,2));
if(!touch){
 for(const [name,index,stage,file] of [['固镇路',1,0,'morning'],['固镇路',1,2,'evening'],['长江东路',3,1,'bus'],['繁华大道',1,1,'avenue']]){
  const sample=await page.evaluate(a=>lanePhoto(...a),[name,index,stage]);
  console.log('ROAD',JSON.stringify(sample));
  if(sample.tidal)assert.equal(sample.flow,(stage===0?1:-1)*sample.tidal);
  else assert.equal(sample.bus,1);
  await page.screenshot({path:dir+file+'.jpg',quality:90});
 }
}
assert.deepEqual(errors,[]);
