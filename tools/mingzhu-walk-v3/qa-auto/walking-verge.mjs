assert.equal((await page.evaluate(()=>drive.status())).mode,'foot');
const manual=async run=>{
 const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 if(touch){
  const box=await page.locator('#touch-stick').boundingBox(),pace=await page.locator('#touch-pace').boundingBox();
  const p={x:box.x+box.width/2,y:box.y+box.height/2,id:1},push={...p,y:p.y-45};
  await send('touchStart',p);await send('touchMove',push);
  if(run)await send('touchStart',push,{x:pace.x+20,y:pace.y+20,id:2});
  await page.waitForFunction(on=>qa.state().stick[0]>.8&&qa.state().running===on,run);
 }else{
  if(run)await page.keyboard.down('Shift');
  await page.keyboard.down('w');
 }
 try{return await page.evaluate(run=>walkBedTest.cross(run),run);}
 finally{
  if(touch)await send('touchEnd');
  else{await page.keyboard.up('w');if(run)await page.keyboard.up('Shift');}
 }
};
// Begin on a divided street independently of any preceding visit or test.
await page.evaluate(()=>{drive.goto('metro');window.qa.tick(7);});
for(const kind of ['verge','median']){
 const site=await page.evaluate(k=>walkBedTest.prepare(k),kind);
 console.log('section',JSON.stringify(site));
 const walk=await manual(false);
 console.log('walk',JSON.stringify(walk));
 assert.ok(walk.progress>site.reach-.3&&walk.wasInside&&walk.side<.05&&!walk.active);
 assert.ok(walk.inside>0&&walk.inside<walk.before*.85&&walk.after>walk.before*.9);
 if(touch)await act('#touch-view');else await press('v');
 await page.evaluate(()=>walkBedTest.start(walkBedTest.part.reach,true));
 const run=await manual(true);
 console.log('sprint',JSON.stringify(run));
 assert.notEqual(run.first,walk.first);
 assert.ok(run.progress>site.reach-.3&&run.wasInside&&run.side<.05&&!run.active);
 assert.ok(run.before>walk.before*1.6&&run.inside>0&&run.inside<run.before*.90&&run.after>run.before*.88);
 await page.evaluate(()=>walkBedTest.start(0));
 const exit=await manual(false);
 console.log('from inside',JSON.stringify(exit));
 assert.ok(exit.progress>site.reach-.3&&exit.wasInside&&exit.after>walk.before*.9);
 const auto=await page.evaluate(()=>{walkBedTest.start();return walkBedTest.cross(false,true)});
 console.log('automatic',JSON.stringify(auto));
 assert.ok(!auto.active&&Math.abs(auto.progress-site.reach)<.25);
 if(auto.wasInside)assert.ok(auto.through&&auto.inside>0&&auto.inside<3);
 else assert.ok(auto.side>.5);
}
assert.deepEqual(errors,[]);
