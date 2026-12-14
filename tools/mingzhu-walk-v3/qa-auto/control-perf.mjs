// Use the same starting scene and cold browser profile for both archives.
const result=await page.evaluate(()=>{
 const ready=window.controlReady;
 window.qa.tick(10,true);
 const sim=[];
 for(let i=0;i<12;i++){
   const t=performance.now();window.qa.tick(10,false);sim.push((performance.now()-t)/10);
 }
 const frame=finishProbe.bench();
 const maps=window.controlMaps();
 return {ready,sim,frame,maps,render:finishProbe.read()};
});
console.log('PERF',JSON.stringify(result));
assert.ok(result.ready>0);
assert.ok(!result.render.lost&&!result.render.error);
assert.deepEqual(errors,[]);
writeFileSync('../mingzhu-facilities-31280/perf-'+version+'.json',JSON.stringify(result,null,2));
