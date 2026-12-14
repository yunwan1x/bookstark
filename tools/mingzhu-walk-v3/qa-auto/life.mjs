await page.waitForFunction(()=>houses.count()>70000);
const clock=()=>page.evaluate(()=>cityCheck.newLife.clock());
const status=()=>page.evaluate(()=>cityCheck.newLife.status());
const display=async name=>{
 const render=await page.evaluate(()=>cityCheck.newLife.verify());
 const {calls,triangles,textures,geometries,actors,loaded,error,lost}=render;
 console.log(name,JSON.stringify({calls,triangles,textures,geometries,actors,loaded,error,lost}));
 assert.equal(error,0);assert.equal(lost,false);
 assert.deepEqual(errors,[]);
 await page.screenshot({path:'../mingzhu-life-31370/'+device+'-'+name+'.jpg',quality:91});
};
const toggle=async shown=>{
 if(await page.locator('#menu-dock').evaluate(e=>e.classList.contains('open'))!==shown)await panel();
};
await tick(19,true);
await display('start');
const views=JSON.parse(readFileSync('qa-auto/shop-views.json'));
await page.evaluate(p=>streetRefresh.show('paired',p),views['arcade-12']);await tick(26,true);
await display('shop-row');
await page.evaluate(()=>streetRefresh.show('roses',0));await tick(29,true);
for(const [i,label] of ['spring','summer','autumn','winter','auto'].entries()){
 await toggle(true);
 await act('#districtSeason');await tick(2);
 const c=await clock();console.log(label,c);
 assert.equal(c[1],i===4?-1:i);
 if(i===2)await display('season-menu');
 if(i===0)await act('#districtLife');
 await toggle(false);await tick(4,true);
 if(i===1||i===2||i===3)await display(label);
}
if(touch)await page.setViewportSize({width:846,height:414});
const sites=await page.evaluate(()=>cityCheck.newLife.site());
assert.ok(sites.length);
let p;
for(const q of sites){
 const target=await page.evaluate(q=>cityCheck.detailUse(q),q);
 console.log('event target',q.x,q.z,target.text);
 if(target.text.includes('参加')){p=q;break;}
}
assert.ok(p);
const interact=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(2);};
await interact();
let event=await status();
console.log('visit',event);
assert.equal(event.count,1);assert.equal(event.event.kind,'fair');
await interact();assert.equal((await status()).count,1);assert.ok((await status()).toast.includes('已打卡'));
await page.evaluate(q=>cityCheck.view(q),p);await display('market');
await page.evaluate(()=>cityCheck.sky('rain'));await tick(50,true);
const rain=await status();console.log('rain',rain);assert.equal(rain.event.kind,'rain');
await display('rain');
await page.evaluate(()=>cityCheck.sky('sunny'));await tick(40);
await toggle(true);
await act('#districtTime');await tick(45);
await act('#districtTime');await toggle(false);await tick(50,true);
const night=await status();console.log('night',night);assert.ok(!night.event);
await display('after-hours');
await toggle(true);await act('#districtTime');await act('#districtTime');await toggle(false);
await tick(35,true);
assert.deepEqual(errors,[]);
console.log('LIFE OK',device,version);
