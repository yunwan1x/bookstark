await page.waitForFunction(()=>houses.count()>20000);
const survey=await page.evaluate(()=>streetSurvey());
console.log(Object.entries(survey).map(([k,v])=>[k,v.length,v[0]]));
assert.ok(survey.shops.length>300);
assert.deepEqual(errors,[]);
const stock='qa-auto/retail-survey.json';
if(process.env.CHECK_STOCK){
 const old=JSON.parse(readFileSync(stock));
 assert.equal(old.shops.length,survey.shops.length);
 // JSON preserves every surveyed number except the sign of zero.
 for(let i=0;i<survey.shops.length;i++)assert.deepEqual(survey.shops[i].map(v=>Object.is(v,-0)?0:v),old.shops[i]);
 console.log('Existing map doors & storefronts unchanged',survey.shops.length);
}else writeFileSync(stock,JSON.stringify(survey));
