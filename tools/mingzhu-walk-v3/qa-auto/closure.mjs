const op=(key,...args)=>page.evaluate(([k,a])=>drive[k](...a),[key,args]);
for(const mode of ['foot','car','bike','electric']){
 const key=mode==='foot'?'visit-huijinSouth':mode==='car'?'huijinSouth':'streetRacePark';
 await op('goto','mall');
 if(((await op('status')).mode==='car')!==(mode==='car')){
  if(touch)await act('#touch-ride');else await press('f');await tick(2);
 }
 if(mode==='bike'||mode==='electric')assert.ok(await op('mount',mode==='electric'));
 const expected=mode==='electric'?'bike':mode;
 assert.equal((await op('status')).mode,expected);
 const result=await op('closure',key);
 assert.equal(result.end.mode,expected);
 if(expected==='bike')assert.equal(result.end.electric,mode==='electric');
 console.log(mode,JSON.stringify(result));
 if(result.end.active)console.log('closure block',await page.evaluate(()=>cityCheck.inspect()));
 assert.ok(result.max<=8&&result.waited&&result.seen.includes('等待通行'));
 assert.equal(result.end.key,key);assert.ok(!result.end.active);assert.equal(result.end.speed,0);
}
await op('goto','mall');
assert.deepEqual(errors,[]);
