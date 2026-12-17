import assert from 'node:assert/strict';
import {readCareer,transact} from '../src/gameplay/city-contracts.js';
import {streetGoods} from '../src/commerce/city-commerce.js';
import {initialiseLife,sampleLife} from '../src/commerce/shop-life.js';

function countersCloseInOrder(){
  const shop={theme:{category:'books'},width:4,portalWidth:1.8,doorWidth:1.45,
    doorSide:0,seed:83,access:1.4};
  initialiseLife(shop);
  const route=shop.visits[0].route,visit=route.stages.find(x=>x.phase==='visit');
  const t=visit.start-route.offset+.14;
  sampleLife(shop,t,.05,0,1199.97);
  assert.equal(shop.visits[0].value.phase,'visit');
  assert.ok(shop.visits[0].value.visible);
  sampleLife(shop,t+.05,.05,1,1200);
  assert.ok(shop.visits[0].leaving&&shop.visits[0].value.visible);
  let wasLeaving=false;
  for(let i=2;i<=1000;i++){
    sampleLife(shop,t+i*.05,.05,i>100?2:1,1200+i*.135);
    const p=shop.visits[0].value;
    if(p.phase==='leave'&&p.visible)wasLeaving=true;
    if(wasLeaving)assert.ok(p.phase!=='enter'||!p.visible);
  }
  assert.ok(wasLeaving&&shop.shutter>.99);
}

export async function reviewCommerce({page,step,snap,touch,errors,chooseFrontage}){
  countersCloseInOrder();
  const base=readCareer('{"cash":18,"rides":3}');
  assert.equal(transact(base,{kind:'market-buy',product:6}).cash,13);
  assert.equal(transact(base,{kind:'market-buy',product:'6'}),null);
  assert.equal(transact(base,{kind:'market-buy',product:streetGoods.length}),null);
  const summary=await page.evaluate(()=>testWorld.tradeSummary());
  console.log('Shop and vendor schedules',JSON.stringify(summary));
  assert.ok(summary.shops>650&&summary.stalls>110&&summary.hours&&summary.book&&summary.nightMarket);
  assert.ok(summary.times[1][0]>summary.times[3][0]+320&&summary.times[2][1]>summary.times[3][1]);

  const state=id=>page.evaluate(id=>testWorld.tradeState(id),id);
  const clock=async minute=>{await page.evaluate(t=>testWorld.tradeClock(t),minute);await step(5);};
  const go=async key=>{await chooseFrontage(page,key);await page.evaluate(k=>testWorld.tradeLook(k),key);};
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(2);
  };
  const record=name=>snap((touch?'mobile-':'')+name);
  const toast=()=>page.locator('#game-toast').innerText();
  await page.evaluate(()=>testWorld.tradeWallet(13));
  await clock(427);await go('marketCart0');
  const breakfast=await state(0);
  assert.match(breakfast.clock,/^07:/);
  assert.match(breakfast.action,/看摊.*煎饼/);assert.equal(breakfast.hood,false);
  if(!touch)await record('01-breakfast-stall');
  await use();assert.equal((await state(0)).wallet.cash,13);
  assert.match((await state(0)).action,/购买鸡蛋煎饼/);
  await use();const bought=await state(0);
  assert.deepEqual(bought.wallet,{cash:5,stamps:1,rides:2,orders:1});
  assert.equal(bought.saved.cash,5);assert.equal(bought.saved.marketStamps,1);assert.ok(bought.bag);
  await use();await use();assert.equal((await state(0)).wallet.cash,5);
  assert.match(await toast(),/余额不足/);

  await clock(1415);
  const closed=await state(0);
  assert.equal(closed.phase,2);assert.equal(closed.hood,true);assert.equal(closed.bulb,false);assert.equal(closed.prices,false);
  await use();assert.match(await toast(),/游戏营业时间.*06:00/);
  assert.equal((await state(0)).wallet.cash,5);
  if(!touch)await record('02-closed-stall');
  await clock(18);await go('marketCart93');await step(34);
  const grill=await state(93);
  assert.equal(grill.phase,0);assert.equal(grill.hood,false);
  assert.ok(grill.bulb&&grill.emitting,JSON.stringify(grill));
  await record('03-night-market');
  await use();await use();
  assert.deepEqual((await state(93)).wallet,{cash:0,stamps:65,rides:2,orders:1});
  if(touch){
    await page.locator('#menu-toggle').tap();await page.locator('#dispatch-btn').tap();
  }else await page.keyboard.press('KeyJ');
  assert.equal(await page.locator('#dispatch-receipts').innerText(),'街市小票 2/'+streetGoods.length);
  if(touch)await page.locator('#dispatch-receipts').tap();else await page.locator('#dispatch-receipts').click();
  assert.equal(await page.locator('#dispatch-receipt-items li').count(),streetGoods.length);
  assert.equal(await page.locator('#dispatch-receipt-items li[data-bought="yes"]').count(),2);
  assert.match(await page.locator('#dispatch-receipt-items li').filter({hasText:'蔬菜烤串'}).textContent(),
    /已购 · 蔬菜烤串.*次日/);
  await record('04-receipts');
  await page.locator('#dispatch-close').click();

  const book='visit-'+summary.book;
  await go(book);const shutter=await state();
  assert.ok(shutter.shutter>.99&&shutter.patrons===0,JSON.stringify(shutter));
  await use();assert.equal((await state()).inside,'');assert.match(await toast(),/已打烊/);
  if(!touch)await record('05-shuttered-shop');
  await clock(740);
  const open=await state();
  assert.ok(open.shutter<.02,JSON.stringify(open));
  assert.match(open.action,/进入/);
  if(!touch)await record('06-open-shop');
  await use();assert.equal((await state()).inside,summary.book);await use();
  assert.equal((await state()).inside,'');

  if(!touch){
    const traffic=await page.evaluate(()=>testWorld.tradeTraffic());
    console.log('Regional traffic day to night',JSON.stringify(traffic));
    assert.ok(traffic?.nearBefore&&traffic.nearAfter&&traffic.visible&&traffic.after<traffic.before*.76,JSON.stringify(traffic));
  }
  assert.deepEqual([...errors],[]);
}
