import assert from 'node:assert/strict';
import {grade,raceCourses,raceTime} from '../src/gameplay/city-race.js';

export async function reviewRace({page,step,snap,touch,errors,cdp}){
  const state=()=>page.evaluate(()=>testWorld.race());
  const car=()=>page.evaluate(()=>testWorld.raceCar());
  const place=({x,z,yaw=0},speed=0)=>page.evaluate(([x,z,yaw,speed])=>testWorld.raceAt(x,z,yaw,speed),[x,z,yaw,speed]);
  const interact=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
  const phone=async()=>{
    if(touch){await page.locator('#menu-toggle').tap();await page.locator('#dispatch-btn').tap();}
    else await page.keyboard.press('KeyJ');
    assert.ok(await page.locator('#dispatch-phone').isVisible());
  };
  const close=()=>touch?page.locator('#dispatch-close').tap():page.keyboard.press('Escape');
  const screenshot=label=>snap((touch?'mobile-':'')+label);
  async function throttle(frames){
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await step(frames);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const button=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
    const touchPoints=[{x:button.x+button.width/2,y:button.y+button.height/2}];
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  async function through(gate,reverse=false){
    const lane=await page.evaluate(([gate,reverse])=>testWorld.raceLane(gate,reverse),[gate,reverse]);
    assert.ok(lane,'no clear driving lane through '+gate.name);
    const origin=await car();
    await throttle(25);
    const end=await car();
    const position=(point)=>(point.x-gate.x)*Math.sin(gate.yaw)+(point.z-gate.z)*Math.cos(gate.yaw);
    assert.ok(position(origin)*(reverse?-1:1)<-5);
    assert.ok(position(end)*(reverse?-1:1)>0,JSON.stringify({gate:gate.name,lane,origin,end}));
    await step(2);
  }

  const courses=await page.evaluate(()=>testWorld.races());
  assert.equal(courses.length,3);
  for(const course of courses){
    assert.ok(await page.locator('#place option[value="'+course.key+'"]').count());
    assert.ok(course.length>1600&&course.length<8500,JSON.stringify(course));
  }
  assert.deepEqual([grade(359),grade(360),grade(480),grade(660),grade(661)],['S','S','A','B','C']);
  const nextCourses=touch?courses.slice(0,1):courses;
  for(const [courseIndex,course] of nextCourses.entries()){
    await phone();
    await page.locator('#dispatch-race-course').selectOption(course.key);
    assert.match(await page.locator('#dispatch-race strong').innerText(),new RegExp((course.length/1000).toFixed(1)+' 公里'));
    if(courseIndex===0)await screenshot('01-race-card');
    await page.locator('#dispatch-race button').click();
    await step(2);
    assert.equal((await state()).phase,'enroute');
    assert.ok(await page.locator('#dispatch-hud').isVisible());
    assert.ok((await page.locator('#dispatch-hud-title').innerText()).includes(course.start.name));
    await place(course.start);await step(2);
    assert.ok((await page.evaluate(()=>testWorld.raceMarkers())).includes(course.name+' 起跑线'));
    await interact();
    assert.equal((await state()).phase,'countdown');
    if(courseIndex===0){
      await place(course.start,2);await step(1);
      assert.equal((await state()).phase,'enroute','moving before the countdown returns to the staging area');
      await place(course.start);await step(2);await interact();
    }
    await step(62);
    assert.equal((await state()).phase,'running');
    assert.equal((await state()).index,0);
    if(courseIndex===0){
      await phone();
      assert.ok(await page.locator('#dispatch-map-wrap').isVisible());
      assert.match(await page.locator('#dispatch-race-current').innerText(),/1\/3/);
      await screenshot('02-race-map');
      await close();
      const raw=raceCourses.find(candidate=>candidate.key===course.key);
      await place(raw.checkpoints[1]);await throttle(12);
      assert.equal((await state()).index,0,'an out-of-order checkpoint is ignored');
      const front=(await state()).targetPoint;
      await through(front,true);
      assert.equal((await state()).index,0,'a wrong-way crossing is ignored');
    }
    for(let gateId=0;gateId<course.checkpoints;gateId++){
      const before=await state();
      assert.equal(before.phase,'running');
      assert.equal(before.index,gateId);
      if(courseIndex===0&&gateId===0){
        await page.evaluate(gate=>testWorld.raceLane(gate),before.targetPoint);
        await step(1);
        assert.ok((await page.evaluate(()=>testWorld.raceMarkers())).includes(course.name+' 检查点 1'));
        await screenshot('03-gate');
      }
      await through(before.targetPoint);
      assert.equal((await state()).phase,gateId+1===course.checkpoints?'idle':'running');
    }
    const finish=(await state()).result;
    assert.equal(finish.key,course.key);assert.equal(finish.grade,'S');assert.ok(finish.newBest);
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem('mingzhu.street-race.1.'+key)),course.key);
    assert.equal(saved.splits.length,course.checkpoints);assert.equal(saved.seconds,finish.seconds);
    assert.equal(saved.splits.at(-1),finish.seconds);
    await phone();
    assert.match(await page.locator('#dispatch-race p').innerText(),/个人最好/);
    assert.ok((await page.locator('#dispatch-race p').innerText()).includes(raceTime(saved.seconds)));
    if(courseIndex===0)await screenshot('04-record');
    await close();
    console.log(touch?'Touch':'Desktop',course.name,(course.length/1000).toFixed(2)+' km',course.checkpoints+' gates traversed via native vehicle input, record saved');
  }
  assert.deepEqual([...errors],[]);
}
