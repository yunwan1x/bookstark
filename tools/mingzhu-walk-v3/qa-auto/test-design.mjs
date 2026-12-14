import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({args:['--no-sandbox']});
try{
for(const [name,width,height] of [['touch',400,816],['desk',1200,730],['wide',844,390]]){
 const p=await b.newPage({viewport:{width,height},hasTouch:name!=='desk',isMobile:name!=='desk'});
 p.setDefaultTimeout(3500);
 p.on('pageerror',e=>console.log('error',e.message.slice(0,160)));
 await p.goto(new URL('map-design.html',import.meta.url).href);
 const act=s=>name==='desk'?p.locator(s).first().click():p.locator(s).first().tap();
 const shot=async tag=>{await p.waitForTimeout(120);await p.screenshot({path:'qa-auto/design-'+name+'-'+tag+'.png'})};
 await p.waitForSelector('#drive-map[open]');await shot('map');
 await act('#drive-search');await p.fill('#drive-search','合肥南站');await shot('results');
 await act('[data-key="southNorthSquare"]');await shot('route');console.log(name,await p.innerText('#drive-stats'));
 await act('#drive-layer');await p.waitForTimeout(440);await shot('satellite');
 await act('#drive-guide');assert.ok(await p.isVisible('#demo'));
 await p.close();
}
}finally{await b.close()}
