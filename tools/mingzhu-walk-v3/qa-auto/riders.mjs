const run=(op,...args)=>page.evaluate(([op,...args])=>window.riderProbe[op](...args),[op,...args]);
const button=async (selector,key)=>{if(touch)await act(selector);else await press(key);await tick(2);};
const catalog=await run('catalog');console.log('catalog',JSON.stringify(catalog));
assert.equal(catalog.models,200);assert.equal(catalog.count,600);assert.equal(catalog.parts,120);assert.deepEqual(catalog.errors,[]);
const base=await run('time',0);console.log('day',JSON.stringify(base));
assert.deepEqual(base.issues,[]);assert.ok(base.personal[0]>2*base.couriers&&base.personal[1]>90&&base.pinned>=84);
assert.ok(base.looks>135&&base.parkedLooks>165);assert.equal(base.trims,40);assert.equal(base.parkedTrims,40);assert.equal(base.outfits,12);
const noon=await run('time',30);console.log('lunch',JSON.stringify(noon));
assert.ok(noon.couriers>base.couriers&&noon.personal[0]>noon.couriers);assert.deepEqual(noon.issues,[]);
for(const frame of ['light','mtb']){
 const near=await run('approach',frame,false);console.log('near',near);assert.ok(near?.key);assert.equal(near.name,near.tag);
 await button('#hail','g');await tick(5);const a=await run('state');
 console.log('riding',JSON.stringify(a));
 assert.ok(a.open&&a.first&&a.key===near.key&&a.title===near.name&&a.offset<.02);
 await button('#touch-view','v');await tick(14);const b=await run('state');
 assert.ok(!b.first&&a.key===b.key&&b.title===a.title&&b.offset<.02&&b.roll!==a.roll);
 await button('#touch-view','v');assert.ok((await run('state')).first);
 await button('#touch-ride','f');assert.ok(!(await run('state')).key);
}
for(const frame of Object.keys(base.shapes)){
 const near=await run('approach',frame,true);console.log('model',JSON.stringify(near));assert.equal(near?.frame,frame);
 if(!process.env.NO_SHOTS){await tick(1,true);await shot('rider-'+frame);}
}
const outer=await run('outer');console.log('outer',JSON.stringify(outer));
assert.ok(outer.tested>0&&outer.moving>0&&outer.off===0&&outer.maxSlots<=24);
assert.deepEqual(errors,[]);console.log('Riders PASS',device);
