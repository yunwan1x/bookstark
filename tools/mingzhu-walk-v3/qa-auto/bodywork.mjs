await tick(2,true);
for(const [kind,side,angle] of [['truck',1,1.06],['bus',1,1.046],['shuttle',-1,1.167],['truck',-1,-.86],['bus',1,-.85]]){
 const r=await page.evaluate(args=>printCheck.show(...args),[kind,side,angle]);console.log(JSON.stringify(r));
 await shot('body-'+kind+(angle<0?'-rear':''));
}
assert.deepEqual(errors,[]);
