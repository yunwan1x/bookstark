const use=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(3)};
const check=async(kind)=>{
 const current=()=>page.evaluate(()=>streetCamera());
 const start=await current();
 console.log(kind,start);assert.ok(start[kind]);
 for(let i=0;i<2;i++){
  if(touch)await act('#touch-view');else await press('v');
  await tick(20);
  const next=await current();
  console.log(kind,next.label,next.dist);
  assert.equal(next.first,i?start.first:!start.first);
  assert.ok(next[kind]);
  if(kind==='bike')assert.equal(next.first,next.dist<.1);
  if(kind==='bus'&&!next.first)assert.ok(next.dist>5);
 }
};
await page.evaluate(()=>drive.goto('dailyBus0'));await tick(2);await use();
if(!await page.evaluate(()=>streetCamera().bus)){await tick(65);await use()}
await check('bus');await use();
for(const electric of [true,false]){
 await page.evaluate(e=>drive.mount(e),electric);
 await tick(2);await check('bike');await use();
}
assert.deepEqual(errors,[]);
