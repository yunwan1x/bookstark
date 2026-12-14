 const drive=(op,...args)=>page.evaluate(([op,a])=>drive[op](...a),[op,args]);
 const results=[];
 const travel=async(key,mode,limit)=>{
   const initial=await drive('start',key);assert.equal(initial.mode,mode);assert.ok(initial.active);
   const {status,history,dist}=await drive('run',limit);
   const row={key,mode,start:initial.info,end:status.key,speed:status.speed,active:status.active,dist:Math.round(dist),detour:history.some(a=>a[2].includes('绕行'))};
   if(status.active)console.log('Pending itinerary',JSON.stringify(history));
   results.push(row);console.log(JSON.stringify(row));
 };
 await travel('visit-huijinSouth','foot',600);
 await drive('goto','mall');await press('f');await tick(2);
 await travel('huijinSouth','car',600);
 await drive('goto','mall');if((await drive('status')).mode!=='car')await press('f');await tick(2);
 for(const key of ['zhongzhouEast','shanghaiGate','parkingMallB'])await travel(key,'car',4200);
 for(const electric of [false,true]){
   await drive('goto','mall');
   const mounted=await drive('mount',electric);assert.equal(mounted.electric,electric);
   await travel('streetRacePark','bike',600);
 }
 writeFileSync('qa-auto/test-results.json',JSON.stringify(results,null,2));
 for(const r of results){assert.equal(r.key,r.end);assert.equal(r.active,false);assert.equal(r.speed,0)}
 assert.deepEqual(errors,[]);
 await drive('goto','mall');
