let ok=0;
for(const [key,kind] of [['metro','median'],['mall','rail'],['taxiSwan','median'],['taxiFeicui','median'],['taxiSouth','rail']]){
 const r=await page.evaluate(([k,t])=>sectionProbe(k,t),[key,kind]);
 console.log(key,JSON.stringify(r));if(!r.closest)continue;
 ok++;await tick(2,true);await shot('avenue-'+key);
}
assert.deepEqual(errors,[]);assert.ok(ok>=3);
for(const wide of [false,true]){
 const result=await page.evaluate(w=>rampView('deck-107266767-22',w),wide);
 console.log('ramp',JSON.stringify(result));await shot(wide?'ramp-wide':'ramp');
 assert.ok(result.deck<.1&&result.ground===null&&result.stats.rampSigns>0);
}
assert.deepEqual(errors,[]);
