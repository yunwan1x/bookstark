import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root='../mingzhu-life-31370';
const md=readFileSync(root+'/验收记录.md','utf8');
for(const [,name] of md.matchAll(/\]\(([^)#]+)/g)) assert.ok(existsSync(resolve(root,name)),name);
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 for(const width of [1320,390]){
  const page=await browser.newPage({viewport:{width,height:855},hasTouch:width===390});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve(root,'index.html')).href);
  const use=el=>width===390?el.tap():el.click();
  assert.ok(await page.locator('#tabs button').evaluateAll(nodes=>nodes.every(el=>el.getBoundingClientRect().right<=innerWidth)));
  let frames=0;
  for(const button of await page.locator('#tabs button').all()){
   await use(button);
   for(const shot of await page.locator('#strip button').all()){
    await use(shot);frames++;
    const state=await page.evaluate(async()=>{
     const img=document.querySelector('#main-photo');await img.decode();
     return [img.naturalWidth>0,img.src===document.querySelector('#full').href,document.documentElement.scrollWidth<=innerWidth];
    });
    assert.ok(state.every(Boolean),await shot.textContent());
   }
  }
  assert.equal(frames,23);assert.deepEqual(errors,[]);
  await use(page.locator('#tabs button').first());
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#title').textContent(),'青鸟文具');
  await page.keyboard.press('ArrowLeft');
  const popup=page.waitForEvent('popup');
  await use(page.locator('#full'));
  const large=await popup;await large.waitForLoadState();
  assert.ok(large.url().endsWith('/desktop-shop-row.jpg'));await large.close();
  await page.screenshot({path:root+'/gallery-'+width+'.jpg',quality:88});
  await page.close();
  console.log(width,frames,'decoded, original link and keyboard navigation OK');
 }
}finally{await browser.close();}
