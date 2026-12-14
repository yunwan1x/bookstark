if((await page.evaluate(()=>drive.status())).mode!=='car'){
 if(touch)await act('#touch-ride');else await press('f');await tick(4);
}
const ramps=[['习友路下穿',-9442.6,-4634.1,-9135.6,-4634.2,'deck-x1242498647-223'],['北侧高架',6659.8,-15435.1,6834.8,-15469,'deck-1344405642-1184']];
for(const [i,row] of ramps.entries()){
 const p=await page.evaluate(r=>outerCheck.place(r,-6),row);
 const len=Math.hypot(row[1]-row[3],row[2]-row[4]);
 console.log('entry',row[0],p.mode,p.level,len);
 await press('v');await tick(3,true);await shot('ramp-in-'+i);
 await page.keyboard.down('w');
 const log=[];
 try{
  let show=false;
  for(let j=0;j<72;j++){
   await tick(10);
   const q=await page.evaluate(()=>outerCheck.read()),d=distance(p,q);
   log.push([Math.round(d),+q.level.toFixed(2),Math.round(q.speed)]);
   if(!show&&d>len*.44){await tick(1,true);await shot('ramp-mid-'+i);show=true;}
   if(d>len+12)break;
  }
 }finally{await page.keyboard.up('w');}
 await tick(1,true);await shot('ramp-out-'+i);
 console.log('ramp',row[0],JSON.stringify(log.slice(0,24)),log.at(-1));
 await press('v');await tick(1);
 assert.ok(log.some(r=>i?r[1]>4:r[1]<-4));
 assert.ok(log.at(-1)[0]>len&&Math.abs(log.at(-1)[1])<.5);
}
assert.deepEqual(errors,[]);console.log('LEVEL OK');
