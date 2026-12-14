import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({args:['--no-sandbox']});
try{
for(const [name,width,height] of [['desk',1140,710],['touch',390,810],['wide',844,390]]){
 const p=await b.newPage({viewport:{width,height},hasTouch:name!=='desk',isMobile:name!=='desk'});
 p.setDefaultTimeout(4000);
 p.on('pageerror',e=>console.log('error',e.message.slice(0,160)));
 await p.goto(new URL('map-design.html',import.meta.url).href);
 const act=s=>name==='desk'?p.locator(s).first().click():p.locator(s).first().tap();
 const shot=async tag=>{await p.waitForTimeout(180);await p.screenshot({path:'qa-auto/metro-'+name+'-'+tag+'.png'})};
 await p.waitForSelector('#drive-map[open]');await shot('browse');
 await act('[data-mode=metro]');await shot('network');
 console.log(name,await p.textContent('#drive-count'));
 await act('[data-line="7"]');await shot('seven');
 if(name==='touch')await act('#drive-back');
 await act('#drive-list button[data-key^=fanhuaStation]');await shot('transfer');
 assert.match(await p.textContent('#drive-exits'),/3号线7号线/);
 await act('[data-exit=fanhuaStationWest]');assert.match(await p.innerText('#drive-destination'),/商场/);
 await act('[data-line="1"]');if(name==='touch')await act('#drive-back');
 await act('#drive-list button[data-key=southRailMetro]');await shot('south');
 await p.close();
}
}finally{await b.close()}
