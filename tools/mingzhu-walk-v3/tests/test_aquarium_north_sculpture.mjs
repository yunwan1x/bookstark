import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {aquariumNorthSculpture} from '../src/landmarks/venues/aquarium-north-sculpture.js';

import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
const {Color,BufferGeometry:Geometry,Float32BufferAttribute:Attr}=T;
const groups=new Map(),g=aquariumNorthSculpture(T,(name,a,b)=>groups.set(name,[a,b]));
const p=g.attributes.position.array, colour=g.attributes.color.array;
const points=([begin,end])=>Array.from({length:end-begin},(_,i)=>[...p.slice(3*(i+begin),3*(i+begin+1))]);
const extent=(a,axis)=>[Math.min(...a.map(v=>v[axis])),Math.max(...a.map(v=>v[axis]))];
const game=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');

test('actual mesh vertices stay within every face of the original 12-sided A7 footprint, away from both real L arrivals',()=>{
  assert.match(game,/A7=new Ci\(1,1,1,12\)/);
  const verts=points([0,p.length/3]);let margin=100;
  // A radius-1 12-sided cylinder has apothem cos(pi/12) in its normalised frame.
  for(const [x,y,z] of verts){assert.ok([x,y,z].every(Number.isFinite));
    assert.ok(y>=.2&&y<4);assert.ok(Math.hypot(-1140+x+1140.6,-322.3+z+330.9)>4.43);
    assert.ok(Math.hypot(-1140+x+1140.6,-322.3+z+331.7)>5.22);
    for(let j=0;j<12;j++){const a=2*Math.PI*(j+.5)/12;
      const d=Math.cos(Math.PI/12)-Math.sin(a)*x/6-Math.cos(a)*z/4.1;
      margin=Math.min(margin,d);assert.ok(d>=-1e-6,`out of old cylinder face ${j}: ${x},${z}`);}
  }
  assert.ok(margin<.02&&Math.abs(extent(verts,0)[0])>5.7,'rocks reach the old perimeter, not a miniature central object');
  assert.equal(g.attributes.position.count,g.attributes.color.count);
  assert.ok(g.boundingSphere.radius>5.7&&g.attributes.normal.array.every(Number.isFinite));
  assert.ok(colour.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  assert.ok(g.index.count%3===0&&g.index.array.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3));
  assert.ok(g.index.count/3<3300,'local sculpture stays compact');
});

test('actual opposite-side marine silhouettes, coloured wave banks, central tapered stock and separated uneven rim',()=>{
  const parts=name=>points(groups.get(name));
  const left=parts('port sea animal'),right=parts('starboard sea animal');
  assert.ok(extent(left,0)[0]>1.6&&extent(right,0)[1]<-1.6);
  assert.ok(extent(left,1)[1]>2.1&&extent(right,1)[1]>1.9);
  const waves=[parts('port wave'),parts('starboard wave')];
  assert.ok(extent(waves[0],0)[0]>1.6&&extent(waves[1],0)[1]<-1.6);
  assert.ok(waves.every(w=>extent(w,1)[1]>1.44&&extent(w,2)[1]-extent(w,2)[0]>1.3));
  const whales=parts('arched whale stock and flukes');assert.ok(extent(whales,1)[1]>3.4);
  assert.ok(extent(whales,2)[1]-extent(whales,2)[0]>1.9,'sculptural volume, not upright display card');
  const rock=parts('broken rock surround');assert.ok(new Set(rock.map(v=>v[1].toFixed(2))).size>18);
  assert.equal(groups.size,6);
});

test('owner retains towers, original sign and both old base registrations; only new geometry call uses the old static instance sink',()=>{
  const i=game.indexOf('function Jyt('),j=game.indexOf('}var Yyt=',i);
  const f=game.slice(i,j+1);const q=[],signs=[],cast={};let builds=0;
  const shell={A7:Symbol('original cylinder'),P:Color,_r:Geometry,F:Attr,Math,
    scene:Object.freeze({}),q:(...p)=>q.push(p),sign:(...p)=>signs.push(p),
    aquariumNorthSculpture:()=>{builds++;return cast;}};
  vm.runInNewContext(f+';Jyt(scene,q,sign,A7)',shell);
  assert.deepEqual(signs,[['合肥海洋世界',-1125,7.7,-311.87,6.5,1.65,Math.PI,'#e1e0d6','#927333']]);
  assert.deepEqual(q.slice(-3),[[-1140,.2,-322.3,6,.4,4.1,12103586,0,shell.A7],
    [-1140,.42,-322.3,5.4,.1,3.5,9157306,0,shell.A7],[-1140,0,-322.3,1,1,1,0xffffff,0,cast]]);
  assert.equal(builds,1);assert.equal(q.length,36);
  assert.doesNotMatch(f,/collision|barrier|venueDoors|addEventListener|requestAnimationFrame|fetch\(/);
  // This owner has no access to an interaction or route API, and did not attach a second mesh.
  assert.match(game,/Jyt\(U,q,W7,A7\)/);
});
