const tap=selector=>touch?page.locator(selector).first().tap():page.locator(selector).first().click();
const click=id=>tap('[data-radio="'+id+'"]');
const radio=page.locator('#car-radio');
const ride=async()=>{if(touch)await tap('#touch-ride');else await press('f');await tick(3,true);};
const view=async()=>{if(touch)await tap('#touch-view');else await press('v');await tick(3,true);};
const playing=async name=>{
 await page.waitForFunction(name=>{
  const el=document.querySelector('#car-radio'),a=el.querySelector('audio');
  return el.dataset.state==='playing'&&a?.currentTime>.35&&!a.paused&&el.querySelector('strong').textContent.includes(name);
 },name,{timeout:26000});
 console.log('playing',await page.evaluate(()=>[document.querySelector('.cr-display strong').textContent,document.querySelector('#car-radio audio').currentTime]));
};
assert.ok(!await radio.isVisible());
await ride();assert.ok(await radio.isVisible());
await view();await shot('radio-pill');
if(touch)await click('open');else await press('b');
await page.waitForSelector('[data-station="cnr:zgzs"]');
assert.equal(await radio.locator('audio').count(),0);
await click('play');await playing('中国之声');
await tick(10,true);await shot('radio-playing');
await click('star');await tap('.cr-panel nav button:last-child');
await page.waitForSelector('[data-station="cnr:zgzs"]');
assert.equal(await radio.locator('[data-station]').count(),1);
await page.locator('.cr-controls input').evaluate(el=>{el.value=31;el.dispatchEvent(new Event('input'));});
assert.equal(await radio.locator('audio').evaluate(el=>el.volume),.31);
await click('close');await view();await playing('中国之声');
if(touch){await click('skip');await click('skip');}else{await press(']');await press(']');}
await playing('音乐之声');await tick(3,true);await shot('radio-outside');
assert.equal(await radio.locator('audio').count(),1);
if(!touch){
 await page.keyboard.down('w');await tick(12);await page.keyboard.up('w');
 assert.ok((await state()).speed>0);await page.keyboard.down('Space');await tick(40);await page.keyboard.up('Space');
 await press('k');
}else{
 await page.setViewportSize({width:800,height:390});await tick(3,true);
 await click('open');await tap('.cr-panel nav button:first-child');await shot('radio-wide');
 await click('close');await click('quick');
}
assert.equal(await radio.locator('audio').count(),0);
await click('open');await tap('.cr-panel nav button:first-child');
await tap('[data-station="cnr:yyzs"]');await playing('音乐之声');
await click('close');await ride();
assert.ok(!await radio.isVisible());assert.equal(await radio.locator('audio').count(),0);
await ride();assert.ok(await radio.isVisible());assert.equal(await radio.locator('audio').count(),0);
await click('open');assert.match(await radio.locator('strong').innerText(),/音乐之声/);
assert.deepEqual(errors,[]);console.log('RADIO OK',device);
