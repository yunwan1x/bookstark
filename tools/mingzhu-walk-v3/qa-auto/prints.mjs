await tick(2,true);
const a=await page.evaluate(()=>printCheck.audit());console.log(a);
assert.equal(a.mismatched,0);assert.ok(a.brands.length>=36);
for(const [kind,side] of [['sedan',1],['truck',-1],['truck',1],['bus',1],['shuttle',-1],['utility',1]]){
 const r=await page.evaluate(([k,s])=>printCheck.show(k,s),[kind,side]);console.log(JSON.stringify(r));
 await shot('print-'+kind+(side<0?'-left':''));
}
assert.deepEqual(errors,[]);
