const tap=s=>touch?page.locator(s).first().tap():page.locator(s).first().click();
const use=async()=>{if(touch){await page.waitForTimeout(400);await tap('#touch-ride');await page.waitForTimeout(120);}else await press('f');await tick(2)};
const info=()=>page.evaluate(()=>houses.state());
await page.waitForFunction(()=>houses.count()>20000,null,{timeout:7000});
await page.evaluate(()=>drive.goto('mall'));await tick(3);
console.log('room types',await page.evaluate(()=>houses.check()));
const dest=await page.evaluate(()=>houses.common());console.log('dest',dest);
if(touch){await tap('#map-toggle');await tap('#drive-open');}else await press('l');
await tap('[data-mode=blocks]');await page.fill('#drive-search',dest.name);
await tap('#drive-list [data-key="'+dest.key+'"]');await shot('house-map');
await tap('#drive-go');await tick(14,true);console.log('outside',await info());await shot('house-door');
assert.match((await info()).choice,/进入/);await use();await tick(2,true);console.log('inside',await info());await shot('house-room');
assert.equal((await info()).room,dest.name);
await page.keyboard.down('w');
for(let j=0;j<110;j++){await tick(1);if((await info()).action==='乘电梯')break;}
await page.keyboard.up('w');console.log('lift',await info());assert.equal((await info()).action,'乘电梯');
await use();await tap('.city-lift button[data-floor="2"]');await tick(2,true);await shot('house-upstairs');assert.match((await info()).in,/2F/);
await use();await tap('.city-lift button[data-floor="1"]');await tick(3);
await page.keyboard.down('w');
for(let j=0;j<110;j++){await tick(1);if((await info()).action==='返回街道')break;}
await page.keyboard.up('w');console.log('exiting',await info());await use();await tick(2);console.log('returned',await info());assert.ok(!(await info()).in);
await page.evaluate(()=>drive.goto('metro'));await tick(3);await use();await tick(55,true);await shot('station-art');console.log('metro',await state());
assert.deepEqual(errors,[]);console.log('buildings OK');
