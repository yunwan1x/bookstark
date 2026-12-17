import assert from 'node:assert/strict';
import {campaign,campaigns,atlasCols,atlasRows,livery,markPaint} from '../src/vehicles/fleet-art.js';
const seen=new Set(),brands=new Set(),kit={};
for(let i=0;i<52000;i++){
 const plate='皖A·测试'+i,style=livery(plate);
 markPaint(kit,plate,'sedan');
 assert.equal(style.params[0],campaign(plate));assert.deepEqual(style.params,kit.printParams.value);
 assert.deepEqual(style.ink,kit.printInk.value);
 seen.add(JSON.stringify(style));brands.add(style.params[0]);
}
console.log('plates: 52000, styles:',seen.size,'brands:',brands.size);
assert.equal(brands.size,48);
assert.equal(campaigns.length,atlasCols*atlasRows);
assert.equal(new Set(campaigns.map(row=>row[0])).size,48);
assert.ok(seen.size>48*6*4*3*4*.94);
assert.ok(seen.size<=48*6*4*3*4);
