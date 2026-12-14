const tap=selector=>touch?page.locator(selector).first().tap():page.locator(selector).first().click();
const capture=async name=>{await page.waitForTimeout(200);await page.screenshot({path:'qa-auto/'+device+'-pick-'+name+'.png'});};
const open=async()=>{
 if(touch){await tap('#map-toggle');await tap('#drive-open');}else await press('l');
 await page.waitForFunction(()=>document.querySelector('#drive-count')?.textContent.includes('可自驾'),null,{timeout:12000});
};
await page.evaluate(()=>{
 const c=document.getElementById('drive-canvas').getContext('2d'),draw=c.fillText;
 window.pickTargets={};
 c.fillText=function(s,x,y,...rest){
  const t=this.getTransform(),r=this.canvas.getBoundingClientRect();
  window.pickTargets[s]=[r.left+(t.a*x+t.c*y+t.e)*r.width/this.canvas.width+6,r.top+(t.b*x+t.d*y+t.f)*r.height/this.canvas.height];
  return draw.call(this,s,x,y,...rest);
 };
});
await open();
if(touch&&page.viewportSize().width<500){
 const box=await page.locator('#drive-map').boundingBox();
 assert.ok(box.width>=page.viewportSize().width*.94);
 assert.equal(await page.evaluate(()=>visualViewport.scale),1);
}
console.log('open',await page.locator('#drive-count').textContent(),await page.locator('#drive-origin').textContent());
await capture('browse');
await page.waitForFunction(()=>window.coverProbe.mapped());
const pin=await page.evaluate(()=>window.pickTargets['明珠广场站 D1']??window.pickTargets['明珠广场']??window.pickTargets['华地润园']??window.pickTargets['天鹅湖']);
assert.ok(pin);if(touch)await page.touchscreen.tap(...pin);else await page.mouse.click(...pin);
await page.waitForTimeout(250);
if(!await page.locator('#drive-choice').isVisible())await tap('#drive-list [data-key]');
console.log('pin',await page.locator('#drive-destination').innerText());
assert.equal((await state()).key,'mall');await capture('pin');
await tap('#drive-clear');
const find=async q=>{await tap('#drive-search');await page.fill('#drive-search',q);};
await find('合肥南站');
await capture('list');
await tap('[data-key="southNorthSquare"]');
await capture('route');
console.log('selected',await page.locator('#drive-stats').textContent(),await page.locator('#drive-start').textContent());
await tap('#drive-star');assert.equal(await page.locator('#drive-star').getAttribute('aria-pressed'),'true');
await tap('#drive-layer');await page.waitForTimeout(500);await capture('aerial');await tap('#drive-layer');
await find('华地润园');await tap('[data-key="home"]');await capture('home');
await find('望江西路');await press('Enter');await capture('street');
await tap('#drive-start');await tick(6);console.log('drive',await page.evaluate(()=>drive.status()));
assert.ok((await page.evaluate(()=>drive.status())).active);
await tap('#travel-stop');
await open();await find('合肥南站');await tap('[data-key="southNorthSquare"]');await tap('#drive-go');await tick(3);
assert.equal((await state()).key,'southNorthSquare');
await panel();await tap('#drive-menu');await page.waitForFunction(()=>document.querySelector('#drive-count').textContent.includes('可自驾'));
console.log('new location',await page.locator('#drive-origin').textContent());
assert.equal(await page.isVisible('#place'),false);
await page.selectOption('#drive-filter','none');
assert.match(await page.innerText('#drive-count'),/· 0 个可自驾/);
await page.selectOption('#drive-filter','all');
for(const [q,key] of [['绿光派对','greenParty'],['候机大厅','airportHall'],['201','greenHome']]){
 console.log('indoor',key);await find(q);await tap('[data-key="'+key+'"]');
 assert.match(await page.innerText('#drive-stats'),/至入口/);
}
await tap('#drive-guide');await tick(4);
assert.ok(!await page.isVisible('#drive-map'));
const guide=await page.innerText('#dispatch-hud-title');
console.log('guide',guide);
assert.equal(guide,'华地润园 · 3 栋北门（201 室）');
assert.equal((await state()).key,'southNorthSquare');
assert.deepEqual(errors,[]);console.log('OK',device);
