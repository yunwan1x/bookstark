const report=await page.evaluate(()=>auditStations());
writeFileSync('qa-auto/stations.json',JSON.stringify(report,null,2));
console.log('stops',report.list.length,'exits missed',report.list.filter(e=>!e.clear||!e.match||e.match!==e.key).map(e=>[e.key,e.match,e.clear]),'others',report.rest.length,report.airport);
