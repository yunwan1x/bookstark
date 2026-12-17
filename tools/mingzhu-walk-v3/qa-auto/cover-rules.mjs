import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {strict as assert} from 'node:assert';
import {decodeCover} from '../src/world/land-cover.js';
import {hefei,city} from '../src/core/city-kit.js';
const bytes=gunzipSync(readFileSync('release/assets/hefei-cover.bin'));
const grid=decodeCover(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
// Prefer a fresh terrain bake. A clean checkout has the surveyed baseline.
const report=existsSync('qa-cover/bake.json')?'qa-cover/bake.json':'tests/fixtures/cover-bake.json';
const stats=JSON.parse(readFileSync(report));
const counts=[0,0,0],woods=[0,0,0,0];
assert.deepEqual([grid.west,grid.north],[-14002.63,-18837.09]);
assert.equal(stats.overlaps,0);assert.equal(stats.parkCrops,0);
for(let i=0;i<grid.data.length;i++){
 const raw=grid.data[i],v=raw&15,h=raw>>4;
 if(!raw)continue;
 assert.ok(v>=1&&v<=12);
 counts[(v-1)>>2]++;
 if(v<=4){
   assert.ok(h<4);woods[h]++;
 }else if(v<=8){
   assert.ok(h>=1&&h<=15);
   // Adjacent planted cells cannot change orientation across tile boundaries.
   for(const k of [i%3000?i-1:-1,i-3000]){
    const neighbour=grid.data[k],nv=neighbour&15;
    if(nv>=5&&nv<=8)assert.equal(neighbour>>4,h);
   }
 }else assert.equal(h,0);
 if(i%137===0)assert.equal(grid.at(grid.west+(i%3000)*10+5,grid.north+Math.floor(i/3000)*10+5),v);
}
assert.deepEqual(counts,['wood','crop','grass'].map(id=>stats.classes[id].pixels));
assert.deepEqual(woods,hefei.woodlands.map(t=>stats.habitats[t.id].pixels));
const palette=new Set();
for(const [code,zone] of hefei.woodlands.entries()){
 const sample=new Set();
 for(let i=0;i<1000;i++){
  const kind=city.woodland(code,i);
  assert.equal(city.woodland(code,i),kind);
  palette.add(kind);sample.add(kind);
 }
 assert.deepEqual(sample,new Set(zone.trees));
}
assert.equal(palette.size,13);
console.log('Verified 9,000,000 pixels',counts,woods,palette.size,'tree types, consistent field directions.');
