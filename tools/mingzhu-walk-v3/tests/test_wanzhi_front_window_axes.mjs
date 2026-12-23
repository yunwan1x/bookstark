import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Real facade constructor and Three meshes. The ground and render callbacks
// are controlled here; stock locations, movement and lighting need game QA.
const source = readFileSync(process.env.MZ_WANZHI_FRONT_SOURCE ||
  new URL('../src/core/game.js.in', import.meta.url), 'utf8');
const originalFile = process.env.MZ_WANZHI_FRONT_ORIGINAL;
const oldWitness = 'd29d9a9ca965f0fff9543d9beb3a07a6b282091b4cab7cd066399a661b387215';
const near = (a, b, e = 1e-5) => Math.abs(a - b) <= e;
const norm = n => typeof n === 'number' ? Math.round(n * 1e6) / 1e6 : n;
const snapshot = x => JSON.stringify(x, (_, value) => norm(value));
const trimColors = [14736848, 5400428, 11977148, 13026744];
const windowDepths = [411.95, 412, 412.25, 412.32, 412.85, 413.1];
const editedUpperWindow = ([u,v,y,w,h,d,col]) =>
  u > 324.4 && u < 396 && y > 10.5 &&
  trimColors.includes(col) && windowDepths.some(a => near(v, a));
const centralGlass = ([u,v,y,w,h,d,col]) => u > 324.4 && u < 396 &&
  col === 5400428 && [412.25, 412.32].some(a => near(v, a));

function collect(input) {
  const a = input.indexOf('var ZC=115/570');
  const b = input.indexOf(',nw=tw', a);
  const c = input.indexOf('var VK=92/570');
  const d = input.indexOf('var KK=-Math.atan2(.8,1)', c);
  assert.ok(a >= 0 && b > a && c > b && d > c);
  let randomCalls = 0;
  const math = Object.create(Math);
  math.random = () => { randomCalls++; return .375; };
  const { SQe,tw,GK,HK,VK,xQe } = vm.runInNewContext(
    input.slice(a,b)+';'+input.slice(c,d)+';({SQe,tw,GK,HK,VK,xQe})',
    { Gi:T.Shape, ga:T.ShapeGeometry, Ci:T.CylinderGeometry, Math:math },
  );
  const origin = tw([0,0]);
  const basis = [tw([1,0]),tw([0,1])].map(p => p.map((n,i) => (n-origin[i])/VK));
  const invert = (x,z) => basis.map(([a,b]) => ((x-origin[0])*a+(z-origin[1])*b)/VK);
  const datum = 13.75;
  const terrain = (x,z) => datum + .005*(x+470) + .002*(z+1023);
  const draws = [], signs = [], shapes = [], levels = [], pillars = [];
  SQe((x,y,z,w,h,depth,col,heading,g) => {
    const [u,v] = invert(x,z);
    draws.push([u,v,y+terrain(x,z)-datum,w,h,depth,col,heading,
      g===GK ? 'arch' : g===xQe ? 'hip' : 'box']);
  }, (...args)=>signs.push(args), (...args)=>shapes.push(args),
  (...args)=>levels.push(args), new Map(), pillars, terrain, datum, 18.3);
  const untouched = {draws:draws.filter(o=>!editedUpperWindow(o)),signs,shapes,levels,pillars};
  const sha = createHash('sha256').update(snapshot(untouched)).digest('hex');
  return { draws,sha,untouched,signs,shapes,levels,pillars,randomCalls,tw,bas:basis,invert,GK,xQe,VK,HK };
}

const scene = collect(source);
const glass = scene.draws.filter(centralGlass);
const sortedRow = (panes,y) => panes.filter(o=>near(o[2],y)).sort((a,b)=>a[0]-b[0]);
const centers = row => row.map(o=>norm(o[0]));
const upper = [11.71,14.84,17.25];
const lower = [5.38,8.54];

test('only the 3 central upper rows change; all 700 other records match the official original', () => {
  assert.equal(scene.sha,oldWitness);
  assert.equal(scene.untouched.draws.length,700);
  assert.equal(scene.draws.length,745);
  const diff = scene.draws.filter(editedUpperWindow);
  assert.equal(diff.length,45);
  assert.equal(diff.filter(o=>o[8]==='arch').length,4);
  assert.equal(scene.GK.index.count/3,29);
  assert.equal(scene.randomCalls,0);
  if (originalFile) {
    const a = collect(readFileSync(originalFile,'utf8'));
    assert.equal(a.sha,oldWitness);
    assert.equal(snapshot(a.untouched),snapshot(scene.untouched));
    assert.equal(a.draws.length,730);
    assert.equal(a.randomCalls,scene.randomCalls);
    const old = a.draws.filter(centralGlass);
    for (const y of [...lower,...upper]) assert.deepEqual(centers(sortedRow(old,y)),[344.835193,375.564807]);
    assert.equal(old.filter(o=>o[8]==='arch').length,4);
    assert.equal(a.draws.filter(editedUpperWindow).length,30);
    const triangles = list => list.reduce((n,rec) => n + (rec[8]==='arch' ? scene.GK.index.count/3 : 12), 0);
    assert.equal(triangles(diff) - triangles(a.draws.filter(editedUpperWindow)),112);
  }
});

test('three photo-supported axes have separate framed openings; the lower two rows remain double', () => {
  assert.equal(glass.length,13);
  for (const y of lower) {
    const row = sortedRow(glass,y);
    assert.deepEqual(centers(row),[344.835193,375.564807]);
    assert.ok(row.every(o=>o[8]==='box'));
  }
  for (const y of upper) {
    const row = sortedRow(glass,y);
    assert.deepEqual(centers(row),[338.72,360.2,381.68]);
    for (const [u,v,Y,w] of row) {
      const surroundHalfWidth = (w+.34)/(2*scene.VK);
      assert.ok(u-surroundHalfWidth>=324.4 && u+surroundHalfWidth<=396);
      const threshold = .36; // the opening remains ahead of the stock wall even on the sloped test grade
      assert.ok(v>411.75+threshold);
    }
    assert.ok(row.every((o,i)=>!i || (o[0]-row[i-1][0])*scene.VK-(o[3]+row[i-1][3])/2>1.9));
  }
  assert.deepEqual(sortedRow(glass,11.71).map(o=>o[8]),['box','box','box']);
  assert.deepEqual(sortedRow(glass,14.84).map(o=>o[8]),['box','box','box']);
  assert.deepEqual(sortedRow(glass,17.25).map(o=>o[8]),['arch','box','arch']);
  const topMiddle = sortedRow(glass,17.25)[1];
  assert.equal(topMiddle[3],1.62);
  const full = scene.draws.filter(([u,v,y,w,h,d,col]) => near(u,360.2) &&
    near(v,412.85) && near(y,17.25) && col===11977148 && near(w,.075));
  assert.equal(full.length,1);
  assert.ok(near(full[0][4],1.29*.85));
});

test('actual upper-pane meshes have arched shoulders only on the two sides', () => {
  const material = new T.MeshStandardMaterial({ side:T.DoubleSide });
  const unit = new T.BoxGeometry(1,1,1);
  const [xn,zn] = scene.bas[1];
  const direction = new T.Vector3(-xn,0,-zn).normalize();
  for (const [index,record] of sortedRow(glass,17.25).entries()) {
    const [u,v,y,w,h,d,col,heading,shape] = record;
    const [x,z] = scene.tw([u,v]);
    const o = new T.Mesh(shape==='arch' ? scene.GK : unit,material);
    o.position.set(x,y,z);
    o.scale.set(w,h,d);
    o.rotation.set(0,heading,0,'YXZ');
    o.updateMatrixWorld(true);
    const hits = (xFraction,yFraction) => {
      const [x,z] = scene.tw([u+w*xFraction/scene.VK,480]);
      return new T.Raycaster(new T.Vector3(x,y+h*yFraction,z),direction).intersectObject(o).length>0;
    };
    assert.ok(hits(0,0) && hits(0,.43) && hits(.42,-.20));
    assert.equal(hits(-.42,.43),index===1);
    assert.equal(hits(.42,.43),index===1);
  }
  unit.dispose();
  material.dispose();
});

test('three existing doors, three roofs, three levels and four old pillar colliders are not replaced', () => {
  const doors = scene.draws.filter(o=>o[6]===5400424);
  assert.deepEqual(centers(doors),[339,360,381]);
  assert.ok(doors.every(o=>near(o[1],412.9)&&near(o[2],1.98)&&near(o[3],1.8)&&near(o[4],2.92)));
  assert.equal(scene.draws.filter(o=>o[8]==='hip').length,3);
  assert.equal(scene.shapes.length,3);
  assert.deepEqual(scene.levels.map(o=>o[1]),[.16,.32,.48]);
  const cols = scene.pillars.map(([x,z,w,d,h,y,heading]) => [...scene.invert(x,z),w,d,h,y,heading].map(norm));
  assert.deepEqual(cols,[329,348,372,391].map(u=>[u,434,.42,.43,4.08,0,norm(scene.HK)]));
  assert.deepEqual(scene.signs.map(s=>s[0]),['皖智教育']);
});
