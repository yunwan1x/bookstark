import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';

test('greenway stage uses the existing grove green on only its original broad ground',()=>{
  const code=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
  const a=code.indexOf('var I4='),b=code.indexOf('var R4=',code.indexOf('function alt(',a));
  assert(a>=0&&b>a);
  const {alt,tlt}=new Function('wi',code.slice(a,b)+';return {alt,tlt}')(Three.ConeGeometry);
  const cylinder=new Three.CylinderGeometry(1,1,1,12);
  try{
    const polygons=[],parts=[],colliders=[];
    alt((...args)=>polygons.push(args),(...args)=>parts.push(args.map(x=>x===cylinder?'stock-cyl':x===tlt?'stock-cone':x)),colliders,cylinder);
    assert.deepEqual([polygons.length,parts.length,colliders.length],[9,18,6]);
    const target=polygons.filter(v=>v[4]==='greenway-stage-ground');
    const grove=polygons.filter(v=>v[4]==='greenway-stage-grove');
    assert.equal(target.length,1);assert.equal(grove.length,1);
    assert.equal(target[0][3],0x7a8d65);assert.equal(grove[0][3],0x7a8d65);
    assert.equal(target[0][0].length,21);
    assert.deepEqual(target[0].slice(1,3),[.14,.14]);
    assert.equal(tlt.attributes.position.count,35);assert.equal(tlt.index.count,48);
    target[0][3]=null;
    // Original owner emission fingerprint with only approved color omitted.
    assert.equal(createHash('sha256').update(JSON.stringify({polygons,parts,colliders})).digest('hex'),
      '61c4256c8b221f457ccd0d6f74d1389bdb5b7e14ee44bd7aa001028bc5b8a0a6');
  }finally{cylinder.dispose();tlt.dispose();}
});
