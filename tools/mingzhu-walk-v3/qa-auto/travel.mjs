 const drive=(op,...a)=>page.evaluate(([op,a])=>drive[op](...a),[op,a]);
 console.log('start',await drive('status'));
 await search('置地汇金中心');await act('.auto-link');
 console.log('started',await drive('status'));await tick(12,false);
 console.log('walk',JSON.stringify(await drive('run')));
 console.log('home',await drive('goto','mall'));
 await press('f');await tick(2);console.log('car',await drive('status'));
 console.log('car start',await drive('start','huijinSouth'));
 console.log('car end',JSON.stringify(await drive('run')));
 console.log("roads",JSON.stringify(await drive("routes")));
 for(const electric of [false,true]){
   if(!electric){await drive("goto","mall");if((await drive("status")).mode!=="car")await press("f");await tick(2);const roads=await drive("routes");console.log("from mall",JSON.stringify(roads));for(const row of roads.slice(0,3)){console.log("drive",row,await drive("start",row[0]));console.log(JSON.stringify(await drive("run",2100)));console.log("probe",JSON.stringify(await drive("inspect")));}}
   const mounted=await drive('mount',electric);console.log('bike',mounted);
   const nearby=await drive('nearby');console.log(JSON.stringify(nearby.slice(0,8)));
   if(mounted)for(const row of nearby.filter(p=>p[2]>18).slice(0,1)){
     console.log('ride',await drive('start',row[0]));console.log(JSON.stringify(await drive('run')));
   }
   await drive('goto','mall');
 }
 assert.deepEqual(errors,[]);
