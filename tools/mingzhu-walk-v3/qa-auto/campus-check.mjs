await press('f');await tick(3);
const check=await page.evaluate(()=>campusQA());
console.log('CAMPUS',JSON.stringify(check));assert.deepEqual(errors,[]);
assert.ok(check.streets>1000&&check.orphan===0&&check.edges===check.streets);
for(const metric of ['green','treeConflicts','blocked'])assert.equal(check[metric],0);
for(const [id,name] of [['home','小区支路'],['school','校园支路'],['hospital','医院落客道']]){
 const sample=await page.evaluate(n=>testYard(n),name);
 console.log('driving',sample);assert.equal(sample[3],'car');assert.ok(sample[2]>25);
 await shot('campus-'+id);
}
assert.deepEqual(errors,[]);
