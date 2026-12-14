await tick(3,true);
const audit=await page.evaluate(()=>printCheck.audit());console.log(audit);
assert.equal(audit.mismatched,0);
const compare=process.env.BASELINE;
const gallery=async(kind,side,id,angle=.32)=>{
  const info=await page.evaluate(args=>printCheck.studio(...args),[kind,side,id,angle]);
  console.log(kind,side,JSON.stringify(info).slice(0,380));
  if(!process.env.NO_SHOTS)await page.screenshot({path:'../mingzhu-fleet-31300/'+(compare?'before':'after')+'/'+device+'-'+kind+'-'+side+'-'+id+'.jpg',quality:94});
  if(!compare){
    assert.equal(info.planes,0);
    if(['truck','bus','shuttle'].includes(kind))assert.ok(info.panels>0);
    if(kind==='bus'||kind==='shuttle')assert.equal(info.leaves,4);
  }
};
await gallery('bus',1,1);
await gallery('bus',-1,1,-.3);
await gallery('truck',-1,6,-.56);
await gallery('truck',1,0);
await gallery('shuttle',-1,0);
await gallery('saloon',1,0);
assert.deepEqual(errors,[]);
