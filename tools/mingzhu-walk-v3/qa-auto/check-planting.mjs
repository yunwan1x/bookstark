// Run after baking. Check exact distance to every straight piece, not just
// samples from the centre of a car. Keep a centimetre for anchor rounding.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {city} from '../src/core/city-kit.js';
const {graph,garden,stats}=JSON.parse(readFileSync(process.argv[2]||'src/assets/campus.json'));
const tile=x=>Math.floor(x/24),cells=new Map(),ids=new Set(),totals={},mix=new Set();
for(const [,,path] of graph){
 const id=path.map(p=>p.join(',')).sort().join('|');
 assert.ok(!ids.has(id),'Duplicate path '+id);ids.add(id);
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[X,Z]=path[i],u=X-x,v=Z-z,len=u*u+v*v;
  assert.ok(len>0);
  for(let a=tile(Math.min(x,X)-5);a<=tile(Math.max(x,X)+5);a++)
   for(let b=tile(Math.min(z,Z)-5);b<=tile(Math.max(z,Z)+5);b++){
    const k=a+','+b;
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push({x,z,u,v,len});
   }
 }
}
let min=Infinity;
for(const [X,Z,group] of garden){
 for(const {x,z,u,v,len} of cells.get(tile(X)+','+tile(Z))??[]){
  const f=Math.max(0,Math.min(1,((X-x)*u+(Z-z)*v)/len));
  min=Math.min(min,Math.hypot(X-x-f*u,Z-z-f*v));
 }
 const style=city.planting(X,Z,group);
 assert.deepEqual(style,city.planting(X,Z,group));
 const {spec,tree,low,count}=style;
 totals[spec.id]=(totals[spec.id]||0)+1;
 mix.add([spec.id,tree,low,count].join('/'));
}
assert.ok(min>=4.04,'Roadside tree too close '+min);
assert.equal(stats.plantings,garden.length);
assert.equal(stats.total,graph.length);
console.log({totals,combinations:mix.size,minimumDistance:min});
