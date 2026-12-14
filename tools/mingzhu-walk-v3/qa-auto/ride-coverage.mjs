const invoke=async(op,...args)=>{
 const result=await page.evaluate(([op,...args])=>cycleCoverage[op](...args),[op,...args]);
 console.log(op,...args,JSON.stringify(result));return result;
};
const buildings=await invoke('buildings');
assert.ok(buildings.nearShops>0&&buildings.bays>=64116&&buildings.types===30);
const parking=await invoke('parking'),communities=await invoke('communities');
const outer=await invoke('local','outer',630),yard=await invoke('local','yard',630);
const grid=await invoke('local','grid',630);
const peak=await invoke('local','outer',480),night=await invoke('local','outer',1380);
assert.equal(parking.sites,709);assert.equal(parking.legacy,215);assert.equal(parking.legacyPersonal,258);
assert.equal(parking.personal,1258);assert.equal(parking.children,209);
assert.equal(parking.legacyShared,1675);assert.equal(parking.rent,3949);assert.equal(parking.empty,441);
assert.equal(parking.privateOffers,0);assert.deepEqual(parking.failures,[]);
assert.equal(communities.visible,65);assert.equal(communities.loop+communities.access,65);
assert.ok(communities.bike>0&&communities.electric>0);
for(const k of ['missing','off','blocked','stalled'])assert.deepEqual(communities[k],[]);
for(const survey of [outer,yard,grid,peak,night]){
 assert.deepEqual(survey.off,[]);assert.deepEqual(survey.green,[]);assert.equal(survey.duplicate,0);
 assert.equal(survey.ready,survey.samples);assert.ok(survey.max<=24&&survey.moving>0&&survey.private>0);
}
assert.ok(Math.abs(outer.minute-630)<=1&&Math.abs(peak.minute-480)<=1&&Math.abs(night.minute-1380)<=1);
assert.ok(outer.samples===24&&outer.withRide>=22&&outer.cycle>0&&outer.road>0);
assert.ok(yard.samples===24&&yard.withYard>=20);
assert.ok(grid.samples>=30&&grid.withRide>=grid.samples*.75);
assert.ok(peak.slots>outer.slots&&outer.slots>night.slots);
assert.deepEqual(errors,[]);console.log('Ride coverage PASS',device);
