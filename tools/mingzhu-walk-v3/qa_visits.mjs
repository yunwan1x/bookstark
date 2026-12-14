import assert from 'node:assert/strict';
export async function reviewVisits({page,step,snap,touch,chooseFrontage,errors}){
 const info=await page.evaluate(()=>testWorld.visits());console.log('Street inventory',JSON.stringify(info));
 const state=()=>page.evaluate(()=>testWorld.indoors());
 const go=async key=>{await chooseFrontage(page,key);await step(2);};
 const interact=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
 const declared=await page.evaluate(async()=>{
  const {venues}=await import('./venue-room.js');
  return venues.map(([key,name])=>['visit-'+key,name]);
 });
 assert.deepEqual(info.venues,declared);
 assert.ok(info.shops>650);assert.equal(info.examples.length,10);assert.ok(info.stalls>100&&info.signs>1500&&info.types.every(p=>p[1]>0));
 const themes=await page.evaluate(async()=>(await import('./shop-layout.js')).SHOP_THEMES.length);
 const doors=await page.evaluate(()=>testWorld.checkDoorLocations());console.log('Doors',JSON.stringify(doors));
 assert.deepEqual(doors.themes,Array.from({length:themes},(_,i)=>i));assert.deepEqual(doors.fail,[]);
 const access=await page.evaluate(()=>testWorld.streetAccess());console.log('Access audit',JSON.stringify(access));assert.equal(access.menuStalls,info.markets.length);assert.ok(access.closest>3,JSON.stringify(access));assert.deepEqual(access.blockedStalls,[]);
 if(!touch){
  const locations=[...info.venues,...info.examples],failed=[];
  for(let i=0;i<locations.length;i+=4)failed.push(...await page.evaluate(p=>testWorld.roomTours(p),locations.slice(i,i+4)));
  assert.deepEqual(failed,[]);console.log('Walked in, explored and returned on foot at',locations.length,'entrances');
  for(const [key,title] of [['visit-aquarium','海洋馆'],['visit-shushanMuseum','器物展'],['visit-campusLibrary','图书馆'],['visit-poolSouthAccess','游泳馆'],[info.examples[0][0],'沿街餐馆']]){
   await go(key);await interact();assert.ok((await state()).inside);await page.keyboard.down('KeyW');await step(16);await page.keyboard.up('KeyW');
   if(key==='visit-aquarium')await page.evaluate(()=>testWorld.visitLook(-2.37,-.04));await step(1);await snap(title);
  }
  for(const [key,title] of [[info.markets[0],'正大广场街头摊位'],[info.markets[1],'万象城街头摊位'],[info.markets[2],'山姆街头摊位'],['roadSignSpot0','路口预告牌'],['roadSignSpot2','学校警示牌']]){
   await go(key);await page.evaluate(k=>testWorld.visitLook(0,k.startsWith('road')?.24:-.07),key);await step(3);
   if(key.startsWith('market')){assert.match((await state()).action,/看摊/);await interact();assert.equal((await state()).inside,false);}
   await snap(title);
  }
 }else{
  await page.locator('#menu-toggle').tap();await page.locator('#place-search').fill('合肥海洋世界 · 步行入口');
  await page.locator('#place-matches button').first().tap();await step(2);assert.match((await state()).action,/海洋世界/);
  await interact();assert.match((await state()).mode,/海洋/);await snap('手机海洋馆');await interact();assert.equal((await state()).inside,false);
  await go(info.markets[0]);await interact();await snap('手机街头摊位');
 }
 if(themes>43){
  const shops=await page.evaluate(()=>testWorld.districtShops());
  const leijie=shops.filter(shop=>shop.district==='leijie'),huaihe=shops.filter(shop=>shop.district==='huaihe');
  const pinned=shops.filter(shop=>shop.pin);
  console.log('District shops',JSON.stringify({leijie,huaihe:{count:huaihe.length,missing:huaihe.filter(s=>!s.door),pinned:huaihe.filter(s=>s.pin)}}));
  assert.equal(leijie.length,9);assert.equal(huaihe.length,39);assert.ok(shops.every(shop=>shop.door));
  assert.ok(leijie.every(shop=>shop.pin)&&new Set(pinned.filter(shop=>shop.district==='huaihe'&&shop.theme>=43).map(shop=>shop.theme)).size===4);
  const clock=async(t,frames=14)=>{await page.evaluate(m=>testWorld.tradeClock(m),t);await step(frames);};
  for(const [name,open,closed,tag] of [['老城读物',960,360,'淮河路'],['水阳夜食',30,810,'罍街']]){
   const shop=pinned.find(row=>row.name===name);assert.ok(shop);
   await clock(closed);await go(shop.key);
   assert.match((await state()).target,/已打烊/);await interact();assert.equal((await state()).inside,false);
   await clock(open,25);
   assert.match((await state()).target,new RegExp('进入'+name));
   await page.evaluate(()=>{testWorld.visitLook(0,-.06);document.querySelector('#game-toast').hidden=true;});await step(2);
   await snap((touch?'手机-':'')+tag+'临街门店');
   const patrons=await page.evaluate(()=>testWorld.districtPatrons());
   assert.ok(patrons?.[0][2]>.24&&patrons[0][3]<-.24&&patrons[1][2]<-.24&&patrons[1][3]>.24,JSON.stringify(patrons));
   assert.ok(patrons.every(([expected,actual,,,visible])=>expected===actual&&visible),JSON.stringify(patrons));
   await interact();assert.equal((await state()).room,name);
   await snap((touch?'手机-':'')+tag+'新店室内');
   await interact();assert.equal((await state()).inside,false);
  }
  if(!touch){
   const entrances=pinned.map(({key,name})=>[key,name]),failed=[];
   for(let i=0;i<entrances.length;i+=4)failed.push(...await page.evaluate(list=>testWorld.roomTours(list),entrances.slice(i,i+4)));
   assert.deepEqual(failed,[]);
  }
 }
 assert.deepEqual([...errors],[]);
}
