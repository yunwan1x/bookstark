const photo=async(name,site,from,aim,time=10)=>{
 const jpg=await page.evaluate(args=>hubs.photo(...args),[from,aim,time,site]);
 writeFileSync('qa-auto/'+device+'-'+name+'.jpg',Buffer.from(jpg,'base64'));
 console.log('photo',name,jpg.length);assert.ok(jpg.length>15000);
};
const go=async key=>{await page.evaluate(k=>drive.goto(k),key);await tick(15,true);};
const action=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(2,true);};
const place=async(...args)=>{await page.evaluate(args=>hubs.place(...args),args);await tick(2,true);};
await go('railWest');
await photo('west-fan','railWest',[43,54,441],[6,4.4,173]);
await photo('west-wing','railWest',[352,62,103],[188,17,0]);
await photo('west-roof','railWest',[159,384,251],[-10,19,0]);
await action();await shot('west-entry');
await place(-51,1,1.562,.326,8.4);await shot('west-vault');
await place(0,-10,0,.59,8.4);await shot('west-flower');
await place(1.25,13.61,0,0,8.4);await action();
const westShift=await page.evaluate(()=>hubs.state().rail.shift.t);
await tick(Math.max(1,Math.ceil((28.5-westShift)/.05)),true);
assert.equal(await page.evaluate(()=>hubs.state().rail.phase),'platform');await shot('west-platform');
await place(-4.81,33.15,Math.PI-.283,.006,1.58);await shot('west-trainfront');
await place(-5.91,76,.102,.067,1.58);await shot('west-canopy');
await place(-2.76,168,.268,-.08,1.58);await shot('west-lead');
await place(-4,-8,0,0,1.58);await action();
await place(0,-18.43,Math.PI,0,8.4);await action();
await go('visit-southRailNorthDoor');
await photo('south-front','south',[96,45,-132],[0,16,0]);
await photo('south-roof','south',[-189,352,-163],[0,18,166]);
await action();
const state=()=>page.evaluate(()=>({mode:hubs.state().mode,s:hubs.state().south}));
console.log('south',await state());assert.match((await state()).mode,/南站/);await shot('south-gate');
await place(0,21,Math.PI,0,0);await action();assert.ok((await state()).s.screened);
await place(0,5.29,Math.PI,.114,4.72);await shot('south-wait');
await place(-23.72,-17.626,1.55,.156,4.72);await shot('south-lounge');
await place(17.5,-29.6,Math.PI,0,4.72);
const current=(await state()).s.shift.t;await tick(Math.round(((32-current+108)%108)/.05),true);
await action();assert.equal((await state()).s.surface,'platform');await shot('south-tracks');
await place(-3,-63.43,1.711,.069,1.22);await shot('south-island');
await place(41.92,-63.68,-Math.PI/2-.274,.006,1.22);await shot('south-trainfront');
await place(50,-63.42,1.762,.053,1.22);await shot('south-canopy');
await place(168,-65.43,1.884,-.075,1.22);await shot('south-lead');
await place(8.7145,-65.48,Math.PI,.003,1.22);await action();assert.ok((await state()).s.ride);
for(let i=0;i<2;i++){if(touch)await act('#touch-view');else await press('v');await tick(3,true);}
assert.ok(await page.evaluate(()=>hubs.state().forward));
await shot('south-nose');
if(touch)await act('#touch-view');else await press('v');
await tick(652,true);await shot('south-carriage');
 for(const mode of ["exterior","forward","inside"]){
  if(touch)await act('#touch-view');else await press('v');
  await tick(3,true);
  const view=await page.evaluate(()=>hubs.state());
  assert.equal(view.external,mode!=='inside');
  assert.equal(view.forward,mode==='forward');
  if(mode!=='inside')await shot('south-'+mode);
 }
 assert.ok((await state()).s.ride.speed>0);
await tick(1240,true);await action();assert.equal((await state()).s.surface,'platform');
await place(25.4,-52,0,0,1.22);await action();await place(0,38.6,0,0,0);await action();
for(const key of ['portPaihe','portHefei']){
 await go(key);
 await photo(key+'-overview',key,[-157,158,366],[9,9,4]);
 await photo(key+'-yard',key,[38,38,-156],[56,1,0]);
}
assert.deepEqual(errors,[]);console.log('station OK',device);
