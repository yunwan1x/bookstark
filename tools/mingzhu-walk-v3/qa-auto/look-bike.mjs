// Standalone comparison against the old build, with no camera input.
const initial=await page.evaluate(()=>drive.mount(false));
await page.evaluate(()=>drive.start('huijinSouth'));
let progress=0;
for(let i=1;i<=6;i++){
 await tick(76);
 const at=await page.evaluate(()=>drive.status());
 progress=distance(initial,at);
 console.log('rack',initial.key,'elapsed',3.8*i,'travelled',progress,'auto',at.active);
 assert.ok(at.active);
 if(progress>4)break;
}
if(version!=='3.125.0')assert.ok(progress>4);
assert.deepEqual(errors,[]);
