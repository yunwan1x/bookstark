// Captures are made from the package under test in the same viewport and camera.
const label=process.env.ROUND||version;
const base='../mingzhu-visual-31250/'+label+'-'+device;
const shots={},quick=process.env.QUICK;
page.on('console',m=>{if(m.type()==='error')console.log('WebGL',m.text().slice(-2600));});
async function capture(name,bench=false,flight=false){
 if(!flight){await tick(18,true);await page.waitForTimeout(420);await tick(3,true);}
 const timings=bench?await page.evaluate(()=>finishProbe.bench()):[];
 const r=await page.evaluate(()=>finishProbe.read());
 console.log(name,r.sky,r.pixels,r.calls,r.triangles,r.error,timings);
 assert.equal(r.error,0);assert.ok(!r.lost);
 shots[name]={...r,timings};
 await page.screenshot({path:base+'-'+name+'.jpg',quality:92});
 writeFileSync(base+'.json',JSON.stringify(shots,null,2)+'\n');
}
const go=async key=>{await page.evaluate(k=>drive.goto(k),key);await tick(6);};
await page.waitForFunction(()=>houses.count()>20000);
const views=JSON.parse(readFileSync('qa-auto/shop-views.json'));
const street=async name=>page.evaluate(p=>streetRefresh.show('paired',p),views[name]);
const sky=async w=>page.evaluate(w=>finishProbe.time(w),w);
await go('mall');await capture('mall',!quick);
await street('arcade-12');await capture('shops');
if(!quick||quick==='life'){
 await sky('night');await capture('night');await sky('sunny');
 await street('ordinary-2');await capture('ordinary');
 await page.evaluate(()=>streetRefresh.show('roses',0));await capture('verge');
 await page.evaluate(()=>streetRefresh.show('walks',0));await capture('crossing');
}
if(!quick){
 for(const [key,id] of [['runyuanBlock3','gate'],['southNorthSquare','south'],['swanNorth','lake']]){
  await go(key);await capture(id);
 }
}
await go('mall');if((await page.evaluate(()=>drive.status())).mode!=='car')await press('f');
await tick(5);assert.equal((await page.evaluate(()=>drive.status())).mode,'car');
await page.evaluate(()=>outerCheck.place(['习友路',-11553.3,-4639,-11388.8,-4634.3]));
await capture('road',true);
if(!quick||quick==='road'){
 await sky('rain');await capture('rain');await sky('sunny');
 await press('v');await capture('cabin');await press('v');
 await page.evaluate(()=>outerCheck.place(['北侧高架',6659.8,-15435.1,6834.8,-15469],82));
 await capture('viaduct');
}
await go('greenHome');
await page.evaluate(()=>{toyCheck.walk(1.84,4.25,Math.PI+.137,-23);toyCheck.walk(4.091,5.189,Math.PI-.062,38);});
await capture('home',!quick);
if(!quick||quick==='sky'){
 await go('airportHall');await capture('terminal');await press('3');await tick(4);
 await press('v');await press('v');await tick(3);
 for(const h of [500,1500,5000]){
  const stats=await page.evaluate(h=>window.altitudeTest(h,200,-270,42),h);
  assert.equal(stats.changed,0);assert.ok(stats.triangles>0);await capture('sky'+h,false,true);
 }
 await act('.flight-exit');await tick(4,true);
}
assert.deepEqual(errors,[]);
console.log('Finish OK',version,device);
