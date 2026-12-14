 const drive=(op,...args)=>page.evaluate(([op,a])=>drive[op](...a),[op,args]);
 const start=await drive('status');
 await search('置地汇金中心');
 if(touch){await shot('search');await act('.auto-link');}
 else await press('Shift+Enter');
 await tick(16,true);
 assert.ok((await drive('status')).active);
 await shot('follow');
 const moved=await drive('status');
 if(touch){
   const box=await page.locator('#touch-stick').boundingBox();
   const p={x:box.x+box.width/2,y:box.y+box.height/2,id:9};
   const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',p);await send('touchMove',{...p,y:p.y-32});
   await page.waitForFunction(()=>qa.state().stick[0]>.2);
   await tick(2);await send('touchEnd');
 }else {await page.keyboard.down('d');await tick(2);await page.keyboard.up('d');}
 assert.equal((await drive('status')).active,false);
 await tick(12);console.log('Manual takeover passed',moved.info);
 await page.waitForTimeout(550);
 console.log('menu before',await page.getAttribute('#menu-toggle','aria-expanded'));
 if(touch){
    await page.evaluate(()=>{window.traces=[];for(const type of ['touchstart','touchend','pointerdown','pointerup','click'])document.addEventListener(type,e=>window.traces.push(type+' '+e.target.tagName+' '+e.target.closest('button')?.id),true)});
    await page.waitForFunction(()=>qa.state().stick[0]===0);
    const rect=await page.locator('#menu-toggle').boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:10}]});
    await page.waitForTimeout(65);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(300);console.log(await page.evaluate(()=>window.traces));
 }else await panel();
 console.log('menu after',await page.getAttribute('#menu-toggle','aria-expanded'));
 // Resume from the live map panel. The old select row stays hidden.
 assert.ok(await page.isVisible('#drive-menu'));
 await act('#drive-menu');
 await page.fill('#drive-search','置地汇金中心');
 await act('#drive-list [data-key]');
 await page.waitForSelector('#drive-start:enabled');
 await act('#drive-start');await tick(2);
 assert.ok((await drive('status')).active);
 await act('#travel-stop');await tick(6);
 const stopped=await drive('status');
 assert.equal(stopped.active,false);assert.equal(stopped.speed,0);
 console.log('Stop and resume button passed');
 await drive('goto','mall');
 if((await drive('status')).mode!=='car'){
  if(touch)await act('#touch-ride');else await press('f');
 }
 await tick(2);assert.equal((await drive('status')).mode,'car');
 const routes=await drive('routes');
 await search(routes[0][1]);await act('.auto-link');await tick(12);
 const moving=await drive('status');
 assert.ok(moving.active);assert.ok(moving.info.includes('驾驶')||moving.info.includes('通行')||moving.info.includes('绕行'));
 if(touch){await page.locator('#touch-pace').tap();}else await press('Space');
 await tick(2);
 console.log('brake',await drive('status'));
 assert.equal((await drive('status')).active,false);
 assert.deepEqual(errors,[]);
 console.log('Takeover checks passed',device);
