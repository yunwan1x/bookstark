const info=()=>page.evaluate(()=>transport.get());
const airport=async()=>{await search('骆岗机场 T2 候机大厅');await act('.place-result button');await tick(4);console.log('airport search',await info());};
const use=()=>touch?act('#touch-ride'):press('f');
const air=async (key,index)=>{if(touch)await act('[data-air="'+key+'"]');else await press(index);await tick(3);};
const go=key=>page.evaluate(key=>drive.goto(key),key);
const show=async name=>{if(process.env.NO_SHOTS)return;await tick(2,true);await shot(name);};
const hold=async (key,count,selector)=>{
 if(!touch){await page.keyboard.down(key);await tick(count);await page.keyboard.up(key);return;}
 const box=await page.locator(selector??'#touch-stick').boundingBox();assert.ok(box,selector);
 const p={x:box.x+box.width*.5,y:box.y+box.height*.5,id:1};
 const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 await send('touchStart',p);if(!selector)await send('touchMove',{...p,y:p.y-box.height*.4});
 await tick(count);await send('touchEnd');await tick(1);
};
// The map navigation check can leave a stationary car selected.
if((await page.evaluate(()=>drive.status())).mode==='car'){
 await go('mall');await use();await tick(4);
}
await go('metro');console.log('surface',await info());await show('station-entrance');await hold('w',30);console.log('walk',await info());
assert.ok((await info()).lift);await show('metro-escalator');await tick(574);console.log('concourse',await info());
assert.ok((await info()).inside&&!(await info()).lift);await use();await tick(574);console.log('returned',await info());assert.ok(!(await info()).inside);
await go('oldMetro-dadongmen-B');await tick(3);await use();await tick(574);console.log('metro F',await info());assert.ok((await info()).inside);
await go('luogangTerminal');await tick(3);console.log('outside',await info());await show('departures');await hold('w',108);await tick(3);console.log('entry',await info());
assert.equal((await info()).stage,'terminal');
await air('lounge','1');console.log('lounge',await info());assert.equal((await info()).stage,'lounge');await show('lounge');
await use();await tick(2);assert.equal((await info()).stage,'jetbridge');
await air('passenger','2');console.log('passenger',await info());assert.equal((await info()).stage,'passenger');
await tick(625);console.log('in flight',await info());assert.ok((await info()).alt>5);
await act('.flight-exit');await tick(3);
await air('pilot','3');console.log('pilot',await info());assert.equal((await info()).stage,'pilot');
if(!touch)await hold('b',2);else await act('.airport-flight-panel button:has-text("停机刹车")');
await hold('w',79,'.airport-flight-panel button:has-text("油门＋")');console.log('accelerating',await info());
await hold('ArrowDown',510,'.airport-flight-panel button:has-text("抬头")');console.log('airborne',await info());assert.ok((await info()).alt>5);await show('pilot');
await act('.flight-exit');await tick(2);
await go('mall');await airport();assert.equal((await info()).stage,'departures');
await go('mall');await tick(3);
const report=await page.evaluate(()=>transport.audit());console.log('Metro access',report);
assert.equal(report.total,94);assert.deepEqual(report.failed,[]);assert.deepEqual(errors,[]);
console.log('Airport and metro OK');
