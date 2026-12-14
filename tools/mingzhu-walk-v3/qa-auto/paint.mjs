await tick(2,true);
const info=await page.evaluate(()=>printCheck.audit());
console.log('street',JSON.stringify(info));
assert.equal(info.mismatched,0);assert.equal(info.boards,0);
assert.equal(info.profiles,Object.values(info.counts).reduce((a,b)=>a+b));
assert.ok(info.coats>=info.profiles-info.counts.scooter);
const cars=await page.evaluate(()=>printCheck.garage());
console.log('showroom',JSON.stringify(cars));
assert.equal(cars.length,9);
for(const [i,name,pattern] of cars){
  assert.equal(pattern[0],i);
  if(process.env.NO_SHOTS)continue;
  const jpg=await page.evaluate(i=>printCheck.photo(i,i%2||i===2?1:-1),i);
  assert.ok(jpg.length>20000);
  writeFileSync('../mingzhu-fleet-31300/after/'+device+'-garage-'+i+'.jpg',Buffer.from(jpg,'base64'));
}
if(!process.env.NO_SHOTS)for(const kind of ['truck','bus']){
  const jpg=await page.evaluate(kind=>printCheck.photo(kind,kind==='bus'?-1:1),kind);
  writeFileSync('../mingzhu-fleet-31300/after/'+device+'-garage-'+kind+'.jpg',Buffer.from(jpg,'base64'));
}
assert.deepEqual(errors,[]);
const actual=await page.evaluate(()=>printCheck.truckCampaigns());
console.log('truck campaigns',actual);
assert.ok(actual.length>=3);
if(!process.env.NO_SHOTS)for(const [i,code] of actual.entries()){
  const image=await page.evaluate(([k,c])=>printCheck.photo('truck',k%2?1:-1,c,k%3===1),[i,code]);
  assert.ok(image.length>20000);
  writeFileSync('../mingzhu-fleet-31300/after/'+device+'-cargo-'+code+'.jpg',Buffer.from(image,'base64'));
}
assert.deepEqual(errors,[]);
