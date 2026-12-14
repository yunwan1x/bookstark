await press('f');await tick(3);
const net=await page.evaluate(()=>estateTest.network());console.log('estate',JSON.stringify(net));
const trips=[];
for(const i of [0,2,1]){
 const r=await page.evaluate(n=>estateTest.run(n),i);
 console.log('trip',JSON.stringify(r));trips.push(r);
 if(i===0){await tick(3,true);await shot('ry-stop');}
}
await press('f');await tick(3);
const foot=await page.evaluate(()=>estateTest.walk());console.log('walk',foot);
await tick(4,true);await shot('ry-door');await press('f');await tick(5,true);
const hall=await page.evaluate(()=>estateTest.hall());console.log('hall',JSON.stringify(hall).slice(0,180));
assert.ok(net.streets>=20&&net.near.length===24&&net.isolated.length===0);
assert.ok(trips.every(t=>t.active&&t.done&&t.dist<12));
assert.ok(foot[0]==='foot'&&!foot[1]&&foot[2]<1.5&&hall?.number===3&&hall?.floor===1);
assert.deepEqual(errors,[]);
