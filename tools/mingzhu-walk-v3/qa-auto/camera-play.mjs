const dir='../mingzhu-camera-31241/';
const {scenes}=JSON.parse(readFileSync(dir+'survey-3.124.0.json'));
const current=()=>page.evaluate(()=>wallCamera.read());
const run=async(s,offset=0)=>page.evaluate(([a,b])=>wallCamera.place(a,b),[s,offset]);
const toggle=async()=>{if(touch)await act('#touch-view');else await press('v');await tick(3);};
const capture=name=>page.screenshot({path:dir+device+'-'+version+'-'+name+'.jpg',quality:89});
const rows={};
for(const id of ['outer-walk','district-walk','shop-walk','shop-car','district-car','outer-car']){
 const s=scenes[id],r=await run(s);
 console.log('scene',id,JSON.stringify(r));
 assert.equal(r.car,s.car);assert.ok(!r.actorBlocked&&!r.first);
 if(!touch||id.startsWith('outer'))await capture(id);
 await toggle();const first=await current();assert.ok(first.first);
 await toggle();const switched=await current();assert.ok(!switched.first);
 const orbit=await page.evaluate(h=>Array.from({length:72},(_,j)=>wallCamera.turn(h+j*Math.PI/36)),s.h);
 const clipped=orbit.filter(p=>p.nearWall).length;
 rows[id]={initial:r,switched,clipped};
 console.log(id,'turn',clipped,'of 72');
 if(version!=='3.124.0')assert.ok(!r.nearWall&&!switched.nearWall&&!clipped);
}
for(const [id,offset] of [['outer-walk',-.75],['outer-car',-1.6]]){
 const s=scenes[id],r=await run(s,offset);
 console.log('tight',id,JSON.stringify(r));
 await capture(id+'-tight');
 if(version!=='3.124.0')assert.ok(!r.actorBlocked&&!r.nearWall);
}
// Move out from the wall in real gameplay. Holding the stick and W use
// separate input paths. Check every tick, including the first frame away.
const start=await run(scenes['outer-walk'],-.75);
if(touch){
 const rect=await page.locator('#touch-stick').boundingBox();
 const p={x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:2};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,y:p.y-48}]});
}else await page.keyboard.down('w');
const motion=await page.evaluate(()=>Array.from({length:146},()=>{
 window.qa.tick(1);const c=wallCamera.read();return [c.px,c.pz,c.dist,c.nearWall];
}));
if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
else await page.keyboard.up('w');
await tick(15,true);const end=await current();
rows.clearance={start,end,trace:motion};
console.log('away',start.dist,end.dist,'moved',Math.hypot(end.px-start.px,end.pz-start.pz));
if(version!=='3.124.0'){
 assert.ok(start.dist<.25&&end.dist>4.33);
 assert.ok(!motion.some((p,i)=>p[3]||i&&Math.abs(p[2]-motion[i-1][2])>.23));
}
writeFileSync(dir+device+'-'+version+'.json',JSON.stringify(rows,null,2)+'\n');
assert.deepEqual(errors,[]);
console.log('camera OK',device);
