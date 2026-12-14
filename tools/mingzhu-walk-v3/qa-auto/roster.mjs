await tick(3,true);
const dir='../mingzhu-fleet-31300/';
const out=await page.evaluate(()=>rosterQA.scan());console.log('coverage',JSON.stringify(out));
const path=dir+'qa/'+device+'-roster.json';
writeFileSync(path,JSON.stringify(out,null,2));
out.owned=[];
await page.evaluate(()=>rosterQA.init());
async function sample(form,id,side,far=false){
  if(process.env.NO_SHOTS)return;
  const jpg=await page.evaluate(([a,b,c])=>rosterQA.photo(a,b,c),[form,side,far]);
  assert.ok(jpg.length>12000);
  writeFileSync(dir+'after/'+device+'-'+id+'.jpg',Buffer.from(jpg,'base64'));
}
const models=[...new Set(out.seen.map(r=>r[0]))];
for(const key of models){
  await sample(key,key,['parcel','tipper','stake','rescue','mixer','curtainSemi'].includes(key)?-1:1);
  if(['mixer','water','curtain','freightSemi'].includes(key))await sample(key,key+'-far',1,true);
}
await sample('freightSemi','tractor',2);
await sample('freightSemi','turn',3);
for(let i=0;i<13;i++){
  await page.waitForFunction(()=>bodyFleet.ready(),null,{timeout:10000});
  const current=await page.evaluate(()=>rosterQA.inspect());
  console.log('owned',JSON.stringify(current));
  out.owned.push(current);
  await sample(null,current.form,['pickup','camper','lift','estate','panel'].includes(current.form)?-1:1);
  await page.evaluate(()=>bodyFleet.next());
}
await page.waitForFunction(()=>bodyFleet.ready());
assert.equal(await page.evaluate(()=>rosterQA.finish()),0);
writeFileSync(path,JSON.stringify(out,null,2));
assert.equal(await page.evaluate(()=>rosterQA.inspect().form),out.owned[0].form);
assert.equal(new Set(out.owned.map(o=>o.form)).size,13);
for(const car of out.owned){
  assert.ok(car.top<=car.box.height&&car.box.height<2.62);
  if(!['sedan','suv','sport'].includes(car.form))assert.ok(car.canopy>100,car.form);
}
assert.equal(models.length,16);
assert.deepEqual(out.issues,[]);
assert.equal(out.brands.length,48);
assert.deepEqual(errors,[]);
console.log('ROSTER OK');
