assert.ok(await page.evaluate(()=>coverProbe.ready()));
console.log('safety',JSON.stringify(await page.evaluate(()=>coverProbe.check())));
await page.evaluate(()=>drive.goto('airportHall'));await tick(4);
if(touch)await act('[data-air="pilot"]');else await press('3');await tick(4);
for(let i=0;i<2;i++){if(touch)await act('.flight-touch button:has-text("视角")');else await press('v');}
await tick(2);
const flights=[];
for(const [x,z,h,label] of [[-3303,-7537,126,'trees'],[5897,-2737,140,'fields'],[5897,-2737,1100,'high'],[-4503,2063,130,'west']]){
 await page.evaluate(v=>window.altitudeTest(...v),[h,x,z]);await tick(2);
 const stats=await page.evaluate(v=>window.altitudeTest(...v),[h,x,z,38]);
 const report=await page.evaluate(([x,z])=>coverProbe.read(x,z),[x,z]);
 console.log(label,JSON.stringify({stats,report}));await shot('flight-cover-'+label);
 flights.push({stats,report});
}
writeFileSync('qa-cover/'+device+'-flight.json',JSON.stringify(flights,null,2));
for(const {report:r,stats:s} of flights){
 assert.ok(s.cover&&s.changed===0&&s.terrain>0);assert.ok(r.shared&&r.painted);
 assert.equal(r.pending,0);assert.deepEqual(r.bad,[]);
 if(s.h>900)assert.equal(r.active,0);else assert.ok(r.active>0&&r.meshes[0]>0);
}
assert.equal(flights[0].report.value,4);assert.ok(flights[0].report.trees>70);assert.ok(flights[1].report.results[1]>300);
await act('.flight-exit');await tick(2,true);
assert.deepEqual(errors,[]);console.log('Cover flight OK',device);
