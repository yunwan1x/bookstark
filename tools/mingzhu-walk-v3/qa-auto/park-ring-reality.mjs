import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {flowerClumps,nanyanFlowerBed} from '../src/nanyan-lake.js';
import {nanyanShore,configureNanyanGround} from '../src/nanyan-terrain.js';
import {pathLine} from '../src/feicui-lake.js';
import {insideRing} from '../src/qingyuan-terrain.js';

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
