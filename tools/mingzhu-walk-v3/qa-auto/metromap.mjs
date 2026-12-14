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
const test=await page.evaluate(()=>transport.audit());
console.log('portal checks',test.passed,test.total);assert.equal(test.passed,94);assert.deepEqual(test.failed,[]);
await page.evaluate(()=>drive.goto('mall'));await tick(3);
await open();await capture('metro-browse');
await tap('[data-mode=metro]');await capture('metro-network');
assert.match(await page.textContent('#drive-count'),/36 站/);
const check=await page.evaluate(()=>{
 const lines={},entrances=new Set(),stations=new Set(),bad=[];
 for(const btn of document.querySelectorAll('#drive-lines [data-line]')){
  if(!btn.dataset.line)continue;
  const id=btn.dataset.line;
  btn.click();
  const rows=Array.from(document.querySelectorAll('#drive-list [data-key]'));
  lines[id]=rows.length;
  for(const b of rows){
   b.click();
   const name=document.getElementById('drive-destination').textContent;
   stations.add(name.split(' · ')[0]);
   const exits=document.getElementById('drive-exits');
   if(!exits.textContent.includes(id+'号线')||!exits.querySelector('[aria-pressed=true]')||document.getElementById('drive-guide').disabled)bad.push(name);
   for(const exit of exits.querySelectorAll('[data-exit]'))entrances.add(exit.dataset.exit);
  }
 }
 return {lines,bad,count:stations.size,portals:entrances.size};
});
console.log('metro audit',JSON.stringify(check));
assert.deepEqual(check,{lines:{1:8,2:5,3:8,4:9,7:9},bad:[],count:36,portals:94});
await page.evaluate(()=>{window.pickTargets={};});
await tap('[data-line="7"]');await capture('metro-seven');
const pin=await page.evaluate(()=>window.pickTargets['繁华大道']);
assert.ok(pin);if(touch)await page.touchscreen.tap(...pin);else await page.mouse.click(...pin);
await page.waitForSelector('#drive-choice');
assert.match(await page.innerText('#drive-destination'),/繁华大道站/);
await tap('#drive-exits [data-exit="fanhuaStationWest"]');await capture('metro-transfer');
const exits=await page.textContent('#drive-exits');
assert.ok(exits.includes('3号线')&&exits.includes('7号线'));
await tap('#drive-guide');await tick(6);
const guide=await page.innerText('#dispatch-hud-title');
console.log('guide',guide);assert.match(guide,/繁华大道站.*商场.*3号线.*7号线/);
assert.equal((await state()).key,'mall');
await open();await tap('[data-mode=metro]');
const find=async q=>{await tap('#drive-search');await page.fill('#drive-search',q);};
await find('1号线 合肥南站');
await tap('#drive-list [data-key="southRailMetro"]');await capture('metro-south');
assert.match(await page.textContent('#drive-exits'),/1号线4号线/);
await find('图书馆站');await press('Enter');assert.match(await page.textContent('#drive-exits'),/3号线4号线/);
await find('明珠广场');await press('Enter');await tap('[data-exit=metroA]');await tap('#drive-start');await tick(5);
console.log('travel',await page.evaluate(()=>drive.status()));
assert.ok((await page.evaluate(()=>drive.status())).active);
await tap('#travel-stop');
assert.deepEqual(errors,[]);console.log('OK',device);
