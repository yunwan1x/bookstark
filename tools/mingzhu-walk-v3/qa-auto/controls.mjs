const dir='../mingzhu-facilities-'+version.replaceAll('.','')+'/';
(await import('node:fs')).mkdirSync(dir,{recursive:true});
const audit=await page.evaluate(()=>controlAudit());
console.log('FACILITIES',JSON.stringify({...audit,old:audit.old.length,unmatched:audit.unmatched.length}));
writeFileSync(dir+'facilities-'+device+'.json',JSON.stringify(audit,null,2));
assert.ok(audit.combo&&audit.dual&&audit.turning&&audit.right&&audit.active>1000&&audit.linked>audit.arms*.9);
assert.equal(audit.lampModes.combined,audit.combo);
assert.ok(audit.yieldChecks>100&&audit.bikeChecks>1000);
assert.deepEqual(audit.bad,[]);
for(const [name,mode] of (touch?[['创新大道','left']]:[['创新大道','straight'],['创新大道','left'],['繁华大道','wide']])){
 const shot=await page.evaluate(args=>controlScene(...args),[name,mode]);
 console.log('VIEW',JSON.stringify(shot));
 assert.ok(shot?.resumed);
 for(const [state,seconds,stop,slow] of Object.values(shot.states)){
   assert.ok(seconds>0);assert.equal(stop,state!==2);assert.equal(slow,state!==2);
 }
 if(mode==='left'){assert.equal(shot.states.left[0],2);assert.equal(shot.states.straight[0],0);}
 await page.screenshot({path:dir+device+'-'+mode+'.jpg',quality:92});
}
assert.deepEqual(errors,[]);
