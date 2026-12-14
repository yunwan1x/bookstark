const choose=async(selector)=>touch?page.locator(selector).tap({timeout:5000}):page.locator(selector).press('Enter',{timeout:5000});
const open=async()=>{
  if(!await page.locator('#carPreset').isVisible())await choose('#menu-toggle');
  await choose('#carPreset');
  await page.locator('#fleet-picker[open]').waitFor({timeout:5000});
  assert.equal(await page.locator('#fleet-picker [data-model]').count(),13);
  const clipped=await page.evaluate(()=>{
    const d=document.getElementById('fleet-picker');return [d.clientWidth<d.scrollWidth,...[...d.querySelectorAll('button')].filter(e=>e.clientWidth+1<e.scrollWidth).map(e=>e.textContent)];
  });
  console.log('overflow',clipped);
  return clipped;
};
const stateOfCar=async()=>{
  await page.waitForFunction(()=>bodyFleet.ready(),null,{timeout:8000});
  return page.evaluate(()=>rosterQA.inspect());
};
const dir='../mingzhu-fleet-31300/';
const overflow=await open();
await page.screenshot({path:dir+device+'-picker.jpg',quality:92});
if(!touch){
  await press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.model),'suv');
  await press('Escape');
}else await choose('#fleet-picker header button');
assert.equal((await stateOfCar()).form,'sedan');
await open();
await choose('[data-model=pickup]');
assert.equal((await stateOfCar()).form,'pickup');
await open();
await choose('[data-model=camper]');
assert.equal((await stateOfCar()).form,'camper');
await open();
await choose('[data-model=sedan]');
assert.equal((await stateOfCar()).form,'sedan');
if(await page.locator('#carPreset').isVisible())await choose('#menu-toggle');
if(!touch){
 await press('c');
 assert.equal((await stateOfCar()).form,'suv');
 await press('c');
 assert.equal((await stateOfCar()).form,'sport');
}
const swapped=await page.evaluate(async()=>{

  const measure=async()=>{
    for(let j=0;j<60&&!bodyFleet.ready();j++)await new Promise(r=>setTimeout(r,25));
    return rosterQA.inspect();
  };
  return await rosterQA.borrow(measure);
});
console.log('borrow',JSON.stringify(swapped));
assert.equal(swapped.borrow.form,'pickup');
assert.equal(swapped.borrow.plate,swapped.expected);
assert.equal(swapped.borrow.canopy>0,true);
assert.equal(swapped.after.form,swapped.before);
assert.deepEqual(errors,[]);
assert.deepEqual(overflow,[false]);
console.log('PICKER OK');
