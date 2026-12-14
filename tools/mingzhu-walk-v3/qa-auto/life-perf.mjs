await page.waitForFunction(()=>houses.count()>70000);
const result={version,device,points:[]};
const views=JSON.parse(readFileSync('qa-auto/shop-views.json'));
const capture=async (name)=>{
 await tick(38,true);await page.waitForTimeout(140);await tick(3,true);
 const sample=await page.evaluate(()=>{
  const {calls,triangles,geometries,textures,error,lost}=finishProbe.read();
  const update=[];
  for(let i=0;i<4;i++){
   const t=performance.now();qa.tick(12);if(i)update.push(Number(((performance.now()-t)/12).toFixed(2)));
  }
  return {calls,triangles,geometries,textures,error,lost,update};
 });
 assert.equal(sample.error,0);assert.equal(sample.lost,false);
 result.points.push({name,...sample});console.log(name,JSON.stringify(sample));
};
await capture('start');
await page.evaluate(p=>streetRefresh.show('paired',p),views['arcade-12']);
await capture('arcade-12');
await page.evaluate(()=>streetRefresh.show('roses',0));
await capture('roses');
assert.deepEqual(errors,[]);
writeFileSync((process.env.MZ_REPORT??'../mingzhu-life-31370')+'/bench-'+version+'.json',JSON.stringify(result,null,2)+'\n');
console.log('SCENE COST OK',version);
