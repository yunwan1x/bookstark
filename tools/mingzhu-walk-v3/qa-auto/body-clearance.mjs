const dir='../mingzhu-camera-31241/';
const {scenes}=JSON.parse(readFileSync(dir+'survey-3.124.0.json'));
const samples=[];
for(const id of ['outer-car','district-car','shop-car']){
 const s=scenes[id];await page.evaluate(s=>carWallTest.start(s),s);
 const initial=await page.evaluate(()=>carWallTest.report());
 await page.keyboard.down('w');
 try{await tick(98,true);}finally{await page.keyboard.up('w');}
 const final=await page.evaluate(()=>carWallTest.report());
 samples.push({id,initial,final});
 console.log('bumper',id,JSON.stringify({initial,final}));
 assert.ok(initial.center>4&&initial.clearance>0&&!final.centerInside);
}
writeFileSync(dir+'body-'+version+'.json',JSON.stringify(samples,null,2)+'\n');
assert.deepEqual(errors,[]);
