await page.evaluate(()=>drive.goto('greenHome'));
await tick(4);
const tap=s=>touch?page.locator(s).first().tap():page.locator(s).first().click();
if(touch){await tap('#map-toggle');await tap('#drive-open');}else await press('l');
await page.waitForFunction(()=>document.querySelector('#drive-count')?.textContent.includes('可自驾'));
await page.fill('#drive-search','绿光派对');
await tap('#drive-list [data-key="greenParty"]');
console.log('from home',await page.locator('#drive-choice').innerText());
await tap('#drive-transfer');
const result=await page.evaluate(()=>{
 const jams=[],steps=[],at=()=>cityCheck.progress();
 for(let i=0;i<13200;i++){
  const v=at();
  if(steps.at(-1)?.stage!==v.stage)steps.push({i,...v});
  if(v.stage==='approach'&&i%80===0&&jams.length<4&&v.status?.match(/等待|重试|正在绕行/))jams.push([i,v.x,v.z,v.status,cityCheck.trafficJam()]);
  if(!v.stage&&!v.active)break;
  window.qa.tick(1);
 }
 return {steps,end:at(),jams};
});
console.log('home journey',JSON.stringify({steps:result.steps,end:result.end}));
if(!result.end.mall){
 console.log('queues',JSON.stringify(result.jams));
 console.log('leaders',JSON.stringify(await page.evaluate(()=>cityCheck.trafficJam())));
 console.log('terrain',await page.evaluate(()=>cityCheck.inspect()));
 console.log('extended',JSON.stringify(await page.evaluate(()=>cityCheck.follow(3000))));
}
assert.ok(result.end.mall);assert.ok(result.end.garage?.ticket);
assert.match(result.end.ride,/绿光/);assert.deepEqual(errors,[]);
