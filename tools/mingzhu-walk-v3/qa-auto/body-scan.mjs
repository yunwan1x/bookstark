const result=await page.evaluate(()=>wallBulkQA());
console.log('wall overlap check',JSON.stringify(result.counts));
if(result.miss.length)console.log('first miss',result.miss[0]);
writeFileSync('../mingzhu-body-31242/walls-'+version+'.json',JSON.stringify(result,null,2)+'\n');
assert.deepEqual(errors,[]);
if(version!=='3.124.1')assert.deepEqual(result.miss,[]);
