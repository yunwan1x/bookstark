import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1210,height:860}}),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,150))});
 await page.goto(new URL('map-3.103.html',import.meta.url).href);
 await page.waitForFunction(()=>tiles.length>100&&img.complete,null,{timeout:12000});
 console.log('layers',await page.evaluate(()=>tiles.length));
 for(const key of ['fly','train','river','zoomAll','compare','compare','zoomSample','plus','minus'])await page.click('#'+key);
 await page.screenshot({path:'/tmp/mz3103/map.jpg',quality:78});
 assert.deepEqual(errors,[]);
 console.log('map OK');
}finally{await browser.close()}
