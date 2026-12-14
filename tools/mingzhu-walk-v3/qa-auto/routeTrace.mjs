const op=(key,...args)=>page.evaluate(([k,a])=>drive[k](...a),[key,args]);
for(const key of ['zhongzhouEast','shanghaiGate','parkingMallB']){
 await op('goto','mall');if((await op('status')).mode!=='car')await press('f');await tick(2);
 console.log('START',key,await op('start',key));
 for(let j=0;j<15;j++){
  const result=await op('run',400);
  console.log(key,j,JSON.stringify(result.history.map(([x,z,i])=>[x,z,i.replace('自动驾驶 · ','')])));
  if(!result.status.active){console.log('END',result.status);break;}
  if(result.dist<6)console.log('blocked',JSON.stringify(await op('inspect')));
 }
}
