await page.waitForFunction(()=>houses.count()>20000);
const kinds=await page.evaluate(()=>venueQA.list());
assert.equal(kinds.length,30);
if(!touch){
 for(const t of kinds){
  try {
   const marks=await page.evaluate(k=>venueQA.test(k),t);
   console.log('visit',t,JSON.stringify(marks));
   assert.ok(marks.every(Boolean)&&marks[1]==='前往楼层与房间'&&marks[3].startsWith('返回'));
   const target={metro:'mingzhuD1Walk',rail:'visit-southRailNorthDoor',coach:'visit-southRailSouthDoor',bus:'mallGateOne',airport:'visit-luogangTerminalDoor'};
   assert.equal(marks.at(-1),target[t]??'返回街道');
  }
  catch(err){console.log(t,String(err).slice(0,260));throw err;}
 }
}
const tap=s=>touch?page.locator(s).first().tap({timeout:8500}):page.locator(s).first().click({timeout:8500});
await page.evaluate(()=>drive.goto('mall'));await tick(3);
if(touch){await tap('#map-toggle');await tap('#drive-open');}else await press('l');
await tap('[data-mode=venues]');await tick(3,true);await shot('venue-index');
console.log('rows',await page.textContent('#drive-count'));
await tap('[data-venue="cinema"]');await tap('#drive-list button[data-key^="block-"]');
await tap('#drive-go');await tick(12,true);await shot('venue-out');
console.log('door',await page.evaluate(()=>houses.state()));
if(touch)await tap('#touch-ride');else await press('f');await tick(5,true);
const cinema=await page.evaluate(()=>houses.state());console.log('cinema',cinema);assert.ok(cinema.in.startsWith('电影院'));await shot('venue-cinema');
for(const id of ['science','rail','aquarium','museum','pool','dealer']){
 await page.evaluate(k=>venueQA.enter(k),id);
 await tick(2,true);await shot('venue-'+id);
}
assert.deepEqual(errors,[]);
