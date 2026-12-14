const call=op=>page.evaluate(op=>passTest[op](),op);
const hail=()=>touch?act('#hail'):press('g');
const use=()=>touch?act('#touch-ride'):press('f');
const prep=source=>page.evaluate(source=>prepFleet(source),source);
await tick(4);
if(!(await call('get')).cars.length){
 await hail();await tick(1);assert.ok((await call('get')).waiting);
 await hail();await tick(1);assert.ok(!(await call('get')).waiting);console.log('Waiting mode cancelled OK');
}
for(const family of ['main','region','lane','bus']){
 const data=await prep(family);console.log(family,'before',data);
 assert.ok(!data.error);
 if(family==='main'&&data.prompt.startsWith('搭乘'))await use();else await hail();
 await tick(2);const a=await call('get');console.log('board',a.id,a.speed);assert.ok(a.first&&a.id?.startsWith(family+'-'));
 if(family==='bus'&&!process.env.NO_SHOTS){await tick(1,true);await shot('bus-hitch');}
 await tick(24);const b=await call('get');console.log('follow',b.id,'gap',b.offset,'metres',distance(a,b));
 assert.ok(a.id===b.id&&b.offset===0&&!b.driver);
 await use();await tick(1);const c=await call('get');console.log('drop',c.safe,c.mode,distance(b,c));assert.ok(!c.id&&c.safe);
}
assert.deepEqual(errors,[]);console.log('Fleet OK');
