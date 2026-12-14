// Test both the independent CSS readout and the 3D cabin in the shipping ZIP.
const show=async name=>page.screenshot({path:'qa-auto/'+device+'-visual-'+name+'.png'});
const toggle=()=>touch?act('#touch-view'):press('v');
const glass=page.locator('#speed-hud.windshield');
const turn=page.locator('#windshield-next');
const display=async()=>{
 const r=await page.evaluate(()=>{
  const rect=document.querySelector('#speed-hud').getBoundingClientRect();
  const hud=document.querySelector('#windshield-next');
  return {width:innerWidth,height:innerHeight,visible:!hud.hidden,turn:hud.dataset.turn,
   text:hud.innerText,within:rect.x>=0&&rect.right<=innerWidth&&rect.y>0&&rect.bottom<=innerHeight,
   speed:speedCheck.read(),raster:document.getElementById('render-status').innerText};
 });
 console.log('windshield',JSON.stringify(r));
 assert.ok(r.within&&r.visible);
 assert.match(r.text,/米|路线终点/);
 assert.equal(r.speed.digital,Math.round(Math.abs(r.speed.actual)*3.6));
 assert.ok(await turn.isVisible());
};
await tick(5,true);await show('street');
if(touch)await act('#touch-ride');else await press('f');
await tick(3);await toggle();await tick(4);
await page.evaluate(()=>speedCheck.guide());await display();await show('guide');
await page.evaluate(()=>drive.start('southNorthSquare'));await tick(19,true);
await display();await show('auto');
if(touch){
 await page.setViewportSize({width:844,height:390});await tick(4,true);
 await display();await show('wide');
}
await toggle();await tick(4,true);assert.ok(!(await glass.isVisible()));
if(touch)await act('#travel-stop');else await press('Escape');
await tick(3);await toggle();await tick(5,true);
assert.ok(!await turn.isVisible());
await toggle();await tick(2);
if(touch)await act('#touch-ride');else await press('f');
await tick(2);
if(touch){
 await page.setViewportSize({width:390,height:800});
 await page.waitForFunction(()=>document.querySelector('#world canvas').clientWidth===390,null,{timeout:8000});
 await tick(3,true);
 const size=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,visualViewport.scale]);
 console.log('back to portrait',size);assert.deepEqual(size,[390,390,1]);
 await show('portrait-return');
}
assert.deepEqual(errors,[]);console.log('VISUAL OK',device);
