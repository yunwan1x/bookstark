await page.evaluate(()=>drive.goto('greenHome'));await tick(6);
const move=async(x,z,angle=Math.PI,pitch=0)=>{
 const h=await page.evaluate(a=>toyCheck.walk(...a),[x,z,angle,pitch]);
 console.log(h.mode,h.pos,h.prompt);
 assert.ok(Math.hypot(x-h.pos[0],z-h.pos[1])<.15,'could not reach '+x+' '+z);
 return h;
};
const use=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(19);};
const walk=async n=>{
 if(touch){
  const box=await page.locator('#touch-stick').boundingBox(),p={x:box.x+box.width/2,y:box.y+box.height/2,id:3};
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',p);await send('touchMove',{...p,y:p.y-42});await page.waitForFunction(()=>qa.state().stick[0]>.1);
  await tick(n);await send('touchEnd');
 }else{await page.keyboard.down('w');await tick(n);await page.keyboard.up('w');}
 await tick(1);return page.evaluate(()=>toyCheck.state());
};
const snapRoom=async name=>{await tick(2,true);await shot('201-'+name);};
await move(2.04,4.69,-2.03,78);await snapRoom('shoes');
await move(1.84,4.25,Math.PI+.137,-23);
await snapRoom('door');
assert.match((await walk(10)).mode,/小卧室/);
await move(1.773,3.015,Math.PI+.258,7);await snapRoom('bed');
await move(1.838,4.248,Math.PI,-75);
await move(4.091,5.189,Math.PI-.062,38);await snapRoom('dining');
// The previous straight line passed within 21 cm of the edge of the table.
// It must now stop. Go through the clear aisle between table and fridge.
await move(4.534,3.846,Math.PI);
const stopped=await walk(8);assert.ok(stopped.pos[1]>=3.28&&stopped.pos[1]<3.60);
await move(4.84,3.49);await move(4.82,1.99);await move(4.424,1.918);await move(4.374,1.772);await move(4.34,1.525);assert.match((await move(4.169,1.107)).mode,/厨房/);
await move(4.34,1.61);await move(4.4,1.805);await move(4.56,1.963);await move(4.78,2.109);await move(4.82,4.236);
const hall=await move(6.637,4.38,Math.PI-.213);
assert.match(hall.prompt,/关上次卧门/);await snapRoom('far');
await use();assert.match((await walk(13)).mode,/过道/);await use();
assert.match((await move(6.654,2.79,Math.PI-.782,34)).mode,/次卧/);await snapRoom('second');
await move(6.783,1.959,1.87,21);await snapRoom('desk');
await move(6.572,1.163,1.025,-26);await snapRoom('wardrobe');
await move(6.64,2.706);
await move(6.64,4.25,0,-29);
// Approach through the opening between the toilet and the open door.
await move(6.635,4.78,Math.PI/2,52);await snapRoom('bath');
assert.match((await walk(11)).mode,/卫生间/);
await move(7.942,4.819,1.929,80);await snapRoom('shower');
await move(6.64,4.76,0,-136);await move(4.243,4.246,0);await move(4.13,6.04,-1.6,85);
assert.match((await move(4.12,7.76,-Math.PI/2)).prompt,/沙发/);
await move(4.23,4.27);await move(.564,4.46);
await use();assert.ok(!(await page.evaluate(()=>toyCheck.state())).home);assert.deepEqual(errors,[]);console.log('Apartment OK');
