const s=JSON.parse(readFileSync('../mingzhu-camera-31241/survey-3.124.0.json')).scenes['outer-car'];
const result=[];
for(let i=0;i<3;i++){
 const begin=await page.evaluate(s=>bodyQA.start(s,4.4),s);
 await page.waitForFunction(()=>bodyFleet.ready());
 const {id,shape,model}=await page.evaluate(()=>bodyFleet.read());
 console.log('measured',id,shape,model);
 assert.ok(shape.halfLength>=Math.max(model.front,model.rear)&&shape.halfWidth>=Math.max(model.left,model.right));
 await page.keyboard.down('w');
 try{await tick(51);}finally{await page.keyboard.up('w');}
 const stop=await page.evaluate(()=>bodyQA.sample());
 assert.ok(stop.center<begin.center-.6&&stop.clearance>=0);
 await page.keyboard.down('s');
 try{await tick(21);}finally{await page.keyboard.up('s');}
 const retreat=await page.evaluate(()=>bodyQA.sample());
 assert.ok(retreat.center>stop.center+.6);
 result.push({id,shape,model,begin,stop,retreat});
 await page.evaluate(()=>bodyFleet.next());
}
assert.equal(new Set(result.map(x=>x.id)).size,3);
writeFileSync('../mingzhu-body-31242/fleet-'+version+'.json',JSON.stringify(result,null,2)+'\n');
assert.deepEqual(errors,[]);
