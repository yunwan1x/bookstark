for(const style of ['directional','horizontal','vertical']){
 const data=await page.evaluate(style=>junctionTest(style),style);
 console.log(style,JSON.stringify(data));
 await shot('junction-'+style);
 assert.ok(data.counts[style]>0&&data.bikes>0&&data.signs>20&&data.invalid===0);
 assert.equal(Object.keys(data.lamps).length,5);
 for(const [state,stop,above] of data.states){assert.equal(stop,state!==2);assert.equal(above,false);}
}
assert.deepEqual(errors,[]);
