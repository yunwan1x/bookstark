await tick(2);if(touch)await act('#touch-ride');else await press('f');await tick(4);
const ids=await page.evaluate(()=>guideTest.plan().plans.filter(p=>p.kind==='toll').map(p=>p.osm));
const trips=[];
for(const id of ids){
  const result=await page.evaluate(id=>guideTest.cross(id),id);
  console.log('pass',JSON.stringify(result));trips.push(result);
}
writeFileSync('qa-elevated/'+device+'-trips.json',JSON.stringify(trips,null,2));
assert.ok(trips.length===6&&trips.every(q=>q.start&&!q.active&&q.gap<4&&q.atGate&&q.peak<7));
assert.deepEqual(errors,[]);
