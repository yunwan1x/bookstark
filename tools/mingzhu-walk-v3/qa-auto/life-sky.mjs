await page.evaluate(()=>drive.goto('airportHall'));await tick(4);
if(touch)await act('[data-air="pilot"]');else await press('3');await tick(4);
for(let i=0;i<2;i++){if(touch)await act('.flight-touch button:has-text("视角")');else await press('v');}
await tick(2);
for(const h of [150,1500,5000]){
 const stats=await page.evaluate(h=>window.altitudeTest(h,5897,-2737,43),h);
 const gl=await page.evaluate(()=>finishProbe.read());
 console.log('sky',h,stats.changed,stats.triangles,gl.calls,gl.error);
 assert.equal(gl.error,0);assert.equal(gl.lost,false);assert.equal(stats.changed,0);assert.ok(stats.triangles>0);
 await page.screenshot({path:'../mingzhu-life-31370/'+device+'-sky-'+h+'.jpg',quality:92});
}
await act('.flight-exit');await tick(5,true);
assert.deepEqual(errors,[]);
console.log('SKY OK',device,version);
