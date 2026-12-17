import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

export async function reviewRound({round,page,step,snap,chooseFrontage,errors,archive,shots,bootMs}) {
  const go=async key=>{await chooseFrontage(page,key);await page.evaluate(k=>testWorld.cityView(k),key);await step(3);};
  const pose=async(x,z,yaw,pitch)=>{await page.evaluate(v=>testWorld.poseAt(...v),pitch===undefined?[x,z,yaw]:[x,z,yaw,pitch]);await step(2);};
  const parts=(key,...names)=>page.evaluate(([k,n])=>testWorld.siteParts(k,n),[key,names]);
  const press=async()=>{if(await page.locator('#touch-ride').isVisible())await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(14);};
  const weather=async key=>{await page.evaluate(k=>testWorld.setWeather(k),key);await step(2);};
  const inspect=async key=>{const result=await page.evaluate(k=>testWorld.siteCheck().find(s=>s.key===k),key);assert.ok(result.clear,key);};
  let title,checks;
  if(round===2){
    const key='runyuanParcels';await inspect(key);await go(key);await pose(615.4,-40.60,-3.04);
    const state=()=>parts(key,'开启的快递格门','牛皮纸包裹');
    assert.equal(await page.locator('#ride').textContent(),'开启快递柜 F');
    await press();let [door,box]=await state();assert.ok(door.rot[1]<-1.48&&box.visible);
    await snap('02-南门开柜取件');await press();assert.equal((await state())[1].visible,false);
    await press();assert.ok(Math.abs((await state())[0].rot[1])<.001);
    await pose(615.1,-37.8,-3.04);assert.equal((await state())[1].visible,true);
    title='华地润园南门快递柜';checks='从街面抵达，开门、取件、合门和离开后复位';
  }
  if(round===3){
    const key='runyuanGate';await go(key);
    await pose(619.4,-30.0,2.61);await step(22);await snap('03-居民经过南门');
    const trace=await page.evaluate(k=>testWorld.actorTrace(k,['南门取件居民','西侧人闸','提袋回家的住户','东侧人闸'],1250,2),key);
    for(const [person,leaf] of [[0,1],[2,3]]){
      const z=trace.map(s=>s[person].pos[2]);console.log('South gate track',person,Math.min(...z),Math.max(...z),trace.at(-1)[person].pos,trace.at(-1)[leaf].rot);assert.ok(Math.min(...z)<-4.9&&Math.max(...z)>4.7);
      const crossed=trace.filter((s,i)=>i&&(s[person].pos[2]-.34)*(trace[i-1][person].pos[2]-.34)<0);
      assert.ok(crossed.length>=2&&crossed.every(s=>s[leaf].rot[1]>1.25));
    }
    title='居民过闸与取件动线';checks='双向居民动线，逐帧核对两道人闸均先开门再通行';
  }
  if(round===4){
    const key='runyuanCourt';await go(key);await weather('sunny');
    const state=()=>parts(key,'棋廊夜灯','河界象棋盘');
    let [light,board]=await state();assert.ok(!light.visible&&!light.light);assert.ok(board.texture>0);
    await weather('night');await step(100);
    const [night,next]=await state();assert.ok(night.visible&&night.light>6);assert.ok(next.texture>board.texture);
    await snap('04-紫藤棋廊入夜');await weather('rain');assert.ok((await state())[0].light<night.light);
    title='棋廊铺装、棋局和夜间照明';checks='从晴天切换到夜间和小雨，灯光分级点亮，棋子按顺序移动';
  }
  if(round===5){
    await go('metro');await press();assert.ok(await page.evaluate(()=>metroProbe.active()));
    const trace=await page.evaluate(()=>metroProbe.tracePassengers(780));
    for(let side=0;side<2;side++){
      const rows=trace.map(s=>s[side]);const passages=[[],[]];
      for(let i=1;i<rows.length;i++)for(const person of [0,1]){
        const a=rows[i-1].people[person],b=rows[i].people[person];
        if(a[0]&&b[0]&&(Math.abs(a[2])-4.35)*(Math.abs(b[2])-4.35)<0)passages[person].push(rows[i]);
      }
      assert.ok(passages.every(samples=>samples.length&&samples.every(s=>s.open>.86)));
      assert.ok(passages[0][0].clock<passages[1][0].clock);
    }
    const {x}=await page.evaluate(()=>{const clock=metroProbe.passengers()[1].clock;
      metroProbe.tracePassengers(Math.ceil(((10.5-clock+36)%36)/.05));
      const [,x]=metroProbe.passengers()[1].people[0];metroProbe.look(x-1.85,-13,.35,.57);return {x};});
    assert.ok(Number.isFinite(x));await step(1);await snap('05-站台先下后上');
    title='地铁列车到站与乘客交换';checks='两侧站台跨越门槛时车门开启，均先下后上，动作跟随实际车次';
  }
  if(round===6){
    await go('metro');await press();await page.evaluate(()=>metroProbe.look(-22.5,-7,-5.1,Math.PI));await step(4);
    assert.equal(await page.locator('#touch-ride').textContent(),'查询出口');
    for(const exit of ['D1','C','A','B','D1']){
      await press();assert.ok((await page.locator('#game-toast').textContent()).includes(exit+' 口'));
      if(exit==='C'){await page.evaluate(()=>document.querySelector('#game-toast').hidden=true);await snap('06-手机站厅出口查询');}
    }
    const upstairs=await page.evaluate(()=>metroProbe.signalTrace(750));assert.equal(upstairs.sounds,0);
    await page.evaluate(()=>metroProbe.look(-22,-13,.6,.3));await step(2);
    const downstairs=await page.evaluate(()=>metroProbe.signalTrace(760));assert.ok(downstairs.sounds>=2&&downstairs.sounds<=3);
    assert.ok(downstairs.colors.length>=4);title='出口导览和关门声光提示';checks='手机点按轮查四个实际出口和回绕，站台门灯随车次变色，提示音仅在站台触发';
  }
  if(round===7){
    const key='mingzhuPigeons',names=Array.from({length:8},(_,i)=>'池畔灰鸽'+(i+1));await inspect(key);await go(key);
    const rest=await parts(key,...names);
    await pose(77.9,86.4,2.30,.02);await step(17);const air=await parts(key,...names);
    assert.ok(air.filter((p,i)=>p.pos[1]>rest[i].pos[1]+1).length>=4);
    await pose(80.1,87.9,Math.PI-.1,-.10);await snap('07-广场鸽群起飞');
    await pose(78.25,91.1,-2.94,-.20);await step(260);
    const back=await parts(key,...names);assert.ok(back.every((p,i)=>Math.hypot(p.pos[0]-rest[i].pos[0],p.pos[2]-rest[i].pos[2])<.15));
    await weather('night');assert.equal((await parts(key,'喷泉旁的鸽群'))[0].visible,false);
    title='明珠广场池畔鸽群';checks='玩家靠近惊飞，离开后八只鸟返回，夜间离场';
  }
  if(round===8){
    const key='mingzhuFanClass';await inspect(key);await go(key);
    await pose(83.7,101.6,-3.08,-.025);assert.ok(await page.locator('#touch-ride').isVisible());assert.equal(await page.locator('#touch-ride').textContent(),'跟练广场扇舞');
    await press();assert.equal(await page.locator('#touch-ride').textContent(),'结束跟练');
    const first=await page.evaluate(()=>testWorld.playerFan());await step(28);const later=await page.evaluate(()=>testWorld.playerFan());
    assert.ok(first.visible&&later.visible&&Math.abs(first.arm-later.arm)>.04);
    await page.locator('#touch-view').tap();await step(8);await snap('08-手机广场跟练');
    await pose(83.8,104.7,-3.02);assert.equal((await page.evaluate(()=>testWorld.playerFan())).visible,false);
    await weather('rain');await pose(83.7,101.6,-3.08);assert.notEqual(await page.locator('#touch-ride').textContent(),'跟练广场扇舞');
    title='明珠广场扇舞跟练';checks='手机点按加入，玩家持扇与六人舞队同步，走开结束，下雨收扇停练';
  }
  if(round===9){
    const key='samsConstruction';await go(key);await inspect(key);
    const trace=await page.evaluate(k=>testWorld.actorTrace(k,['吊运中的周转模板','塔吊回转臂','吊钩'],1430,3),key);
    const heights=trace.map(s=>s[0].pos[1]);assert.ok(Math.max(...heights)>17.55&&Math.min(...heights)<.9);
    let slews=0,ground=0,roof=0;
    for(let i=1;i<trace.length;i++){const [load,arm,hook]=trace[i];
      if(Math.abs(arm.rot[1]-trace[i-1][1].rot[1])>.001){
        slews++;assert.ok(load.pos[1]>17.5);assert.ok(Math.abs(arm.pos[1]+hook.pos[1]-load.pos[1]-1.57)<.02);
      }
      if(Math.abs(arm.rot[1]+1.16)<.01&&load.pos[1]<.9)ground++;
      if(Math.abs(arm.rot[1]+.36)<.01&&Math.abs(load.pos[1]-12.61)<.28)roof++;
    }
    assert.ok(slews>25&&ground>10&&roof>10);
    const now=await page.evaluate(()=>testWorld.clock);await step(Math.ceil(((16-now%68+68)%68)/.05));
    await pose(1120.8,115.1,-1.45,.28);await snap('09-山姆住宅工地吊运');
    title='山姆西侧工地实际吊运';checks='地面装卸、抬升、回转、楼面落料和返程完整循环，满载转臂时模板高于屋面且吊钩与载荷对齐';
  }
  if(round===10){
    const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');const maps=['district','footprints','site-map','routes','terrain'];
    const read=(file,entry)=>execFileSync('unzip',['-p',file,entry],{maxBuffer:8*1024*1024}).toString('utf8');
    const mod=await import('data:text/javascript;base64,'+Buffer.from(read(archive,'map-paths.js')).toString('base64'));
    for(const name of maps){const entry='assets/'+name+'.json';assert.deepEqual(mod.expandMap(JSON.parse(read(archive,entry))),
      JSON.parse(read(path.join(base,'bookstark-mingzhu-walk-3.4.0.zip'),entry)));}
    const routes=[
      ['从南门走进华地润园',['runyuanGate','runyuanParcels','runyuanBooks','runyuanCourt'],'runyuan-walk'],
      ['从地铁口到喷泉广场',['mingzhuD1Guide','mingzhuWaterWalk','mingzhuPigeons','mingzhuFanClass'],'station-square'],
    ];
    for(const [name,stops,id] of routes){
      await page.locator('#map-toggle').click();await page.locator('#journalBtn').click();
      await page.locator('#journal-tabs [data-tab="walks"]').click();await page.locator('.journal-card').filter({hasText:name}).getByRole('button',{name:'开始步行'}).click();
      for(let i=0;i<stops.length;i++){
        await inspect(stops[i]);
        if(id==='station-square'&&i===3){
          await pose(78.25,91.1,.39,-.025);await page.keyboard.down('KeyW');
          try{await step(100);}finally{await page.keyboard.up('KeyW');}
        }else{await go(stops[i]);await step(6);}
      }
      assert.ok(await page.evaluate(k=>JSON.parse(localStorage.getItem('mingzhu.v3.journal')).walks.includes(k),id),id);
    }
    await page.locator('#map-toggle').click();await page.locator('#journalBtn').click();await page.locator('#journal-tabs [data-tab="walks"]').click();
    await snap('10-街区步行路线');title='步行路线和无损地图压缩';checks='两条四站路线完成并存档，实际从池畔步行到扇舞区，五份还原数据与 3.4.0 逐字段一致';
  }
  if(!title)throw Error('Unknown round '+round);
  assert.deepEqual([...errors],[]);
  const zip=fs.readFileSync(archive);
  const record={round,title,checks,bytes:zip.length,sha256:createHash('sha256').update(zip).digest('hex'),bootMs,errors:[...errors]};
  fs.writeFileSync(path.join(shots,String(round).padStart(2,'0')+'.json'),JSON.stringify(record,null,2)+'\n');
  console.log('Verified iteration',record);
}
