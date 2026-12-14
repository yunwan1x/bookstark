const {scenes}=JSON.parse(readFileSync('../mingzhu-camera-31241/survey-3.124.0.json'));
const report={};
for(const car of [true,false]){
 const s=scenes[car?'outer-car':'outer-walk'];
 const begin=await page.evaluate(s=>{bodyQA.start(s,s.car?4.25:3.1);return bodyQA.extent()},s);
 console.log('extents',car,begin);
 if(!car)await page.keyboard.down('Shift');
 await page.keyboard.down('w');
 const trace=await page.evaluate(car=>{
  const trace=[];
  for(let i=0;i<(car?30:20);i++){
   qa.tick(1,false);
   trace.push({...bodyQA.extent(),...bodyQA.sample()});
  }
  return trace;
 },car);
 await page.keyboard.up('w');await page.keyboard.up('Shift');
 const max=Object.fromEntries(Object.keys(begin).map(k=>[k,Math.max(...trace.map(f=>f[k]))]));
 console.log('max',car,max,'min',Math.min(...trace.map(f=>f.clearance)),'stop',trace.at(-1));
 report[car?'car':'foot']={begin,trace};
}
writeFileSync('../mingzhu-body-31242/shapes-'+version+'.json',JSON.stringify(report,null,2)+'\n');
assert.deepEqual(errors,[]);
