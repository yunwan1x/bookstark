const hail=()=>touch?act('#hail'):press('g'),exitRide=()=>touch?act('#touch-ride'):press('f');
for(const mode of ['main','region','lane']){
 const start=await page.evaluate(m=>m==='main'?longRide.setup():prepFleet(m),mode);
 console.log('initial',mode,JSON.stringify(start));
 await hail();await tick(4);
 const row=await page.evaluate(n=>longRide.run(n),mode==='lane'?1550:1950);
 console.log('result',JSON.stringify(row));
 await exitRide();await tick(2);assert.ok((await page.evaluate(()=>passTest.get())).safe);
}
assert.deepEqual(errors,[]);
