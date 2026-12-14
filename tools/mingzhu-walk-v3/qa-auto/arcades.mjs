await page.waitForFunction(()=>houses.count()>20000);
if(process.env.BASELINE){
 const poses=JSON.parse(readFileSync('qa-auto/shop-views.json'));
 for(const [label,eye] of Object.entries(poses)){
  console.log(label,await page.evaluate(p=>streetRefresh.show('paired',p),eye));
  await shot('before-'+label);
 }
 assert.deepEqual(errors,[]);
}else{
const r=await page.evaluate(async()=>streetRefresh.stand?null:streetRefresh.audit());
if(r){
 console.log('Units',r.units,'stock',r.stock,'doors',r.count,'contacts',r.contacts,'errors',r.bad.length,r.failed.length);
 writeFileSync('qa-auto/'+device+'-streetscape.json',JSON.stringify(r,null,1));
}
const shots=process.env.SHOTS?.split(',').map(t=>t.split('/'))??
 [['arcade',3],['arcade',12],['arcade',15],['long',0],['shared',3],['ordinary',2]];
for(const [kind,index] of shots){
 const v=await page.evaluate(([type,i])=>streetRefresh.show(type,i),[kind,Number(index)]);
 console.log('view',kind,index,JSON.stringify(v));
 await shot(kind+'-'+index);
}
if(r)assert.equal(r.units-r.indexed+r.count-r.found+r.failed.length+r.bad.length+r.contacts,0);
assert.deepEqual(errors,[]);

}
