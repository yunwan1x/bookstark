import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 for(const touch of [true,false]){
  const page=await browser.newPage({viewport:touch?{width:390,height:810}:{width:1050,height:680},hasTouch:touch,isMobile:touch});
  const cdp=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await page.goto(new URL('map-design.html',import.meta.url).href);
  await page.waitForFunction(()=>document.querySelector('#drive-count').textContent.includes('可自驾'));
  const canvas=page.locator('#drive-canvas');
  async function frame(){
   await page.waitForTimeout(200);
   return canvas.evaluate(c=>c.toDataURL());
  }
  const initial=await frame();
  if(touch){
   await send('touchStart',{x:130,y:410,id:3});await send('touchMove',{x:210,y:440,id:3});await send('touchEnd');
  }else{
   await page.mouse.move(600,320);await page.mouse.down();await page.mouse.move(690,360,{steps:3});await page.mouse.up();
  }
  const moved=await frame();assert.ok(initial!==moved);assert.ok(!await page.isVisible('#drive-choice'));
  if(touch){
   await send('touchStart',{x:125,y:420,id:1},{x:225,y:420,id:2});
   await send('touchMove',{x:65,y:420,id:1},{x:285,y:420,id:2});
   await send('touchEnd');
  }else await page.mouse.wheel(0,-160);
  assert.ok((await frame())!==moved);assert.ok(!await page.isVisible('#drive-choice'));
  await page.click('#drive-fit');assert.ok(initial===await frame());
  await page.fill('#drive-search','绿光派对');await page.keyboard.press('Enter');
  assert.match(await page.innerText('#drive-stats'),/至入口/);
  await page.click('#drive-star');
  await page.click('[data-mode="saved"]');
  assert.equal(await page.locator('#drive-list [data-key]').count(),1);
  console.log(touch?'touch':'mouse','pan, zoom, fit, store entrance and favorites OK');
  await page.close();
 }
}finally{await browser.close()}
