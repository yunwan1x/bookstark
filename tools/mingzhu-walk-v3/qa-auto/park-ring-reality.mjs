import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {flowerClumps,nanyanFlowerBed} from '../src/landmarks/parks/nanyan-lake.js';
import {nanyanShore,configureNanyanGround} from '../src/landmarks/parks/nanyan-terrain.js';
import {eastPlazaPaving,pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {configureFeicuiGround,feicuiGround,feicuiShoreDistance} from '../src/landmarks/parks/feicui-terrain.js';
import {insideRing} from '../src/landmarks/parks/qingyuan-terrain.js';

const park=JSON.parse(readFileSync(new URL('../src/assets/nanyan-map.json',import.meta.url)));
configureNanyanGround(park);
const paths=Object.values(park.trails).map(([width,points])=>[width/2,pathLine(points)]);
const {ring,pose:[x,z,yaw]}=nanyanFlowerBed;
const sqm=Math.abs(ring.slice(1).reduce((sum,[X,Z],i)=>sum+ring[i][0]*Z-ring[i][1]*X,0))*.5;
assert(Math.abs(sqm-5000/1.5)<100,'public reports: roughly five mu, not a surveyed plot');
assert(pathLine(park.trails['1524525782'][1]).locate(x,z,1)!==null,'viewpoint on an existing footpath');
assert(insideRing(ring,x+Math.sin(yaw)*20,z+Math.cos(yaw)*20),'camera faces the meadow');
let count=0,nearest=Infinity;
flowerClumps((X,Z,h)=>{
  count++;
  nearest=Math.min(nearest,nanyanShore(X,Z));
  assert(insideRing(park.boundary,X,Z));
  assert(h>1.1&&h<1.5);
  // Entire crossed card (half width 1.14 m) must clear paths, not just its centre.
  for(const [half,path] of paths)assert.equal(path.locate(X,Z,half+1.14),null);
});
assert(nearest>5);
assert(count>1400&&count<=2000,'at most 4000 instanced flower cards');
console.log(JSON.stringify({test:'nanyan-west-field',sqm,clumps:count,cards:2*count,
  minWaterClearanceM:+nearest.toFixed(2),trailsChecked:paths.length}));

// Use the real lake contours with a zero base under the regional height model.
configureFeicuiGround(JSON.parse(readFileSync(new URL('../src/assets/feicui-map.json',import.meta.url))));
const bank=(a,b)=>feicuiGround(a,b,0);
const {positions,colors,indices,outer}=eastPlazaPaving(bank);
assert.equal(outer.length,65);
assert.deepEqual(outer[0],outer[64]);
assert.equal(positions.length,colors.length);
for(const [i,[a,b]] of outer.entries()){
  assert(Math.abs(a+3071-13.7*Math.cos(i*Math.PI/32))<1e-8);
  assert(Math.abs(b-1036-13.7*Math.sin(i*Math.PI/32))<1e-8);
  assert(feicuiShoreDistance(a,b)>8);
}
let projected=0,fit=0;
for(let i=0;i<indices.length;i+=3){
  const [[a,u,b],[c,v,d],[e,w,f]]=indices.slice(i,i+3).map(j=>positions.slice(j*3,j*3+3));
  const area=((d-b)*(e-a)-(c-a)*(f-b))*.5;
  assert(area>0,'upward-facing, non-degenerate paving');
  projected+=area;
  fit=Math.max(fit,Math.abs((u+v+w)/3-bank((a+c+e)/3,(b+d+f)/3)-.107));
}
assert(Math.abs(projected-32*13.7**2*Math.sin(Math.PI/32))<1e-6,'one layer over the original polygon');
assert(fit<.03,'inlays follow the same bank as the pavement');
console.log(JSON.stringify({test:'feicui-plaza',triangles:indices.length/3,projectedSqm:+projected.toFixed(2),
  maxCentroidFitM:+fit.toFixed(4)}));
