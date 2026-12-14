const data=await page.evaluate(()=>roadSurvey());
console.log(Object.entries(data).map(([k,v])=>[k,v.length]));
writeFileSync('/tmp/mz-roadnet.json',JSON.stringify(data));
