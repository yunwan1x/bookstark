 const report=await page.evaluate(()=>roads());
 writeFileSync('qa-auto/'+version+'-roads.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report.count),report.junctions,report.falseWalls);
 const hits=await page.evaluate(()=>checkHits());
 assert.equal(hits.collision,true);assert.equal(hits.invisible,false);
 assert.equal(report.falseWalls,0);
 console.log('actual vehicle blocked, distant vehicle allowed');
