const count=await page.evaluate(()=>cameraSurvey());
console.log('survey',JSON.stringify(count));
const name='../mingzhu-camera-31241/survey-'+version+'.json';
writeFileSync(name,JSON.stringify(count,null,2)+'\n');
assert.deepEqual(errors,[]);
for(const row of Object.values(count.samples)){
 assert.ok(row.sites>=128);
 if(version!=='3.124.0')assert.equal(row.across,0,JSON.stringify(row));
}
