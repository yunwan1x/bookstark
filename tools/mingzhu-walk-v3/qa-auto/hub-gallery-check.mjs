// Check the offline gallery on both screen sizes and export a compact review
// sheet of the station captures. Only game screenshots appear on this sheet.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const version=JSON.parse(readFileSync(new URL('../release/tool.json',import.meta.url))).version;
const gallery=new URL('hub-gallery-'+version+'.html',import.meta.url);
const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const [width,height] of [[1280,850],[390,800]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<480});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(gallery.href);
  const data=await page.evaluate(async()=>{
   const imgs=Array.from(document.querySelectorAll('.card img'));
   for(const i of imgs){i.loading='eager';await i.decode();}
   return [imgs.length,imgs.filter(i=>i.naturalWidth>0).length,document.documentElement.scrollWidth];
  });
  assert.deepEqual(data,[46,46,width]);
  assert.equal(await page.locator('.sources a').count(),6);
  await page.locator('.card').first()[width<480?'tap':'click']();
  assert.equal(await page.locator('dialog').isVisible(),true);
  await page.keyboard.press('ArrowLeft');assert.match(await page.locator('#subtitle').innerText(),/^46 \/ 46/);
  await page.locator('#next').click();assert.match(await page.locator('#subtitle').innerText(),/^1 \/ 46/);
  await page.keyboard.press('Escape');assert.ok(await page.locator('dialog').isHidden());
  assert.deepEqual(errors,[]);console.log('gallery',width,'OK',data);
  if(width>1024){
   await page.setViewportSize({width:1680,height:900});
   await page.evaluate(async version=>{
    const sections=[...document.querySelectorAll('section')];
    const sheet=document.createElement('article');
    const overview=document.createElement('header');
    overview.innerHTML='<small>明珠漫步　/　'+version+'　　游戏实机截图</small><h1>合肥高铁站　·　站台与站线</h1>';
    sheet.append(overview);
    for(const [i,station] of sections.slice(0,2).entries()){
     const column=document.createElement('div');
     const title=document.createElement('h2');title.textContent=station.querySelector('h2').textContent;
     column.append(title);
     const cards=station.querySelectorAll('.card');
     for(const n of [0,1,i===0?3:5])column.append(cards[n]);
     sheet.append(column);
    }
    document.body.replaceChildren(sheet);
    const style=document.createElement('style');
    style.textContent=`article{padding:0 36px 24px;display:grid;grid-template-columns:1fr 1fr;gap:24px}
     header{grid-column:1/-1;margin:0 -36px;padding:24px 36px 22px}
     header small{font-size:21px}header h1{margin:4px 0 0;font-size:41px}
     h2{font-size:29px;margin:0 0 16px}.card{display:block;width:100%;margin-bottom:20px;pointer-events:none;outline:none!important}
     .card img{aspect-ratio:auto}.card span,.card b{font-size:21px}.card span{padding:12px 20px}`;
    document.head.append(style);await document.fonts.ready;
    await Promise.all([...sheet.querySelectorAll('img')].map(i=>i.decode()));
   },version);
   await page.screenshot({fullPage:true,path:'qa-auto/rail-platforms-'+version+'.jpg',type:'jpeg',quality:92});
  }
  await page.close();
 }
}finally{await browser.close();}
