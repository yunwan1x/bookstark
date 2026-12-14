const rows=JSON.parse(readFileSync('release/assets/blocks.json','utf8'));
await page.waitForFunction(n=>houses.count()>=n,rows.length);
assert.equal(await page.evaluate(()=>window.baseCampusReady()),true);
const estate=JSON.parse(readFileSync('src/assets/runyuan-lanes.json','utf8'));
estate.doors=JSON.parse(readFileSync('src/assets/runyuan-wayfinding.json','utf8')).doors;
const result=await page.evaluate(([rows,estate])=>window.campusSurvey(rows,estate),[rows,estate]);
console.log(result.stats);
writeFileSync('qa-auto/campus.json',JSON.stringify(result));
