for(const key of ['zhongzhouEast','shanghaiGate','parkingMallB']){
 await page.evaluate(()=>drive.goto('mall'));await tick(3);
 if((await page.evaluate(()=>drive.status())).mode!=='car'){await press('f');await tick(2);}
 const trip=await page.evaluate(key=>{
   const start=drive.start(key),r=drive.run(4500),[x,z]=window.approachTarget(key);
   return {key,active:start.active,mode:start.mode,done:!r.status.active,gap:Math.hypot(x-r.status.x,z-r.status.z),last:r.status.active?r.history:r.history.slice(-2)}
 },key);
 console.log('route',JSON.stringify(trip));
 assert.ok(trip.active&&trip.done&&trip.gap<6&&trip.mode==='car');
}
assert.deepEqual(errors,[]);
