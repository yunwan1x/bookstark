await tick(3);
const root='../mingzhu-curb-study/';
const inventory=await page.evaluate(()=>window.curbInventory());
const {points,bays,portals,failed,market,rental,plannedDetails}=inventory;
assert.ok(points.length&&bays.length&&portals.length);
assert.equal(new Set(portals.map(p=>p.key)).size,portals.length);
// Screening distance only. Line of sight, crossings and walking routes
// must be checked separately before proposing a new bay.
const radii=[30,50,80,100,150,250];
const distances=portals.map(door=>{
  const cycles=points.map(p=>({...p,m:Math.hypot(door.x-p.x,door.z-p.z)})).sort((a,b)=>a.m-b.m);
  return {...door,metres:Math.round(cycles[0].m*10)/10,nearest:cycles[0].id,
    counts:radii.map(dist=>cycles.filter(p=>p.m<=dist).length),
    electric:radii.map(dist=>cycles.filter(p=>p.kind==='electric'&&p.m<=dist).length)};
});
const groups=rows=>new Set(rows.map(r=>r.name)).size;
const byRadius=radii.map((m,i)=>{
  const served=distances.filter(d=>d.counts[i]>0);
  const electric=served.filter(d=>d.electric[i]>0);
  return {m,entrances:served.length,stations:groups(served),electricEntrances:electric.length,electricStations:groups(electric)};
});
const summary={version,entrances:portals.length,stations:groups(portals),bays:bays.length,
  electric:bays.reduce((n,b)=>n+b.electric,0),pedal:bays.reduce((n,b)=>n+b.pedal,0),
  shared:bays.reduce((n,b)=>n+b.pedal+b.electric,0),otherDocks:rental.filter(s=>s.kind==='pedal').length,
  courierDocks:rental.filter(s=>s.kind==='delivery').length,interactiveStalls:market.length,kinds:new Set(market.map(r=>r.kind)).size,
  byRadius,misses:failed.length,plannedDetails,couriers:inventory.courierPool,schedules:inventory.schedules,localSlots:inventory.localSlots,riders:inventory.riderPool,streets:inventory.streets};
assert.equal(summary.shared,summary.electric+summary.pedal);
assert.equal(summary.shared+summary.otherDocks,points.length);
assert.equal(new Set(points.map(p=>p.x+'/'+p.z)).size,points.length);
console.log('CURB',JSON.stringify(summary));
writeFileSync(root+'inventory.json',JSON.stringify({...inventory,portals:distances,summary},null,1));
assert.deepEqual(errors,[]);
assert.deepEqual(failed,[]);
