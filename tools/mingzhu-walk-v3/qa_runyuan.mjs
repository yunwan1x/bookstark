import assert from 'node:assert/strict';
export async function reviewRunyuan({page,touch,step,snap,chooseFrontage,errors}){
 const inspect=()=>page.evaluate(()=>testWorld.house());
 const walk=async(...points)=>page.evaluate(points=>{for(const [x,z] of points)testWorld.houseWalk(x,z);testWorld.step(1);},points);
 const turn=async(a,p=0)=>{await page.evaluate(([a,p])=>{testWorld.turnTo(a,p);testWorld.step(1);},[a,p]);};
 const act=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
 const expect=async(prompt)=>assert.equal((await inspect()).prompt,prompt,JSON.stringify(await inspect()));
 const shot=async(name)=>snap((touch?'mobile-':'')+name);
 await chooseFrontage(page,'runyuanBlock3');await step(4);await expect('进入华地润园 3 栋');await shot('01-courtyard');await act();assert.equal((await inspect()).loc.floor,1);
 await walk([-4.21,.12],[-4.21,-2.18],[-4.21,-4.42]);
 const h=(await inspect()).loc.elevation;assert.ok(h>.68&&h<1.02);await turn(Math.PI,-.08);await shot('02-stair');
 await walk([-4.21,-6.95],[-2.86,-6.95],[-2.86,-2.13],[-2.86,0],[4.15,0]);await expect('进入 201');await act();
 assert.equal((await inspect()).loc.inHome,true);
 const area=async name=>assert.equal((await inspect()).loc.area,name);
 await area('玄关');await walk([1.98,4.45],[1.98,3.75],[1.98,2.60]);await area('小卧室');
 await turn(3.43,-.18);await shot('07-entry-bedroom');
 await walk([1.98,4.35],[1.98,5.23]);await area('储藏间');await turn(.03,-.08);await shot('08-storage');
 await walk([1.98,4.33],[4.56,4.33],[4.56,2.64]);await area('餐厅');
 await walk([4.56,2.08],[4.20,1.93],[4.20,1.18]);await area('厨房');await walk([4.20,1.93],[4.56,2.08],[4.56,4.30],[6.64,4.43]);
 await area('过道');await expect('关上次卧门');await act();await step(20);await expect('拉开次卧门');
 // Press forward against the closed screen before opening it.
 await turn(Math.PI);await page.keyboard.down('w');await step(15);await page.keyboard.up('w');
 assert.ok((await inspect()).pos[1]>3.60);
 await act();await step(20);await walk([6.64,3.05],[7.14,2.75]);await area('次卧');
 await turn(2.35,-.13);await shot('04-study');
 await walk([6.64,3.03],[6.64,4.40]);await expect('关上次卧门');await act();await step(18);
 await walk([6.66,4.63],[8.06,4.65]);await area('卫生间');
 await walk([6.65,4.64],[6.65,6.29],[7.03,7.10]);await area('主卧');await turn(2.37,-.14);await shot('15-play-corner');
 await walk([6.65,6.20],[6.65,4.72],[5.54,4.65],[5.54,6.12]);await expect('切换傍晚灯光');
 await act();assert.equal((await inspect()).loc.lamps,false);await act();
 await walk([5.23,6.62],[5.23,8.93],[4.62,9.72]);await area('南阳台');await turn(3.01,-.02);await shot('05-balcony');
 await walk([5.20,8.91],[5.22,6.61],[5.40,5.23]);await area('客厅');await turn(-.39,-.13);
 assert.match(await page.locator('#compass-dir').innerText(),/202°/);await shot('03-living');
 await walk([4.00,5.72]);await turn(1.13,.03);await shot('16-bookcase-tv');
 await walk([4.15,5.30]);await turn(.025,.05);await shot('17-sofa-laundry');
 await walk([4.63,4.32],[2.25,4.24],[.57,4.46]);await expect('返回二楼门厅');await act();
 await walk([.2,-.61],[0,-1.36]);await expect('呼叫电梯');await act();await step(140);
 assert.equal((await inspect()).loc.phase,'open');await walk([0,-3.57]);await expect('电梯选层');await act();
 const pick=async n=>{const b=page.locator('#runyuan-lift [data-floor="'+n+'"]');if(touch)await b.tap();else await b.click();await step(440);};
 await shot('06-elevator');await pick(12);assert.equal((await inspect()).loc.floor,12);await walk([0,-1.15],[4.15,0]);assert.equal((await inspect()).prompt,'');
 await walk([0,-1.20],[0,-3.56]);await act();await pick(1);await walk([0,1.63]);await expect('走出 3 栋');await act();
 assert.equal(await page.locator('#runyuan-lift').count(),0);assert.equal(await page.evaluate(()=>testWorld.state.outside),true);
 // Descending uses the same physical steps. Also exit through the normal destination selector.
 await act();await walk([0,-1.14]);await expect('呼叫电梯');assert.equal((await inspect()).loc.cabFloor,2);
 await act();await step(100);assert.equal((await inspect()).loc.cabFloor,1);assert.equal((await inspect()).loc.phase,'open');
 await turn(Math.PI,-.06);await shot('18-lobby-elevator');
 await walk([-4.21,-.60],[-4.21,-6.86],[-2.86,-6.86],[-2.86,-2.10],[-2.86,-6.86],[-4.21,-6.86],[-4.21,-2.00]);
 assert.equal((await inspect()).loc.floor,1);await chooseFrontage(page,'runyuanBooks');await step(4);assert.equal(await page.locator('#runyuan-lift').count(),0);
 assert.deepEqual([...errors],[]);console.log(touch?'Mobile':'Desktop','visited the balcony, store, kitchen, dining, living, bathroom and three bedrooms, walked stairs both directions, lift 2F → 12F → 1F, both exits; no page or asset errors');
}

export async function reviewRunyuanExpansion({page,touch,cdp,step,snap,chooseFrontage,errors,pins}){
 const inspect=()=>page.evaluate(()=>testWorld.house());
 const advance=count=>page.evaluate(count=>testWorld.houseAdvance(count),count);
 const action=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await advance(3);};
 const walk=async(...points)=>page.evaluate(points=>{for(const [x,z] of points)testWorld.houseWalk(x,z);},points);
 const turn=async(a,p=0)=>{await page.evaluate(([a,p])=>testWorld.turnTo(a,p),[a,p]);await step(1);};
 const prefix=touch?'手机-':'',capture=async name=>{
  if(process.env.MZ_QA_NO_SHOTS==='1'||process.env.MZ_QA_SHOTS&&!process.env.MZ_QA_SHOTS.split(',').includes(prefix+name))return;
  await step(1);await snap(prefix+name);
 };
 const expect=async prompt=>{const result=await inspect();assert.equal(result.prompt,prompt,JSON.stringify(result));};
 const key=touch?16:25,pin=pins.find(([n])=>n===key),numbers=[];
 if(!touch){
  for(let i=0;i<pins.length;i+=4){
   const rows=await page.evaluate(p=>testWorld.houseDoors(p),pins.slice(i,i+4));
   for(const row of rows){assert.deepEqual(row.steps,[0,.105,.21,.315],JSON.stringify(row));
    assert.ok(row.good&&row.floor===row.n&&row.outside&&row.modeledFloors>=12,JSON.stringify(row));numbers.push(row.n);}
  }
  assert.equal(numbers.length,24);console.log('Residential thresholds and returns',JSON.stringify(numbers));
 }
 await page.evaluate(pin=>{testWorld.setWeather('sunny');testWorld.houseApproach(pin);},pin);
 await step(2);await capture('01-楼栋门楼');
 if(touch){
  const box=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();assert.ok(box);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
 }else await page.keyboard.down('KeyW');
 try{assert.ok((await page.evaluate(()=>testWorld.houseClimb())).includes(.315));}
 finally{if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.keyboard.up('KeyW');}
 await expect('进入华地润园 '+key+' 栋');await action();
 assert.equal((await inspect()).loc.number,key);
 const nearby=()=>page.evaluate(()=>testWorld.houseActors());
 const early=await nearby();await advance(90);
 const later=await nearby();assert.ok(later.some(a=>a[0].includes('等候')&&a[3]==='senior'));
 assert.notDeepEqual(early.find(a=>a[0].includes('送件'))?.[1],later.find(a=>a[0].includes('送件'))?.[1]);
 await turn(1.52,-.05);await capture('02-门厅与住户');
 await walk([-4.15,.4],[-4.21,-2.13],[-4.21,-4.09]);
 await turn(2.91,.10);await capture('03-住宅楼梯');
 await walk([-4.21,-6.96],[-2.87,-6.96],[-2.87,-1.93]);assert.equal((await inspect()).loc.floor,2);
 await walk([-.30,-.50],[4.14,0]);assert.notEqual((await inspect()).prompt,'进入 201');
 await walk([-.30,-.50],[-2.87,-1.93]);
 await walk([-2.87,-6.96],[-4.21,-6.96],[-4.21,-1.99]);assert.equal((await inspect()).loc.floor,1);
 await walk([-.14,-1.34],[2.97,-1.24]);await expect('呼叫电梯');await action();await advance(34);
 await expect('走进电梯');await walk([2.97,-3.57]);await expect('电梯选层');await action();
 const floors=(await inspect()).loc.floors,panel=page.locator('#runyuan-lift');
 assert.equal(await panel.locator('[data-floor]').count(),floors);
 const pick=async n=>{
  const button=panel.locator('[data-floor="'+n+'"]');if(touch)await button.tap();else await button.click();await advance(900);
 };
 await turn(Math.PI);await panel.locator('div').first().evaluate(grid=>{grid.scrollTop=0;});await capture('04-双梯选层');await pick(floors);
 assert.deepEqual([(await inspect()).loc.floor,(await inspect()).loc.lift],[floors,'B']);
 await walk([2.97,-.82],[4.17,.0]);assert.notEqual((await inspect()).prompt,'进入 201');
 await walk([2.97,-.84],[2.97,-3.57]);await action();await pick(1);
 await walk([2.97,-.84],[0,-.64],[0,1.66]);await expect('走出 '+key+' 栋');await action();
 assert.equal(await panel.count(),0);assert.equal(await page.evaluate(()=>testWorld.state.outside),true);

 const study=await page.evaluate(()=>testWorld.studyEntry());
 assert.ok(study&&study.kind==='study'&&study.options&&study.x>498.8&&study.x<539.4&&study.hours[0]===600,JSON.stringify(study));
 const enter=async(first=false)=>{
  await page.evaluate(()=>testWorld.studyTime(1));await chooseFrontage(page,'visit-runyuanStudy');await advance(34);
  await expect('进入默墨书房');
  if(first&&await page.evaluate(()=>testWorld.studyFacade())){
   await capture('05-北海路步行入口');await chooseFrontage(page,'visit-runyuanStudy');await advance(5);
  }
  await action();assert.equal((await inspect()).loc.floor,1);
 };
 const up=async(first=false)=>{
  await walk([-18.13,2.33],[-18.13,-.77]);
  if(first){await turn(2.31,.18);await capture('06-荷花水墨楼梯');}
  await walk([-18.13,-3.74],[-15.39,-3.74],[-15.39,2.32]);assert.equal((await inspect()).loc.floor,2);
  await walk([-18.13,2.34],[-18.13,-3.74],[-15.39,-3.74],[-15.39,2.32]);assert.equal((await inspect()).loc.floor,3);
 };
 const down=async()=>{
  await walk([-11.45,8.19],[-11.45,2.27],[-15.39,2.31],[-15.39,-3.74],[-18.13,-3.74],[-18.13,2.32]);
  assert.equal((await inspect()).loc.floor,2);
  await walk([-15.39,2.32],[-15.39,-3.74],[-18.13,-3.74],[-18.13,2.39],[-16.25,6.29]);
  await expect('走出默墨书房');await action();assert.equal(await page.evaluate(()=>testWorld.state.outside),true);
 };
 await enter(true);await up(true);
 await walk([-11.20,3.31],[-11.20,-6.84]);await expect('翻看《合肥街巷手记》');await action();
 assert.equal((await inspect()).loc.selected,'alleys');await turn(-.41,.013);await capture('07-木书架和书脊');
 const patrons=await nearby();assert.ok(patrons.some(a=>a[0].includes('绘本')&&a[3]==='child')&&patrons.some(a=>a[0].includes('馆员')),JSON.stringify(patrons));
 const desk=async()=>walk([-11.46,3.32],[-11.46,8.18],[-9.90,10.53]);
 await desk();await expect('登记借阅');await turn(.07,-.06);await capture('08-借还服务台');await action();
 assert.equal((await inspect()).loc.loan,'alleys');
 await walk([-9.88,8.21],[7.72,8.21],[7.72,-5.48]);await expect('在长桌坐下阅读');await action();
 assert.equal((await inspect()).loc.seated,true);await turn(.84,-.07);await capture('09-阅览长桌');await expect('离开阅览座位');await action();
 await walk([7.72,8.21],[7.72,9.55]);await turn(1.17,-.10);await capture('10-亲子绘本角');
 await walk([7.72,8.22]);await down();
 await enter();assert.equal((await inspect()).loc.loan,'alleys');await up();await desk();
 await expect('归还《合肥街巷手记》');await action();assert.equal((await inspect()).loc.loan,undefined);
 assert.equal(await page.evaluate(()=>localStorage.getItem('mingzhu:momo-library:loan')),null);await down();
 assert.deepEqual([...errors],[]);
 console.log('Runyuan lobbies and Momo Reading Room',JSON.stringify({touch,doors:numbers.length||1,liftHigh:floors,study,presence:patrons.length}));
}
