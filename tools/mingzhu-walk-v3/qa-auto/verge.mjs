if((await page.evaluate(()=>drive.status())).mode!=='car'){
 if(touch)await act('#touch-ride');else await press('f');
 await tick(3);
}
assert.equal((await page.evaluate(()=>drive.status())).mode,'car');
const test=await page.evaluate(()=>vergeTest.prepare());
console.log('verge',test);
const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
if(touch){
 const box=await page.locator('#touch-stick').boundingBox();
 const p={x:box.x+box.width/2,y:box.y+box.height/2,id:8};
 await send('touchStart',p);await send('touchMove',{...p,y:p.y-52});
 await page.waitForFunction(()=>qa.state().stick[0]>.35);
}else await page.keyboard.down('w');
let crossing;
try{crossing=await page.evaluate(()=>vergeTest.advance());}
finally{if(touch)await send('touchEnd');else await page.keyboard.up('w');}
console.log('manual',JSON.stringify(crossing));
assert.ok(!crossing.auto&&crossing.progress>3.7&&crossing.bob>.005&&crossing.types.includes(40));
assert.ok(crossing.after<crossing.peak*.94);
assert.match(crossing.sample,/灌木/);
const passing=await page.evaluate(()=>vergeTest.passing());
console.log('rider clearance',JSON.stringify(passing));
assert.ok(passing.before&&!passing.after&&passing.shift>.5&&passing.returned);
assert.deepEqual(errors,[]);
