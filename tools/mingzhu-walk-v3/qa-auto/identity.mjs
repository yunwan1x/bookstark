await page.waitForFunction(()=>houses.count()>70000);
const out=process.env.MZ_REPORT??'../mingzhu-districts-31380';
const data=JSON.parse(readFileSync(out+'/districts.json'));
const wanted=process.env.MZ_VIEWS?.split(',');
const click=sel=>touch?page.locator(sel).first().tap({timeout:8500}):page.locator(sel).first().click({timeout:8500});
const pose=async(id,row,mode,index=0)=>{
 assert.ok(row,id);
 const result=await page.evaluate(a=>styleQA.pose(...a),[row,mode,index]);
 assert.equal(result.gl,0);assert.ok(!result.lost);console.log(id,JSON.stringify(result));
 await page.screenshot({path:out+'/'+device+'-'+id+'.jpg',quality:91});
};
if(!wanted){
 const labels=data.groups.map(g=>g.name);
 const counts=await page.evaluate(a=>styleQA.shops(a),labels);
 console.log('SEARCH',counts.join('/'));assert.ok(counts.every(Boolean));
 if(!(await page.locator('#menu-dock').evaluate(e=>e.classList.contains('open'))))await panel();
 await act('#districtStyle');await tick(2,true);
 const message=await page.evaluate(()=>styleQA.current());
 console.log('style',message);assert.ok(message.toast.includes(message.district));
 if(await page.locator('#menu-dock').evaluate(e=>e.classList.contains('open')))await panel();
 if(touch){await click('#map-toggle');await click('#drive-open');}else await press('l');
 await click('[data-mode=shops]');
 const name=touch?'滨湖水岸':'翡翠书院';
 await page.fill('#drive-search',name);await tick(2,true);
 await click('#drive-list [data-key]');
 const cue=page.locator('#drive-stats .district-cue');
 const note=await cue.textContent({timeout:5500});assert.ok(note.includes(name),note);
 const rect=await page.locator('#drive-go').boundingBox();assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=page.viewportSize().height);
 if(process.env.MZ_WAIT_PLAN){
  await page.waitForFunction(()=>!document.querySelector('#drive-stats').textContent.includes('正在规划'),null,{timeout:42000});
  assert.ok(await page.locator('#drive-start').isEnabled(),await page.locator('#drive-stats').textContent());
  assert.ok((await cue.textContent()).includes(name));
  console.log('PLAN OK',await page.locator('#drive-stats').textContent());
 }
 await shot('style-map');
 await click('#drive-go');await tick(19,true);
 console.log('MAP OK',device,note,await page.evaluate(()=>houses.state().choice));await shot('style-door');
}
if(!touch&&!process.env.MZ_UI_ONLY){
 const levels=await page.evaluate(()=>styleQA.levels());
 assert.equal(levels.length,394);
 writeFileSync(out+'/garden-heights.json',JSON.stringify(levels,null,1));
 assert.ok(levels.every(p=>p.rise+.079>=p.max && p.rise+.079-p.depth<Math.max(.045,p.min)));
 console.log('PARKS',levels.length,levels.filter(p=>p.rise>.12).length);
 const labels=wanted||['arcade-0','arcade-2','shop-4','arcade-5','arcade-6','arcade-7','arcade-8','shop-9','arcade-1','arcade-3','arcade-20','arcade-21','arcade-22','arcade-23'];
 let features;
 for(const tag of labels){
  const [key,num]=tag.split('@'),j=Number(num??0);
  let row=data.views[key]?.[j],mode=key.includes('-')?key.split('-')[0]:'park';
  if(key==='lot'){
   const [x,z,h,n]=data.lots.filter(l=>l[3]>6)[j];
   row=[x,z,h,n];mode='lot';
  }else if(!row){
   if(!features){
    features=await page.evaluate(()=>styleQA.fixtures());
    // Species-dependent planting radii can change the number of usable
    // anchors. Check every generated site for clearance, not last build's count.
    const used=Object.values(features.count).flatMap(r=>Object.values(r)).reduce((sum,n)=>sum+n,0);
    assert.equal(features.total,features.held+used);
    assert.ok(features.total>120000);
    assert.equal(features.guarded,0);assert.equal(features.overlap,0);
    assert.equal(Object.keys(features.count).length,data.groups.length);
    console.log('street coverage',features.total,features.held);
    writeFileSync(out+'/street.json',JSON.stringify(features,null,1));
   }
   row=features.examples[key][j];mode='fixture';
  }
  await pose(tag,row,mode,j);
 }
}
assert.deepEqual(errors,[]);
console.log('DISTRICT IDENTITY OK',device,version);
