const out='../mingzhu-visual-31250/'+version+'-'+device+'-quality';
// Drive the warm-up ticks before requesting a multisampled framebuffer.
page.setDefaultTimeout(240000);
if(!touch)await page.setViewportSize({width:860,height:532});
const report={};
const quality=()=>page.locator('#quality').evaluate(el=>el.click());
const sample=async name=>{
 await tick(1,true);
 const r=await page.evaluate(()=>finishProbe.resolve());
 console.log(name,JSON.stringify(r));report[name]=r;
 writeFileSync(out+'.json',JSON.stringify(report,null,2));
 assert.equal(r.error,0);assert.deepEqual(r.center,[0,0]);assert.ok(r.restored);
 return r;
};
await page.evaluate(()=>drive.goto('mall'));
await tick(150);
assert.equal((await sample('adaptive')).active,false);
await quality();
const rest=async label=>{
 let stationary;
 for(let i=0;i<9;i++){
  stationary=await sample(label+i);
  if(stationary.blend)break;
 }
 assert.equal(stationary.blend,.5);
 await page.screenshot({path:out+'-'+label+'.jpg',quality:92});
};
await rest('walk');
await page.keyboard.down('w');
assert.equal((await sample('walking')).blend,0);
await page.keyboard.up('w');await quality();
await page.evaluate(()=>drive.goto('mall'));await tick(3);
if((await page.evaluate(()=>drive.status())).mode!=='car')await press('f');
await tick(5);assert.equal((await page.evaluate(()=>drive.status())).mode,'car');
await page.evaluate(()=>outerCheck.place(['习友路',-11553.3,-4639,-11388.8,-4634.3]));
await tick(170);await quality();
await rest('car');
await page.keyboard.down('w');assert.equal((await sample('accelerate')).blend,0);
await tick(5);const moving=await sample('moving');
assert.ok(Math.abs(moving.speed)>.025);assert.equal(moving.blend,0);
await page.keyboard.up('w');await page.screenshot({path:out+'-moving.jpg',quality:92});
await press('v');await tick(2);assert.equal((await sample('cabin')).active,false);
await press('v');await tick(2);assert.equal((await sample('exterior')).blend,0);
await quality();assert.equal((await sample('released')).active,false);
assert.deepEqual(errors,[]);console.log('FINISH QUALITY OK',device);
