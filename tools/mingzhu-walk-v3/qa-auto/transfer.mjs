const tap=selector=>touch?page.locator(selector).first().tap():page.locator(selector).first().click();
const read=()=>page.evaluate(()=>cityCheck.progress());
async function selectToy(){
 if(touch){await tap('#map-toggle');await tap('#drive-open');}else await press('l');
 await page.waitForFunction(()=>document.querySelector('#drive-count')?.textContent.includes('可自驾'));
 await tap('#drive-search');await page.fill('#drive-search','绿光派对');
 await tap('#drive-list [data-key="greenParty"]');
 await page.waitForTimeout(250);
 const fits=await page.locator('#drive-transfer').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1);
 assert.ok(fits);
 console.log('选点',await page.locator('#drive-choice').innerText());await shot((await read()).location?.inHome?'transfer-home':'transfer');
}
await tick(3);
await selectToy();
await tap('#drive-transfer');
console.log('start',JSON.stringify(await read()));
const result=await page.evaluate(()=>cityCheck.follow(4400));console.log('车库',JSON.stringify(result));
if(result.end.active) console.log('block',await page.evaluate(()=>cityCheck.inspect()));
await tick(2,true);await shot('transfer-end');
await page.evaluate(()=>drive.goto('greenHome'));
await tick(3);console.log('家',JSON.stringify(await read()));
await selectToy();
await tap('#drive-start');await tick(190);
console.log('下楼',JSON.stringify(await read()));
await page.evaluate(()=>window.qa.tick(55));
console.log('出门',JSON.stringify(await read()));
assert.equal(result.end.mall,true);assert.match(result.end.ride,/绿光/);assert.ok(result.end.garage?.ticket);
assert.equal((await read()).active,true);assert.deepEqual(errors,[]);
