// Reapply local survey corrections after a new campus bake. A changed seed or
// geometry must be surveyed again, never extrapolate an offset between sites.
import {readFileSync,writeFileSync} from 'node:fs';
const file=process.argv[2]??'src/assets/campus.json';
const campus=JSON.parse(readFileSync(file));
const {moves,cuts}=JSON.parse(readFileSync(new URL('yard-adjustments.json',import.meta.url)));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const applied=[];
for(const [seed,before,after] of moves){
 const row=campus.graph.find(r=>r[1]===seed&&(same(r[2],before)||same(r[2],after)));
 if(!row||row[0]==='runyuan')continue;
 if(same(row[2],before))row[2]=after;
 if(same(row[2],after))applied.push(after);
}
for(const [id,[before,after]] of Object.entries(cuts)){
 if(same(campus.cuts[id],before)&&applied.some(p=>same(p.at(-1),after[0])))campus.cuts[id]=after;
}
const segments=applied.flatMap(path=>path.slice(1).map(([X,Z],i)=>{
 const [x,z]=path[i],dx=X-x,dz=Z-z;
 return {x,z,dx,dz,len:dx*dx+dz*dz};
}));
const old=campus.garden.length;
campus.garden=campus.garden.filter(([u,v])=>!segments.some(({x,z,dx,dz,len})=>{
 const t=Math.min(1,Math.max(0,((u-x)*dx+(v-z)*dz)/len));
 return (x+dx*t-u)**2+(z+dz*t-v)**2<4.05**2;
}));
campus.stats.plantings=campus.garden.length;
console.log('yard survey',applied.length,'changed planting anchors',old-campus.garden.length);
writeFileSync(file,JSON.stringify(campus));
