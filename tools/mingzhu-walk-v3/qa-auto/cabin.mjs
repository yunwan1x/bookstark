const read=()=>page.evaluate(()=>cabinState());
await tick(2);if(touch)await act('#touch-ride');else await press('f');
await tick(3);
console.log('on board',await read());
const toggle=()=>touch?act('#touch-view'):press('v');
await toggle();await tick(3,true);console.log('inside',await read());await shot('cockpit');
assert.ok((await read()).active);
const beam=()=>touch?page.locator('#car-beams').tap():press('n');
const report=()=>page.evaluate(()=>cityCheck.lights());
await beam();await tick(2);assert.ok((await report()).high);
await page.evaluate(()=>cityCheck.sky('rain'));await tick(35,true);
console.log('wet',await report());
assert.ok((await report()).rear.wipers);assert.ok((await report()).rear.views>=0);
if(!touch){
 await page.keyboard.down('s');await tick(11,true);await page.keyboard.up('s');
 console.log('backing',await report());
 assert.equal((await report()).rear.reverse,true);await shot('reverse');
 await page.keyboard.down('Space');await tick(20);await page.keyboard.up('Space');
}
await beam();assert.equal((await report()).high,false);
await page.evaluate(()=>cityCheck.sky('sunny'));await tick(30);
if(!touch){
 await page.keyboard.down('w');await page.keyboard.down('a');await tick(12,true);
 await page.keyboard.up('a');await page.keyboard.up('w');
 console.log('drive',await read());assert.ok((await read()).angle>.2);assert.ok((await read()).speed>0);
 await shot('turn');await page.keyboard.down('Space');await tick(20);await page.keyboard.up('Space');
 await press('c');await tick(3);console.log('switched',await read());await press('c');await tick(2);
}else{
 await page.setViewportSize({width:800,height:390});await tick(2,true);await shot('cockpit-wide');
}
await toggle();await tick(3,true);assert.ok(!(await read()).active);assert.ok((await read()).visible);
await shot('outside');console.log('exterior',await read());assert.deepEqual(errors,[]);
