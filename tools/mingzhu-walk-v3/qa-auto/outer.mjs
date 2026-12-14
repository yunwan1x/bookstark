const areas=[["满宠路",-10094,-16038.1,-10137.7,-15876.7,"rim-1510440056-6846"],["蒙城北路",4108.2,-14432.2,3944.8,-14770.5,"rim-305824522-576"],["观鱼台路",11669,-11021.8,11943.3,-11017.2,"rim-820105051-3066"],["长春街",14192,-2754.4,13800.8,-2542.8,"rim-526597720-2382"],["宿松路",2226.8,7800,2033.7,8070.6,"rim-1056802836-4092"],["汤口路",-11381.7,5093.5,-11381.8,4811.5,"rim-1181068171-4723"],["习友路",-11553.3,-4639,-11388.8,-4634.3,"rim-1242498646-5103"],["板桥河沿河路",6002.6,-11768.7,5941.2,-11969.5,"rim-378675077-1149"]];
await tick(4);
if((await page.evaluate(()=>drive.status())).mode!=='car'){
 if(touch)await act('#touch-ride');else await press('f');
 await tick(4);
}
assert.equal((await page.evaluate(()=>drive.status())).mode,'car');
const results=[];
for(const [i,row] of areas.entries()){
 const p=await page.evaluate(row=>outerCheck.place(row),row);
 console.log('placed',row[0],JSON.stringify(p));assert.ok(p.inside&&p.stream.live>0);
 if([1,4,6].includes(i))await shot('outer-'+i);
 if(i===0){
  if(touch){
   const box=await page.locator('#touch-stick').boundingBox(),p={x:box.x+box.width/2,y:box.y+box.height/2,id:3};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,y:p.y-46}]});
  }else await page.keyboard.down('w');
  await tick(55);
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.keyboard.up('w');
  const q=await state();console.log('manual',distance(p,q));assert.ok(distance(p,q)>3);
  await page.evaluate(row=>outerCheck.place(row),row);
 }
 const r=await page.evaluate(row=>outerCheck.go(row),row);
 console.log('automatic',JSON.stringify(r));results.push(r);
}
assert.deepEqual(errors,[]);assert.ok(results.every(r=>r[1]&&!r[2]&&r[3]<9));
console.log('OK',device);
