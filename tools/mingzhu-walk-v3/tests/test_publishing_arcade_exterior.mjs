import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Exercise the site's actual source constructor with Three geometry. No
// WebGL, no screenshots; the packaged game's appearance gets separate QA.
const original = process.env.MZ_PUBLISHING_EXTERIOR_SOURCE;
const source = readFileSync(original || new URL('../src/core/game.js.in', import.meta.url), 'utf8');
const start = source.indexOf('var qut=e=>[...e,e[0]]');
const end = source.indexOf('var tdt={roofs', start);
assert.ok(start >= 0 && end > start);
const stoneTags = [];
function makeCanvas() {
  const canvas = { width: 128, height: 128, words: [], style: {} };
  const gradient = { addColorStop() {} };
  const ctx = {
    fillRect() {},
    fillText(text) { canvas.words.push({text, font:ctx.font}); },
    createLinearGradient() { return gradient; },
  };
  canvas.getContext = () => ctx;
  canvas.cloneNode = () => ({ ...makeCanvas(), width: canvas.width, height: canvas.height });
  return canvas;
}
const { edt, Jut, Yut, _3 } = vm.runInNewContext(source.slice(start,end) + '\n({edt,Jut,Yut,_3})', {
  yn:T.Group, da:T.ExtrudeGeometry, _r:T.BufferGeometry, F:T.Float32BufferAttribute, N:T.Vector3,
  I:T.Mesh, L:T.MeshStandardMaterial, Dr:T.MeshBasicMaterial, Ci:T.CylinderGeometry,
  Gi:T.Shape, Wi:T.Path, yi:T.CanvasTexture, ma:T.PlaneGeometry, It:T.MathUtils,
  Ke:T.SRGBColorSpace, t:T.RepeatWrapping, R:(...v)=>stoneTags.push(v), document:{createElement:makeCanvas},
});
const root = new T.Group(), drawn = [], shapes = [], floors = [], colliders = [];
// A slope makes independent offsets at the two ends observably wrong.
const ground = (x,z) => .019*(x-1440) + .037*(z-214) + .003*(z-215.28)**2;
const trees = edt(root, (...args)=>drawn.push(args), (...args)=>shapes.push(args), floors, colliders, ground);
root.updateMatrixWorld(true);
const house = root.children[0];
const match = name => house.children.filter(o => o.name === name);
const arc = match('图书馆 · 圆窗弧墙')[0];
const nameWall = match('图书馆 · 馆名墙上口')[0];
const twoArcades = match('图书馆 · 南侧拱廊');
const y0 = ground(1440,217);
const norm = value => JSON.parse(JSON.stringify(value));
const downZ = new T.Vector3(0,0,-1);
const fromSouth = (objects,x,y) =>
  new T.Raycaster(new T.Vector3(x,y0+y,250),downZ).intersectObjects(objects,false);
const near = (a,b,epsilon=1e-9) => Math.abs(a-b) <= epsilon;

test('the two preexisting name-wall openings and the original front arches are still true meshes and true openings', () => {
  assert.equal(twoArcades.length,2);
  assert.equal(house.children.length,8);
  // Inner circle and upper void pass; nearby solid edges must still hit.
  assert.equal(fromSouth([arc,nameWall],1421.7,4.57).length,0);
  assert.ok(fromSouth([arc],1421.7,2.6).length >= 2);
  assert.equal(fromSouth([arc,nameWall],1425.6,10.75).length,0);
  assert.ok(fromSouth([nameWall],1425.6,14.95).length >= 2);
  assert.equal(fromSouth(twoArcades,1448.3,6.68).length,0);
  assert.ok(fromSouth(twoArcades,1448.3,10.15).length >= 2);
  assert.equal(fromSouth(twoArcades,1469.78,6.68).length,0);
  assert.ok(fromSouth(twoArcades,1469.78,10.15).length >= 2);
  assert.equal(arc.geometry.attributes.position.count/3,7780);
  assert.equal(nameWall.geometry.attributes.position.count/3,2840);
  assert.deepEqual(twoArcades.map(o => o.geometry.attributes.position.count/3),[120,120]);
});

test('the four old tall opaque returns have genuine clear openings with level physical edges, not transparent quads', () => {
  const returns = [1438.5,1458.08,1459.75,1479.83];
  const material = new T.MeshStandardMaterial({side:T.DoubleSide});
  const geometry = new T.BoxGeometry(1,1,1);
  for (const x of returns) {
    const centerGround = ground(x,215.28);
    const sections = shapes.filter(row => near(row[0],x)&&row[3]===.53);
    assert.equal(sections.length,4,'divide the old isolated high silhouette only');
    const boxes = sections.map(([X,Y,Z,w,h,d]) => {
      const mesh = new T.Mesh(geometry,material);
      mesh.position.set(X,ground(X,Z)+Y,Z);
      mesh.scale.set(w,h,d);
      mesh.updateMatrixWorld(true);
      const a = new T.Box3().setFromObject(mesh);
      assert.ok(a.min.y + .00001 >= centerGround + 4.62);
      assert.ok(a.max.y - .00001 <= centerGround + 12.30);
      assert.ok(a.min.z + .00001 >= 211.41 && a.max.z - .00001 <= 219.15);
      return mesh;
    });
    const cast = (y,z,side) => new T.Raycaster(
      new T.Vector3(x+side*1.6,centerGround+y,z),new T.Vector3(-side,0,0)
    ).intersectObjects(boxes,false);
    for (const side of [-1,1]) {
      for (const y of [5.87,7.6,9.32])
        for (const z of [212.24,213.5,215.14,217.61]) assert.equal(cast(y,z,side).length,0);
      for (const y of [4.64,5.82,9.38,12.28]) assert.ok(cast(y,215.14,side).length>0);
      for (const z of [211.5,212.17,217.68,219.11]) assert.ok(cast(7.6,z,side).length>0);
    }
  }
  // These boxes stay in the same stock box batch by tile and detail rule.
  const contents = shapes.filter(row=>returns.some(x=>near(row[0],x))&&row[3]===.53);
  assert.equal(contents.length,16);
  for(const [x,y,z,w,h,d,,,geometry] of contents) {
    assert.equal(geometry,undefined);
    assert.ok([3,4].includes(Math.floor(x/360))&&Math.floor(z/360)===0);
    assert.ok(!(y>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5));
  }
  const backRails = shapes.filter(row=>row[2]===215.1&&row[3]>20&&row[3]<22);
  assert.equal(backRails.length,2);
  for(const [,y,,,h] of backRails) assert.ok(near(y-h/2,4.61));
});

test('stone returns and aperture reveals have a noncollapsed UV dimension through their real thickness', () => {
  for (const o of [arc,nameWall,...twoArcades,match('图书馆 · 分缝石材南立面')[0]]) {
    const {position:p,normal:n,uv} = o.geometry.attributes;
    let checked=0;
    for(let i=0;i<p.count;i+=3) {
      if(Math.abs(n.getZ(i))>.5)continue;
      const a=new T.Vector3().fromBufferAttribute(p,i), b=new T.Vector3().fromBufferAttribute(p,i+1),
        c=new T.Vector3().fromBufferAttribute(p,i+2);
      if(b.sub(a).cross(c.sub(a)).lengthSq()<1e-13)continue;
      const uvArea=(uv.getX(i+1)-uv.getX(i))*(uv.getY(i+2)-uv.getY(i))-
        (uv.getY(i+1)-uv.getY(i))*(uv.getX(i+2)-uv.getX(i));
      assert.ok(Number.isFinite(uvArea)&&Math.abs(uvArea)>1e-10,o.name+' nondegenerate stone side expected');
      checked++;
    }
    assert.ok(checked>=8,o.name+' exercised');
  }
});

test('the three real glyph planes still follow the wall; their readable interior is backed by stone, not the upper void', () => {
  const labels = house.children.filter(o=>o.name.startsWith('图书馆 · 馆名 · '));
  assert.deepEqual(labels.map(o=>o.material.map.image.words[0].text),[...'图书馆']);
  for(const [i,label] of labels.entries()){
    assert.match(label.material.map.image.words[0].font,/102px.*Noto Serif CJK SC/);
    assert.equal(label.geometry.parameters.height,2.32);
    assert.ok(near(label.position.x,1417.84+i*7.73));
    assert.ok(near(label.position.z,_3(label.position.x)+.654));
    for(const x of [-.66,0,.66])for(const y of [-.74,0,.74])
      assert.ok(fromSouth([nameWall],label.position.x+x,label.position.y-y0+y).length>=1);
  }
});

test('existing pavement, original supports and collider records, entrances, wall footprints and trees stay in place', () => {
  assert.deepEqual(norm(Jut),[1434.4,245.5,-2.98]);
  assert.deepEqual(norm(Yut),[1450,215.9,1.63]);
  assert.deepEqual(drawn.map(x=>[x[1],x[2],x[4]]),[
    [.151,.151,'fanhua-stone:publishing-library'],
    [.164,.164,'school-lawn'],[.164,.164,'school-lawn'],[.164,.164,'school-lawn'],
    [12.25,0,'publishing-library-shell'],[10.8,0,'publishing-library-shell'],
    [16.8,0,'publishing-library-shell'],[16.1,12.2,'publishing-library-raised-roof'],
  ]);
  assert.equal(drawn[0][5].length,3);
  assert.equal(stoneTags.length,1);
  assert.equal(floors.length,4);
  assert.equal(colliders.length,19);
  assert.deepEqual(norm(colliders.slice(12,16)).map(([x,...tail])=>[Number(x.toFixed(6)),...tail]),[
    [1438.5,213.5,.29,.37,.95],[1458.08,213.5,.29,.37,.95],
    [1459.75,213.5,.29,.37,.95],[1479.83,213.5,.29,.37,.95],
  ]);
  assert.deepEqual(norm(colliders.slice(16)),[[1437.65,219.79,.46,.46,6.48],[1458.9,219.79,.46,.46,6.48],[1480.65,219.79,.46,.46,6.48]]);
  assert.equal(shapes.filter(o=>o[8]?.isBufferGeometry&&o[2]===219.79&&o[1]===.18).length,3);
  assert.equal(shapes.filter(o=>o[8]?.isBufferGeometry&&o[2]===219.79&&o[1]===3.28).length,3);
  const caps=shapes.filter(o=>o[8]?.isBufferGeometry&&o[2]===219.79&&o[1]>6&&o[1]<7);
  assert.deepEqual(caps.map(o=>o[0]),[1437.65,1458.9,1480.65]);
  assert.ok(caps.every(o=>o[1]-o[4]/2>6),'any disc trim stays high above the walk');
  assert.deepEqual(norm(trees),[[1404.5,223.6,4.3],[1407.8,214.6,4.65],[1438,227.1,4.65],[1479,225.15,4.6],[1490.8,219.8,5.1],[1489.3,211.4,4.25]]);
});

function stoneJoints(mesh, depth, choose = () => true) {
  const {position:p,normal:n,uv} = mesh.geometry.attributes;
  const rows=[new Map(),new Map()];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i)-y0, z=p.getZ(i)-_3(x);
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    if(Math.abs(nz)>.12||nx*nx+ny*ny<.8||!choose(x,y,nx,ny))continue;
    const end=Math.abs(z)<.00006?0:Math.abs(z-depth)<.00006?1:-1;
    if(end<0)continue;
    const key=x.toFixed(4)+','+y.toFixed(5), joint=rows[end].get(key)??{
      x,y,faces:new Set(),texels:[],
    };
    joint.faces.add(nx.toFixed(4)+','+ny.toFixed(4));
    joint.texels.push([uv.getX(i),uv.getY(i)]);
    rows[end].set(key,joint);
  }
  return rows.map(r=>[...r.values()].filter(j=>j.faces.size>1));
}
const shortTileDelta = x => x-Math.round(x);

test('all 56 real round-aperture facets share the same texel on both ends of every join, with live depth and even spacing', () => {
  const [back,front]=stoneJoints(arc,.52,(x,y,nx,ny)=>{
    const dx=x-1421.7,dy=y-4.57;
    return Math.abs(Math.hypot(dx,dy)-1.77)<.0012&&nx*dx+ny*dy<-.9;
  });
  for(const [end,ring] of [back,front].entries()){
    assert.equal(ring.length,56);
    const wrapped=[];
    for(const j of ring){
      const [u,v]=j.texels[0];
      for(const [s,t] of j.texels){
        assert.ok(Math.abs(shortTileDelta(s-u))<2e-6,'adjacent real facets must hit the same repeat texel');
        assert.ok(near(t,v,2e-7),'both adjoining facets keep the same depth coordinate');
      }
      assert.ok(near(v,end*.52/4.9,2e-7),'actual outer-to-inner depth is encoded');
      if(j.texels.some(([s])=>Math.abs(s-u)>.1)) wrapped.push(j);
    }
    assert.equal(wrapped.length,1,'one periodic closure, not a seam at every facet');
    assert.ok(near(wrapped[0].x,1423.47,.0001)&&near(wrapped[0].y,4.57,.0001));
    ring.sort((a,b)=>Math.atan2(a.y-4.57,a.x-1421.7)-Math.atan2(b.y-4.57,b.x-1421.7));
    const steps=ring.map((j,i)=>shortTileDelta(ring[(i+1)%ring.length].texels[0][0]-j.texels[0][0]));
    assert.ok(steps.every(t=>Math.sign(t)===Math.sign(steps[0])&&Math.abs(t)>.015&&Math.abs(t)<.022),
      'U follows perimeter length without flipping, compressing or restarting at facets');
    assert.ok(near(Math.abs(steps.reduce((sum,t)=>sum+t,0)),1,.00001));
  }
  assert.deepEqual(back.map(j=>j.texels[0][0]),front.map(j=>j.texels[0][0]));
});

test('both curved stone walls carry boundary UVs through the real clipped strips, with a flat front grid', () => {
  for(const [mesh,depth] of [[arc,.52],[nameWall,.62]]){
    for(const [end,joins] of stoneJoints(mesh,depth).entries()){
      assert.ok(joins.length>=45);
      for(const {texels} of joins){
        const [u,v]=texels[0];
        for(const [s,t] of texels){
          assert.ok(near(shortTileDelta(s-u),0,3e-6),mesh.name+' shared reveal edge');
          assert.ok(near(t,v,2e-7)&&near(t,end*depth/4.9,2e-7),mesh.name+' reveal depth');
        }
      }
    }
    const {position:p,normal:n,uv}=mesh.geometry.attributes;
    let flat=0,cutSides=0;
    const cutVertices=new Map();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)-y0;
      if(Math.abs(n.getZ(i))>.5){
        assert.ok(near(uv.getX(i),(x-1394)/7.8,5e-7)&&near(uv.getY(i),y/4.9,5e-7));
        flat++;
      }else if(Math.abs((x-1412.4)/.65-Math.round((x-1412.4)/.65))<.00012&&x>1412.402&&x<1438.798){
        const id=[x,y,p.getZ(i)].join(',');
        const [u,v]=cutVertices.get(id)??[uv.getX(i),uv.getY(i)];
        // Positions at x≈1400 are Float32: a strip cut and an existing
        // point up to .000061 m apart can quantize to one X. Allow <.004
        // texture pixels of U roundoff, not a facet-scale texture jump.
        assert.ok(near(shortTileDelta(uv.getX(i)-u),0,1e-5)&&near(uv.getY(i),v,3e-6),
          'interpolated vertices on a curved strip boundary stay welded in UV');
        cutVertices.set(id,[u,v]);
        cutSides++;
      }
    }
    assert.ok(flat>1000&&cutSides>100);
  }
});
