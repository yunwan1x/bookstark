const survey=await page.evaluate(()=>roadAudit());
console.log('survey',JSON.stringify(survey));
assert.deepEqual(Object.keys(survey.blocked).sort(),['concrete','median','rail','verge']);
for(const check of Object.values(survey.blocked))assert.deepEqual(check,[true,false,false]);
assert.deepEqual(survey.hits,{});
assert.deepEqual(survey.encroach,[]);
assert.deepEqual(errors,[]);
