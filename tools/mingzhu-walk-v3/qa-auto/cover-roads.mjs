// Some original streets are realigned or appended when opening a game.
// Bake only those deltas; the normal roads and yard graph are read directly.
const runtime=await page.evaluate(()=>coverProbe.roads());
const {expandMap:expandCoverMap}=await import('file://'+path.resolve('src/world/map-paths.js'));
const disk=JSON.parse(readFileSync(temp+'/assets/district.json'));
const original=expandCoverMap(disk,readFileSync(temp+'/assets/'+disk.pathFile));
const paths=new Set(original.features.filter(f=>f[0]==='road').map(f=>JSON.stringify(f[5])));
const changed=runtime.filter(r=>!paths.has(JSON.stringify(r[3])));
writeFileSync('qa-cover/roads.json',JSON.stringify(changed));
console.log('Runtime road shapes',runtime.length,'custom',changed.length);
assert.ok(changed.length>0&&changed.length<runtime.length);
assert.deepEqual(errors,[]);
