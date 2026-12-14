const {scenes}=JSON.parse(readFileSync('../mingzhu-camera-31241/survey-3.124.0.json'));
const old=version==='3.124.1';
const out={};
async function hold(back,run,fn){
 if(touch){
  const box=await page.locator('#touch-stick').boundingBox(),p={x:box.x+box.width/2,y:box.y+box.height/2,id:1};
  const dispatch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await dispatch('touchStart',p);
  const push={...p,y:p.y+(back?49:-49)};await dispatch('touchMove',push);
  if(run){const pace=await page.locator('#touch-pace').boundingBox();await dispatch('touchStart',push,{x:pace.x+15,y:pace.y+15,id:2});}
  try{return await fn();}finally{await dispatch('touchEnd');}
 }
 const key=back?'s':'w';
 if(run)await page.keyboard.down('Shift');
 await page.keyboard.down(key);
 try{return await fn();}finally{await page.keyboard.up(key);if(run)await page.keyboard.up('Shift');}
}
const test=async (id,mode,gap,angle=0)=>{
 const s=scenes[id],reverse=mode==='reverse',run=mode==='run';
 const start=await page.evaluate(a=>bodyQA.start(...a),[s,gap,reverse?Math.PI:angle]);
 const r=await hold(reverse,run,()=>page.evaluate(({run,mode})=>{
  if(mode==='fast')bodyQA.speed(200/3.6);
  const count=wallCamera.read().car?42:run?20:36,trace=[];
  for(let i=0;i<count;i++){
   qa.tick(1,false);
   if(i<24||i===count-1)trace.push(bodyQA.sample());
  }
  return {min:Math.min(...trace.map(r=>r.clearance)),end:trace.at(-1),trace};
 },{run,mode}));
 out[id+'-'+mode]={start,...r};console.log(id,mode,r.min,r.end.center);
};
for(const area of ['outer','district','shop']){
 await test(area+'-car','forward',4.25);
 await test(area+'-walk','walk',2.1);
}
await test('outer-car','fast',4.25);
await test('outer-car','reverse',4.25);
await test('district-car','angled',4.1,.36);
await test('outer-walk','run',2.997);
out.parked=await page.evaluate(s=>bodyQA.parked(s),scenes['outer-walk']);
await hold(false,false,()=>tick(26));const p=await state();
out.parked.gap=distance(p,out.parked);
console.log('parked',out.parked.gap);
out.probes=await page.evaluate(([s,car])=>[
 bodyQA.obstacle(s,.12,.48,false),bodyQA.obstacle(s,1.59,1.85,false),
 bodyQA.obstacle(s,2.20,2.50,false),bodyQA.obstacle(car,.15,1.81,true)
],[scenes['outer-walk'],scenes['outer-car']]);
console.log('probes',out.probes);
writeFileSync('../mingzhu-body-31242/'+device+'-'+version+'.json',JSON.stringify(out,null,2)+'\n');
assert.deepEqual(errors,[]);
if(!old){
 for(const [key,r] of Object.entries(out)){
  if(!r.trace)continue;
  assert.ok(r.min>=-.002&&r.end.center<r.start.center-.4,key+' '+r.min+' '+r.end.center);
 }
 assert.ok(out.parked.gap>1.45);
 for(const [i,r] of out.probes.entries())assert.ok(r.before&&r.after&&r.blocked===(i!==2),JSON.stringify(r));
}
console.log('body drive OK',device);
