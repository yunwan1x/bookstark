const op=(key,arg)=>page.evaluate(([key,arg])=>seatProbe[key](arg),[key,arg]);
const button=async (id,key)=>{if(touch)await act(id);else await press(key);await tick(2);};
const kinds=(process.env.SEATS||'bike,scooter,truck,hatch,suv,sedan,bus').split(',');
for(const model of kinds){
 const near=await op('approach',model);console.log('near',JSON.stringify(near));assert.ok(near.key);
 await button('#hail','g');await tick(5,!process.env.NO_SHOTS);
 const a=await op('status');console.log('aboard',JSON.stringify(a));
 assert.equal(a.model,model);assert.equal(a.key,near.key);assert.ok(a.first&&a.offset<.01);
 if(model==='bike'||model==='scooter')assert.ok(a.open&&a.back>.65&&a.rider>=0);
 else assert.ok(!a.open);
 if(!process.env.NO_SHOTS)await shot('seat-'+model);
 await button('#touch-view','v');await tick(20);const b=await op('status');assert.ok(!b.first&&a.key===b.key&&b.offset<.01);
 await button('#touch-view','v');assert.ok((await op('status')).first);
 await button('#touch-ride','f');assert.ok(!(await op('status')).key);
 console.log('Seat OK',model);
}
assert.deepEqual(errors,[]);
