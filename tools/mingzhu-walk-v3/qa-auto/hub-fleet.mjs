const photo=async(name,site,from,aim,time=10)=>{
 const jpg=await page.evaluate(args=>hubs.photo(...args),[from,aim,time,site]);
 writeFileSync('qa-auto/'+device+'-'+name+'.jpg',Buffer.from(jpg,'base64'));
 if(/tug|cargo/.test(name)){
  const [x,y,z,h,hits]=await page.evaluate(()=>window.lastBoatTest);
  const surfaces=hits.filter(q=>q[0]<20);
  console.log('surface',name,surfaces);
  assert.ok(Math.abs(y-h)<.16&&surfaces.some(q=>q[1]==='水面'&&Math.abs(q[0])<.12));
  assert.ok(surfaces.every(q=>q[0]<.13));
 }
 console.log('photo',name,jpg.length);assert.ok(jpg.length>15000);
};
const go=async key=>{await page.evaluate(k=>drive.goto(k),key);await tick(15,true);};
for(const key of ['railWest','railHub8080534351','railHub10120263982','railHefei','railHub8503068163']){
 await go(key);
 await photo(key+'-stock',key+'/stock',[-12,4.66,16],[0,2,1]);
}
for(const key of ['portPaihe','portHefei','lakePier2','lakePier4','lakePier7']){
 await go(key);
 const length=key==='lakePier4'||key==='lakePier7'?12:21;
 await photo(key+'-boat',key+'/launch',[-length*.79,length*.365,length*.751],[0,2,0]);
 if(key.startsWith('port')){
  await photo(key+'-cargo',key+'/barge',[-37,17.3,28],[0,3,0],52);
  await photo(key+'-tug',key+'/tug',[-11,6,11],[0,2,0],52);
 }
}
assert.deepEqual(errors,[]);console.log('fleet OK',device);
