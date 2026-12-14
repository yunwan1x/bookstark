const read=()=>page.evaluate(()=>viewCheck());
const toggle=async()=>{
 const before=await read();
 if(touch)await act('#touch-view');else await press('v');
 await tick(3,before.indoor&&before.first);
 const after=await read();
 console.log('switch',before.label,'->',after.label,after.place,after.indoor,after.metro);
 assert.notEqual(after.label,before.label);
 if(!after.indoor)assert.equal(after.visible,!after.street);
};
const go=async place=>{await page.evaluate(k=>drive.goto(k),place);await tick(3);};
await go('mall');await toggle();await toggle();
await page.evaluate(()=>viewBench());await tick(2);await toggle();await toggle();
await press('f');await tick(3);
for(const place of ['greenHome','mallInterior','airportHall']){
 await go(place);console.log(place,await read());
 assert.ok((await read()).indoor);
 await toggle();await shot(place+'-third');await toggle();
}
await go('metro');if(touch)await act('#touch-ride');else await press('f');await tick(55);console.log('metro',await read());
assert.ok((await read()).metro);
await toggle();await shot('metro-third');await toggle();
assert.deepEqual(errors,[]);
await go('airportHall');
for(const [stage,key] of [['passenger','2'],['pilot','3']]){
 if(touch)await act('[data-air="'+stage+'"]');else await press(key);
 await tick(3);
 for(const n of [1,2,0]){
   if(touch)await act('.flight-touch button:has-text("视角")');else await press('v');
   await tick(2);
   const data=await page.evaluate(()=>transport.get());
   console.log(stage,data.stage,data.flight?.view);
   assert.equal(data.stage,stage);
   assert.equal(data.flight.view,n);
 }
 await act('.flight-exit');await tick(3);
 if(stage==='passenger')await go('airportHall');
}
assert.deepEqual(errors,[]);
