const status=()=>page.evaluate(()=>rasterProbe.status());
const toggleQuality=()=>page.locator('#quality').evaluate(el=>el.click());
await tick(8);
const smooth=await status();console.log('adaptive',smooth);
assert.ok(smooth.near<=.3);
assert.ok(smooth.status.includes(smooth.pixels.join(' × ')));
if(smooth.samples>1)assert.ok(smooth.status.includes(smooth.samples+'×'));
await toggleQuality();await tick(3,true);
const sharp=await status();console.log('fixed',sharp);
assert.match(sharp.status,/固定清晰度/);
assert.ok(sharp.pixels[0]>=smooth.pixels[0]);await shot('street-fixed');
await toggleQuality();await tick(2);
assert.deepEqual((await status()).pixels,smooth.pixels);
await press('m');await tick(3);assert.equal((await status()).near,12);
await press('m');await tick(3);assert.equal((await status()).near,smooth.near);
for(const [stage,key] of [['pilot','3'],['passenger','2']]){
 await page.evaluate(()=>drive.goto('airportHall'));await tick(3);
 if(touch)await act('[data-air="'+stage+'"]');else await press(key);
 await tick(3);
 const r=await page.evaluate(()=>rasterProbe.cockpit());
 console.log('view',stage,r);await shot('front-'+stage);
 assert.equal(r.error,0);
 const [world,cabin]=r.layers;
 assert.ok(world.near>30&&world.far>=19000&&world.triangles>1000);
 assert.ok(cabin.near<.15&&cabin.far<150&&cabin.triangles>100&&!cabin.clear);
 assert.equal(r.auto,world.clear);
 if(touch){
  const panel=page.locator('.airport-flight-panel');
  if(stage==='pilot'){
   const control=panel.locator('.flight-touch button').first();
   const rect=await control.boundingBox();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:7,x:rect.x+10,y:rect.y+9}]});
   assert.ok(await control.evaluate(el=>el.classList.contains('held')));
   await panel.locator('.flight-fold').evaluate(el=>el.click());
   assert.equal(await panel.locator('.held').count(),0);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else await act('.flight-fold');
  assert.equal(await panel.locator('.flight-fold').getAttribute('aria-expanded'),'false');
  assert.ok(await panel.locator('.flight-exit').isVisible());
  assert.ok(!(await panel.locator('.flight-touch').isVisible()));
  const bounds=await panel.boundingBox();
  assert.ok(bounds.y+bounds.height<page.viewportSize().height*.5&&bounds.x>=0);
  await shot('folded-'+stage);await act('.flight-fold');
  assert.ok(await panel.locator('.flight-touch').isVisible());
 }
 for(const n of [1,2,0]){
  if(touch)await act('.flight-touch button:has-text("视角")');else await press('v');
  await tick(2,n===1);const r=await page.evaluate(()=>transport.get());
  assert.equal(r.flight.view,n);assert.equal(r.stage,stage);
 }
 await act('.flight-exit');await tick(3);
}
// Leaving the aircraft returns to the terminal. Put subsequent street
// tests back in the same outdoor world as the player's mesh.
await page.evaluate(()=>drive.goto('mall'));await tick(3);
assert.equal((await page.evaluate(()=>drive.status())).key,'mall');
assert.deepEqual(errors,[]);console.log('VISUAL FLIGHT OK',device);
