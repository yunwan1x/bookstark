await page.evaluate(()=>drive.goto('airportT2'));await tick(12,true);
const photo=async(name,from,aim,time=10,site='air')=>{
 const jpg=await page.evaluate(args=>hubs.photo(...args),[from,aim,time,site]);
 writeFileSync('qa-auto/'+device+'-'+name+'.jpg',Buffer.from(jpg,'base64'));
};
await photo('t2-aerial',[-131,552,1110],[-410,22,1228]);
await photo('t2-skyline',[-865,106,1060],[-450,16,1215]);
await photo('t2-apron',[-66,34,1168],[-252,8,1112]);
await photo('t2-roof',[-402,651,1229],[-402,0,1230]);
await photo('t2-main',[-609,11,1230],[-545,16,1230]);
assert.deepEqual(errors,[]);
