await tick(3);
const coverage=await page.evaluate(()=>cityCheck.revisit());
console.log('Revisited',JSON.stringify(coverage));
assert.equal(Object.keys(coverage).length,10);
for(const [key,v] of Object.entries(coverage)){
 assert.ok(v.before.seed!=null,key);assert.ok(v.before.meshCount>0,key);
 assert.equal(v.before.pending,0,key);
 assert.deepEqual(v.before,v.after,key);
 assert.ok(v.blocked&&!v.hidden&&v.resumed,key);
}
assert.deepEqual(errors,[]);
