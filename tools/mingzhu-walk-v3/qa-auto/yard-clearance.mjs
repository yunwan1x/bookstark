await press('f');await tick(3);
const check=await page.evaluate(()=>campusQA());
console.log('CAMPUS',JSON.stringify(check));
const ids=[...new Set(check.samples.flatMap(row=>row.filter(k=>typeof k==='string'&&k.startsWith('yard-')).map(k=>+k.slice(5))))];
const data=JSON.parse(readFileSync('src/assets/campus.json','utf8'));
const result=await page.evaluate(([data,ids])=>yardClearance(data,ids),[data,ids]);
console.log('repairs',JSON.stringify(result));
assert.deepEqual(errors,[]);
writeFileSync(process.env.MZ_YARD_OUTPUT??'qa-auto/yard-clearance.json',JSON.stringify(result));
