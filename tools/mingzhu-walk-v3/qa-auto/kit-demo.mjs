import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
let text=readFileSync('qa-auto/kit-demo.html','utf8').replace('@@kit@@',()=>readFileSync('src/core/city-kit.js','utf8').replaceAll('export ',''));
for(const [tag,shot] of [['mall','mallInterior'],['metro','metro']]){
 text=text.replace('@@'+tag+'@@','data:image/jpeg;base64,'+readFileSync('qa-auto/desktop-'+shot+'-third.jpg').toString('base64'));
}
writeFileSync('mingzhu-city-kit.html',text);
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 page.on('pageerror',console.log);
 await page.goto('file://'+resolve('mingzhu-city-kit.html'));
 for(const [width,height] of [[980,800],[390,800]]){
 await page.setViewportSize({width,height});
 const before=await page.innerHTML('#street');
 await page.click('#add');
 console.log(await page.innerText('#result'));
 await page.screenshot({path:'/tmp/mz3109/demo'+width+'.jpg'});
 await page.click('#next');
 assert.notEqual(await page.innerHTML('#street'),before);
 await page.click('#reset');
 assert.equal(await page.innerHTML('#street'),before);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.images].every(i=>i.naturalWidth>0)));
 }
}finally{await browser.close()}
