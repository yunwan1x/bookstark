// Enter transit scenes with their normal controls before placing the
// test car on surveyed bridge and underpass approaches.
await page.evaluate(()=>drive.goto('metro'));await tick(3);await press('f');await tick(55);
const atStation=await page.evaluate(()=>viewCheck());
assert.ok(atStation.metro&&atStation.first);
await press('v');await tick(3,true);
assert.ok(!(await page.evaluate(()=>viewCheck())).first);
await shot('camera-station');await press('v');await tick(3);
assert.ok((await page.evaluate(()=>viewCheck())).first);
console.log('metro switch OK');
await page.evaluate(()=>drive.goto('mall'));await tick(4);
assert.ok(!(await page.evaluate(()=>viewCheck())).indoor);
await press('f');await tick(4);
assert.ok((await page.evaluate(()=>drive.status())).mode==='car');
const ramps=[['习友路下穿',-9442.6,-4634.1,-9135.6,-4634.2],['北侧高架',6659.8,-15435.1,6834.8,-15469]];
for(const [i,row] of ramps.entries()){
 const p=await page.evaluate(r=>outerCheck.place(r,-6),row);
 const len=Math.hypot(row[1]-row[3],row[2]-row[4]);
 assert.ok(p.mode==='car'&&!(await page.evaluate(()=>cabinState())).active);
 await page.keyboard.down('w');
 const log=[];
 try{
  let show=false;
  for(let j=0;j<72;j++){
   await tick(10);
   const {q,c}=await page.evaluate(()=>({q:outerCheck.read(),c:wallCamera.read()})),d=distance(p,q);
   assert.ok(c.car&&!c.first&&Number.isFinite(c.dist));
   log.push([Math.round(d),+q.level.toFixed(2),+c.dist.toFixed(2)]);
   if(!show&&d>len*.44){await tick(1,true);await shot('follow-deck-'+i);show=true;}
   if(d>len+12)break;
  }
 }finally{await page.keyboard.up('w');}
 console.log('outdoor',row[0],JSON.stringify(log));
 assert.ok(log.some(r=>i?r[1]>4:r[1]<-4));
 assert.ok(log.at(-1)[0]>len&&Math.abs(log.at(-1)[1])<.5);
}
assert.deepEqual(errors,[]);console.log('transit chase OK');
