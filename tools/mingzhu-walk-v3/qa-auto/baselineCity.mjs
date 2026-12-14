const base=await page.evaluate(()=>window.mzCitySnapshot());
writeFileSync('/tmp/mz3103/base.json',JSON.stringify(base));
console.log('Snapshot',base.solids.length,base.boxes.length,base.sites.length,base.points.length);
