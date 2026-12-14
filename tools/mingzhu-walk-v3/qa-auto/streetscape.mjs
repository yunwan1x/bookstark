await page.waitForFunction(()=>houses.count()>20000);
const r=await page.evaluate(()=>streetRefresh.audit());
writeFileSync('qa-auto/'+device+'-streetscape.json',JSON.stringify(r,null,1));
console.log('grid',JSON.stringify({...r,failed:r.failed.length,bad:r.bad.length}));
if(!process.env.NO_SHOTS)for(const [type,i] of [['retail',0],['retail',9],['row',3763076160],['row',3181753018],['roses',0],['walks',0],['walks',3]]){
 console.log(type,i,await page.evaluate(([t,i])=>streetRefresh.show(t,i),[type,i]));
 await shot(type+'-'+i);
}
assert.equal(r.found,r.count);
assert.equal(r.units,r.indexed);
if(!process.env.MZ_SURVEY){
 assert.equal(r.failed.length+r.bad.length+r.contacts,0);
 assert.equal(r.stock.blocked+r.stock.lobby,0);
 const report=JSON.parse(readFileSync('infill/streetscape-audit.json'));
 assert.equal(r.stock.original,1261);
 assert.equal(r.stock.refit,report.refit);
 assert.equal(r.stock.shared,report.shared);
 assert.equal(r.bodies,report.bodies);
 assert.equal(r.addresses,report.arcades);
 assert.equal(r.count+r.units,report.total);
 assert.ok(r.units>10000&&r.stock.ordinary>600&&r.stock.shared>100);
}
assert.equal(r.wet+r.off+r.green,0);
assert.ok(r.ready&&r.count>5000&&r.lobbies>1200&&r.walks>100);
assert.deepEqual(errors,[]);
