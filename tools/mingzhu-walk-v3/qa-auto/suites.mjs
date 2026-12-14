const tap=s=>touch?page.locator(s).first().tap():page.locator(s).first().click();
const info=()=>page.evaluate(()=>houses.state());
const go=async kind=>page.evaluate(k=>flats.go(k),kind);
const walk=async(x,z,yaw=0)=>page.evaluate(a=>flats.walk(...a),[x,z,yaw]);
const use=async()=>{if(touch)await tap('#touch-ride');else await press('f');await tick(2);};
const draw=async name=>{await tick(2,true);await shot('flats-'+name);};
const floor=async n=>{await use();await tap('.city-lift button[data-floor="'+n+'"]');await tick(3);};
await page.waitForFunction(()=>houses.count()>20000);
assert.ok(await page.evaluate(()=>flats.roundedEntrance()));
console.log('housing',await go(0));
const pi=Math.PI;
await walk(0,-3.2,pi);await floor(2);
assert.match((await info()).in,/1单元 · 2F/);
await draw('corridor');
await walk(0,0,-pi/2);await walk(-1.86,0,-pi/2);console.log('201',await info());
assert.match((await info()).action,/进入 201/);await draw('door');await use();
const original=await info();assert.match(original.in,/1单元 201室/);
await draw('home');
const layout=await page.evaluate(()=>flats.layout(1,2,1));
const lounge=layout.zones.find(a=>a.type==='lounge'),side=lounge.side,seatZ=lounge.z+1.39;
await walk(0,seatZ,side*pi/2);await draw('home-side');
await walk(side*(layout.W-1.49),seatZ,side*pi/2);
const before=await info();assert.equal(before.action,'坐下休息');
await use();assert.equal((await info()).action,'起身');await draw('sofa');await use();
assert.deepEqual((await info()).walk.slice(0,2),before.walk.slice(0,2));
const bed=layout.zones.find(a=>a.type==='bed');
await walk(0,seatZ,pi);await walk(0,bed.z,bed.side*pi/2);await draw('bedroom');
await walk(0,original.walk[1],0);assert.equal((await info()).action,'返回走廊');await use();
let returned=await info();
assert.match(returned.in,/1单元 · 2F/);assert.ok(returned.walk[0]<-1);
await walk(1.84,0,pi/2);await use();assert.match((await info()).in,/1单元 202室/);
await draw('second');await use();
await walk(0,0,pi);await walk(-1.91,3.15,-pi/2);console.log('next unit',await info());
assert.match((await info()).action,/前往 2/);await use();
assert.match((await info()).in,/2单元 · 2F/);
await walk(-1.91,0,-pi/2);await use();assert.match((await info()).in,/2单元 201室/);await use();
await walk(0,0,pi);await walk(0,-3.21,pi);await floor(1);await walk(0,3.2,0);await use();
assert.ok(!(await info()).in);
for(let kind=1;kind<=6;kind++){
 const [name,levels,size,desk]=await go(kind);
 if(desk){
  // A themed hospital has a lobby in front of its ordinary floor landing.
  const dir=desk.startsWith('右')?-1:1,depth=9+size*.36-3.63;
  await walk(0,depth,pi);await walk(dir*(6.32+size*.36-1.31),depth,dir*pi/2);
  assert.equal((await info()).action,'前往楼层与房间');await use();
 }
 const count=[0,size+2,size+2,size+2,1+Math.min(2,size),4+size*2,size+2][kind],row=Math.ceil(count/2)-1,z=row*1.58;
 const door=async()=>{await walk(0,z,-pi/2);await walk(-1.89,z,-pi/2);await use()};
 if(kind===5){
  const cash=(await info()).cash;await door();assert.match((await info()).in,/门厅/);
  await walk(0,z);await walk(0,z+3.28);await walk(1.35,z+3.28,pi/2);
  console.log('hotel',await info());await use();assert.equal((await info()).cash,cash-68);await walk(0,z+3.28);
 }
 await door();const room=await info();console.log(name,room.in);assert.match(room.in,/101室/);
 if(!touch)await draw('kind-'+kind);
 await use();assert.match((await info()).in,/门厅/);
}
await page.evaluate(()=>drive.goto('greenHome'));await tick(4);await draw('201');
await use();await tick(3);console.log('runyuan lobby',await info());
await walk(0,0,-pi/2);await walk(-4.16,.56,-pi/2);console.log('runyuan neighbor',await info());
assert.match((await info()).action,/进入 202/);await use();await draw('runyuan-202');assert.match((await info()).in,/202室 · [一两三]室一厅/);
await use();await walk(4.2,0,pi/2);await use();await tick(2);
assert.ok(await page.evaluate(()=>toyCheck.state().home));
assert.deepEqual(errors,[]);console.log('SUITES OK',device);
