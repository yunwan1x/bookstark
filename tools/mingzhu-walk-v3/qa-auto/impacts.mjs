await press('f');await tick(4);
const impactsTest=await page.evaluate(()=>driveImpactCheck());
console.log('CONTACTS',JSON.stringify(impactsTest));
for(const r of impactsTest){
 assert.ok(r.dist>.07&&r.end<.03);
 assert.equal(r.blocked,r.type!=='person');
}
const [slow,car,truck,bike,person]=impactsTest;
assert.ok(car.dist>slow.dist&&truck.dist<car.dist&&bike.dist>truck.dist&&person.speed<22);
await tick(10,true);assert.deepEqual(errors,[]);
