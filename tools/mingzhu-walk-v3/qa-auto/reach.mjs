await page.evaluate(()=>drive.goto('mall'));
await press('f');await tick(2);
const report=await page.evaluate(()=>window.reachSnapshot());
console.log(report.origin,report.destinations.length,report.nodes.length,report.edges.length);
writeFileSync('/tmp/mz3103/reach.json',JSON.stringify(report));
