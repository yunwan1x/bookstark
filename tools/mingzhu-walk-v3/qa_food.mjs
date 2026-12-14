import assert from 'node:assert/strict';

export async function reviewFood({page,cdp,step,snap,touch,errors,chooseFrontage}){
  const state=()=>page.evaluate(()=>testWorld.mealQA());
  const menu=page.locator('#meal-menu'),t0=Date.UTC(2026,11,11,4);
  const shot=name=>snap((touch?'手机-':'')+name);
  const time=async(delta)=>{await page.clock.setFixedTime(new Date(t0+delta));await step(2);};
  const tap=locator=>touch?locator.tap():locator.click();
  const use=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
  async function hold(key,frames){
    if(touch){
      const box=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();assert.ok(box,key);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    }else{
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
    }
  }
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const wallet=async amount=>page.evaluate(value=>testWorld.tradeWallet(value),amount);
  await time(0);
  await page.evaluate(()=>{testWorld.tradeClock(733);testWorld.step(3);});
  const slots=(await state()).places,chosen=slots.find(row=>row[2]===0);
  assert.equal(chosen?.[1],'肯德基');assert.ok(slots.some(row=>row[1]==='老乡鸡')&&slots.some(row=>row[1]==='麦当劳'));
  await go(chosen[0]);await use();
  assert.equal((await state()).inside,chosen[0].slice(6));
  await hold('KeyW',51);await hold('KeyA',10);
  let s=await state();
  assert.match(s.prompt,/查看餐牌/,JSON.stringify(s));
  await shot('01-门店收银台');
  await use();assert.ok(await menu.isVisible());
  const order=menu.getByRole('button',{name:/^点鸡腿堡/});
  assert.ok(await order.isDisabled());
  await tap(menu.getByRole('button',{name:'关闭'}));
  assert.equal((await state()).cash,0);
  await wallet(73);
  await use();
  assert.equal(await menu.getByRole('button',{name:'堂食'}).getAttribute('aria-pressed'),'true');
  await shot('02-点餐');
  await tap(order);await step(2);
  s=await state();assert.equal(s.cash,52);assert.equal(s.orders.length,1);assert.equal(s.orders[0].at,t0);
  await use();assert.equal((await state()).cash,52);assert.equal((await state()).orders.length,1);

  await hold('KeyD',10);await hold('KeyS',50);await use();
  assert.equal((await state()).inside,undefined);
  await page.evaluate(()=>testWorld.restoreWallet());
  await go(chosen[0]);await use();await hold('KeyW',51);await hold('KeyD',10);
  assert.match((await state()).prompt,/查看取餐号/);
  await use();assert.equal((await state()).orders[0].served,false);
  await time(9000);
  assert.match((await state()).prompt,/取餐 001/);
  await shot('03-叫号屏');
  await use();s=await state();assert.equal(s.orders[0].served,true);assert.equal(s.cash,52);
  await hold('KeyS',7);assert.equal((await state()).prompt,'入座');
  await use();assert.equal((await state()).dining.sitting,true);
  await use();assert.equal((await state()).dining.eating,true);await shot('05-入座用餐');
  await time(14000);
  s=await state();
  assert.ok(s.dining.sitting&&!s.dining.eating);assert.equal(s.orders.length,0);assert.equal(s.receipts[0].menu,0);
  await hold('KeyW',2);assert.equal((await state()).dining.sitting,false);
  console.log('Closed and reopened storefront with pending order, collected and dined.',{cash:s.cash,receipts:s.receipts.length});

  await go('visit-luogangTerminalDoor');await use();assert.equal((await state()).inside,'visit-luogangTerminalDoor');
  await page.evaluate(()=>testWorld.cafePose(37.21,14.14,Math.PI));
  await use();assert.ok(await menu.isVisible());assert.equal(await menu.getByRole('button',{name:'堂食'}).count(),0);
  await tap(menu.getByRole('button',{name:/^点芝士三明治/}));await step(2);
  assert.equal((await state()).cash,34);
  await time(22000);
  await page.evaluate(()=>testWorld.cafePose(39.62,14.14,Math.PI));
  assert.match((await state()).prompt,/取餐 002/);
  await use();
  await page.evaluate(()=>testWorld.cafePose(0,20.15,0));await use();
  s=await state();assert.equal(s.orders.length,0);assert.ok(s.bag);assert.equal(s.receipts[0].mode,'pack');
  if(touch){await page.locator('#menu-toggle').tap();await page.locator('#dispatch-btn').tap();}
  else await page.keyboard.press('KeyJ');
  await tap(page.locator('#dispatch-meal-receipts summary'));
  const receiptList=page.locator('#dispatch-meal-records');
  assert.match(await receiptList.innerText(),/航站楼咖啡 · 芝士三明治.*\n.*已打包/s);
  assert.match(await receiptList.innerText(),/肯德基 · 鸡腿堡.*\n.*堂食/s);
  await shot('04-餐饮小票');assert.deepEqual([...errors],[]);
  console.log('Storefront and airport purchases, takeaway bag and wallet records passed.',{touch});
}
