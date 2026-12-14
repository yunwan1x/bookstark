if((await page.evaluate(()=>drive.status())).mode!=='car'){
 if(touch)await act('#touch-ride');else await press('f');await tick(4);
}
const result=[];
for(const [x,z] of [[2395.4,-16721.3],[-13987,5245.5],[-4072.8,-10986.5]]){
 const r=await page.evaluate(([x,z])=>outerApproach(x,z),[x,z]);
 console.log('access',JSON.stringify(r));result.push(r);
 await shot('approach-'+result.length);
}
assert.ok(result.every(r=>r.started&&!r.running&&r.gap<9));
assert.deepEqual(errors,[]);console.log('LINK OK');
