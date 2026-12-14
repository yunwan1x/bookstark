if(touch)await page.setViewportSize({width:846,height:414});
const results=[];
for(const [key,kind] of [['metro','median'],['mall','rail'],['taxiSwan','median'],['oldMetro-dadongmen-A','verge'],['taxiNanyan','median'],['taxiLuogang','verge'],['taxiFeicui','median'],['taxiSouth','rail'],['taxiQingyuan','median']]){
 const r=await page.evaluate(([k,t])=>gardenCheck.sample(k,t),[key,kind]);results.push(r);console.log(JSON.stringify(r));
 if(!process.env.NO_SHOTS&&['metro','mall','taxiSwan'].includes(key)){await tick(2,true);await shot('garden-'+key);}
}
console.log('garden streaming ms',await page.evaluate(()=>gardenCheck.perf()));
writeFileSync('qa-auto/'+device+'-gardens.json',JSON.stringify(results,null,2));
assert.deepEqual(errors,[]);assert.ok(results.some(r=>r.counts.median>0)&&results.some(r=>r.counts.rail>0));
const close=await page.evaluate(()=>hedgeClose());console.log('close',close);
await tick(3,true);await shot('hedge-close');
for(const {stats:s} of results){
 assert.ok(s.atlas>1&&s.leafMap>4);
 assert.equal(s.beds.some(n=>n>0),s.verge+s.median>0);
 assert.ok(s.verge+s.median+s.rail+s.concrete>0);
}
assert.ok(results.some(r=>r.stats.beds[3]>0));
