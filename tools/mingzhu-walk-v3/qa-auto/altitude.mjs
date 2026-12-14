await page.evaluate(()=>drive.goto('airportHall'));await tick(3);
if(touch)await act('[data-air="pilot"]');else await press('3');await tick(3);
for(let i=0;i<2;i++){if(touch)await act('.flight-touch button:has-text("视角")');else await press('v');}
await tick(2);
let prev;
for(const [h,x,z] of [[null],[100,200,-270],[500,200,-270],[1800,200,-270],[4800,200,-270],[380,7430,-20],[560,-770,-3800]]){
 const stats=await page.evaluate(a=>window.altitudeTest(...a),[h,x,z]);
 console.log('actual',JSON.stringify(stats));
 await shot('alt-'+(h??'start'));
 assert.ok(stats.shared>100&&stats.roads>0&&stats.terrain>0);
 assert.ok(stats.pitch<-.999&&stats.changed===0);
 if(x===200&&prev){
  assert.ok(Math.abs(stats.y-prev.y-(h-prev.h))<.1);
  assert.ok(stats.width>prev.width&&stats.fov===prev.fov);
 }
 if(x===200)prev=stats;
}
for(const [x,z,h,label] of [[1450,-6010,440,'city'],[11060,-3750,1350,'outer'],[10429,-6786,580,'water'],[12645,-3252,420,'rail']]){
 await page.evaluate(v=>window.altitudeTest(...v),[h,x,z]);await tick(22);
 const stats=await page.evaluate(v=>window.altitudeTest(...v),[h,x,z]);
 console.log('outer sample',JSON.stringify(stats));await shot('area-'+label);
 assert.ok(stats.extra>50000&&stats.outer>10000&&stats.tiles>2&&stats.changed===0);
}
await act('.flight-exit');await tick(2,true);
assert.deepEqual(errors,[]);console.log('Altitude OK',device);
