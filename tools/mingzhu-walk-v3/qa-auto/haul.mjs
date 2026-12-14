await tick(3,true);
const rigs=await page.evaluate(()=>haulQA.verify());
console.log('rigs',JSON.stringify(rigs));
assert.equal(rigs.length,3);
assert.deepEqual(new Set(rigs.map(r=>r.road)),new Set(['翡翠路','蓬莱路','繁华大道']));
for(const rig of rigs){
  assert.deepEqual(rig.issues,[]);
  assert.equal(rig.steps,300);
  assert.ok(rig.pinError<1e-6&&rig.max>.3&&rig.end<.12);
}
const stop=await page.evaluate(()=>haulQA.find());
console.log('kerb',JSON.stringify(stop));assert.ok(stop.form);
if(touch)await act('#hail');else await press('g');
await tick(2,true);
const ride=await page.evaluate(()=>passTest.get());console.log('ride',JSON.stringify(ride));
assert.equal(ride.id,'main-'+stop.key);
assert.ok(ride.first);
if(touch)await act('#touch-view');else await press('v');
await tick(4,true);
const trip=await page.evaluate(()=>haulQA.track());
console.log('trip',JSON.stringify(trip));
await tick(2,true);
if(!process.env.NO_SHOTS)await page.screenshot({path:'../mingzhu-fleet-31300/'+device+'-haul.jpg',quality:95});
assert.ok(trip.metres>1&&trip.drift<1e-6);
if(touch)await act('#touch-ride');else await press('f');
await tick(3,true);
const end=await page.evaluate(()=>passTest.get());
assert.ok(!end.id&&end.safe);
assert.deepEqual(errors,[]);console.log('HAUL OK');
