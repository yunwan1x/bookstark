const result=await page.evaluate(()=>guideTest.plan());
const {plans,stats,forks,wrong}=result;
const kinds=plans.reduce((a,p)=>(a[p.kind]=(a[p.kind]||0)+1,a),{});
console.log('guides',stats,kinds,errors);
const gates=plans.filter(p=>p.kind==='toll');
console.log('gates',gates.map(p=>[p.name,p.way,p.h,p.width,p.at]));
const plaza=gates.find(p=>p.osm==='1232318123')??gates[0];
if(process.env.TOLLS_ONLY){
  const space=await page.evaluate(()=>guideTest.space());
  writeFileSync('qa-elevated/space.json',JSON.stringify(space,null,2));
  for(const p of gates){
    if(process.env.FLYOVER&&p.osm!==process.env.FLYOVER)continue;
    const status=await page.evaluate(id=>guideTest.move(id,55),p.id);
    console.log(p.name,p.way,JSON.stringify(status.pos));
    if(process.env.FLYOVER){
      for(const [key,...cam] of [['merge',104,11,68,49],['gantry',79,-12,31,42],['canopy',68,-44,52,53]]){
        const picture=await page.evaluate(args=>guideTest.capture(...args),[p.id,...cam]);
        writeFileSync('qa-elevated/'+key+'.jpg',Buffer.from(picture.split(',')[1],'base64'));
      }
      continue;
    }
    const jpg=await page.evaluate(args=>guideTest.capture(...args),[p.id,59,0,3.4,46]);
    const flight=await page.evaluate(args=>guideTest.capture(...args),[p.id,52,85,123,65]);
    writeFileSync('qa-elevated/fan-'+p.osm+'.jpg',Buffer.from(flight.split(',')[1],'base64'));
    writeFileSync('qa-elevated/gate-'+p.osm+'.jpg',Buffer.from(jpg.split(',')[1],'base64'));
  }
}
writeFileSync('qa-elevated/'+device+'-plan.json',JSON.stringify(result,null,2));
assert.deepEqual(wrong,[]);
if(!process.env.TOLLS_ONLY){
const downtown=plans.find(p=>p.kind==='fork'&&p.exits.some(e=>e.name==='繁华大道'));
const highway=plans.find(p=>p.kind==='fork'&&p.way==='114279905'&&p.exits.some(e=>e.route==='G4001'));
const led=plans.find(p=>p.kind==='led'&&p.name.includes('金寨'))??plans.find(p=>p.kind==='led');
const other=plans.find(p=>p.kind==='fork'&&p.way.startsWith('deck-')&&p.width>=9&&p.exits[0].side===-1);
assert.ok(downtown&&highway&&led);
await tick(2);if(touch)await act('#touch-ride');else await press('f');
await tick(3);if(touch)await act('#touch-view');else await press('v');
await tick(3,true);
if(touch)await page.setViewportSize({width:800,height:390});
const move=async(p,d,w)=>page.evaluate(([id,d,w])=>guideTest.move(id,d,w),[p.id,d,w]);
for(const [name,s] of [['downtown',downtown],['highway',highway]]){
 const v=await move(s,25);console.log(name,JSON.stringify(v));await shot('guide-'+name);
 assert.ok(v.active&&v.cabin.active);
 assert.ok(Math.abs(s.dx*Math.sin(v.dir)+s.dz*Math.cos(v.dir)+1)<.001);
}
if(!touch){
 await page.keyboard.down('w');await tick(22,true);await page.keyboard.up('w');
 const car=await page.evaluate(()=>cabinState());console.log('car',car);assert.ok(car.speed>0);
}
for(const f of forks){
 const boards=plans.filter(p=>p.fork===f.node);
 assert.equal(boards.filter(p=>p.kind==='fork').length,1);
 for(const p of boards){
   assert.deepEqual(p.exits,f.exits);
   assert.ok(Math.abs((p.anchor-p.at)*p.dir+p.chain-p.distance)<.01);
 }
}
if(!touch){
 const advance=plans.find(p=>p.fork===downtown.fork&&p.distance===500);
 const confirm=plans.find(p=>p.kind==='confirm'&&p.dest.route==='G4001'&&p.way==='1226212152');
 for(const [name,p,d,offset,h,fov,weather] of [
   ['station',plaza,54,-5.5,4.5,47],['toll-ahead',plans.find(p=>p.kind==='tollAhead'&&p.osm===plaza.osm),16,0,1.5,40],
   ['express',plans.find(p=>p.kind==='main'&&p.motorway&&p.limits.length),19,0,1.5,42],['split',downtown,19,0,1.45,42],['g4001',highway,20,0,1.45,42],
   ['advance',advance,21,0,1.5,41],['west',other,18,0,1.6,46],
   ['ramp',confirm,15,0,1.5,41],['dusk',highway,21,-3,3.4,44,'dusk'],
   ['led',led,21,0,1.45,42],['night',led,18,0,1.45,43,'night'],['rain',led,18,0,1.45,43,'rain']]){
    if(!p)continue;
    const v=await move(p,d,weather);
    console.log('capture',name,p.id,v.message,v.count);
    assert.ok(v.active);
    if(p===led)assert.ok(v.message.startsWith(weather==='night'?'夜间':weather==='rain'?'雨天':'保持'));
    // Keep the travel/visibility checks even when resuming a partial set of captures.
    if(process.env.MZ_ELEVATED_SHOTS&&!process.env.MZ_ELEVATED_SHOTS.split(',').includes(name))continue;
    const jpg=await page.evaluate(args=>guideTest.capture(...args),[p.id,d,offset,h,fov]);
    writeFileSync('qa-elevated/'+name+'.jpg',Buffer.from(jpg.split(',')[1],'base64'));
 }
}
assert.deepEqual(errors,[]);
}
