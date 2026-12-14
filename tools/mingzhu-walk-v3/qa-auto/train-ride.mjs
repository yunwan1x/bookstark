const use=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(4);};
const open=async()=>{if(touch)await act('#metro-open');else await press('n');await page.waitForSelector('#metro-board[open]');};
const get=()=>page.evaluate(()=>platformTest.get());
await page.evaluate(()=>drive.goto('swanA'));await tick(3);await use();await use();
await open();await page.fill('#metro-search','明珠广场');await act('#metro-stops button');
await act('#metro-close');await tick(3);
for(const dest of ['图书馆','繁华大道','明珠广场']){
 let leg=await page.evaluate(()=>platformTest.leg());
 console.log('next',leg);assert.equal(leg.to,dest);
 if((await get()).line!=leg.line){
  const transfer=await page.evaluate(()=>platformTest.position('transfer'));console.log('transfer',transfer);
  assert.ok(transfer.signal.transfer);await use();
 }
 assert.equal(String((await get()).line),leg.line);
 await page.evaluate(d=>platformTest.position(d),leg.direction);
 const ready=await page.evaluate(d=>platformTest.wait(d),leg.direction);
 console.log('boarding',ready);assert.equal(ready.signal.board,leg.direction);
 await use();assert.ok((await get()).aboard);
 const arrived=await page.evaluate(name=>platformTest.wait(0,name),dest);
 console.log('arrival',arrived);assert.equal(arrived.name,dest);assert.ok(arrived.signal.leave);
 await use();assert.ok(!(await get()).aboard);
}
await open();await act('#metro-exits button[data-exit="metroA"]');await tick(3);
const hall=await page.evaluate(()=>platformTest.position('hall'));console.log('exit',hall);
assert.equal(hall.exit,'metroA');
await use();await use();const end=await page.evaluate(()=>transport.get());
assert.equal(end.id,'metroA');assert.ok(!end.inside&&!end.lift);assert.deepEqual(errors,[]);
console.log('Rail trip OK',device);
