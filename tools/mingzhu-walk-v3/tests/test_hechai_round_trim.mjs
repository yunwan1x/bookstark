import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {hechaiRoundTrim} from '../src/landmarks/hechai-round-trim.js';
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const aK=1/Math.hypot(1,.1),oK=.1*aK,sK=-Math.atan2(.1,1),cK=[1560.15,-2296.7];
const lK=(u,v)=>[1560+u*aK-v*oK,-2297+u*oK+v*aK];
const fK=[(cK[0]-1560)*aK+(cK[1]+2297)*oK,-(cK[0]-1560)*oK+(cK[1]+2297)*aK];
const trim=hechaiRoundTrim(lK(0,8.1),cK);
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
const norm=x=>Math.atan2(Math.sin(x),Math.cos(x));
const json=x=>JSON.parse(JSON.stringify(x));

// Use the exact old coordinate functions in the production owner. Its previous
// call shape is retained and compared byte-for-byte as geometry, not just counts.
const pre=source.slice(source.indexOf('var aK=1/Math.hypot(1,.1)'),source.indexOf('function _K('));
const entry=source.slice(source.indexOf('function WZe('),source.indexOf('var GZe=',source.indexOf('function WZe(')));
const old=entry.replace('function v(t,n,from=0,length=Math.PI*2){let r=new I(new pa(t.map(e=>new M(...e)),96,from,length),n);','function v(t,n){let r=new I(new pa(t.map(e=>new M(...e)),96),n);').replace(';\n  const trim=hechaiRoundTrim(lK(0,8.1),[c,l]);\n  v(trim.profile,new Oa({color:trim.color}),trim.from,trim.length);\n  r.push(mK)',' ,r.push(mK)');
assert.notEqual(entry,old);assert.doesNotMatch(old,/hechaiRoundTrim/);
const floor=(x,z)=>(x-1560)*.044+(z+2297)*.023;
function build(text){
 const root=new T.Group(),polys=[],boxes=[],walls=[],heights=new Map(),barriers=[],positions=new Map();
 const ctx={Math,T,root,polys,boxes,walls,heights,barriers,positions,floor,hechaiRoundTrim,
  Oa:T.MeshLambertMaterial,I:T.Mesh,pa:T.LatheGeometry,M:T.Vector2,_K:()=>new T.Texture(),
  polygon:(...v)=>polys.push(v),box:(...v)=>boxes.push(v)};
 vm.runInNewContext(pre+'\n'+text+';WZe(root,polygon,box,walls,heights,barriers,positions,floor) ',ctx);
 return {root,polys:json(polys),boxes:json(boxes),walls:json(walls),heights:json([...heights]),barriers:json(barriers),registrations:[...positions.values()].map(json)};
}
const original=build(old),candidate=build(entry);
const getMesh=(m)=>({position:m.position.toArray(),rot:m.rotation.toArray(),scale:m.scale.toArray(),shadow:[m.castShadow,m.receiveShadow],color:m.material.color.toArray(),geometry:Object.fromEntries(Object.entries(m.geometry.attributes).map(([k,v])=>[k,Array.from(v.array)])),index:Array.from(m.geometry.index.array)});

test('single thin stone lathe band; every original wall, roof, window, door, paved/wet route and physics registration remains identical',()=>{
 assert.deepEqual(candidate.polys,original.polys);assert.deepEqual(candidate.walls,original.walls);assert.deepEqual(candidate.heights,original.heights);assert.deepEqual(candidate.barriers,original.barriers);
 assert.equal(candidate.root.children.length,original.root.children.length+1);assert.equal(original.root.children.length,8);
 for(let i=0;i<original.root.children.length;i++)assert.deepEqual(getMesh(candidate.root.children[i]),getMesh(original.root.children[i]));
 assert.deepEqual(candidate.registrations.slice(0,8),original.registrations);
 assert.deepEqual(candidate.registrations.at(-1),cK);
 // Door leaf, frame, windows, rails and all other old registered boxes are
 // exact. Narrowing the historical canopy to fit this compressed window
 // spacing would misrepresent the photograph, so R2 does not emit one.
 assert.deepEqual(candidate.boxes,original.boxes,'no shade boxes or window changes');
});

test('actual production Three belt has a real open gap for all existing doorway corners and meets the window sill without changing the roof envelope',()=>{
 const m=candidate.root.children.at(-1),g=m.geometry,position=g.attributes.position;
 assert.equal(g.type,'LatheGeometry');assert.equal(g.parameters.segments,96);
 near(g.parameters.phiStart,trim.from);near(g.parameters.phiLength,trim.length);
 const heading=Math.atan2(lK(0,8.1)[0]-cK[0],lK(0,8.1)[1]-cK[1]),halfGap=(2*Math.PI-trim.length)/2;
 let minR=Infinity,maxR=-Infinity,minY=Infinity,maxY=-Infinity,minAngle=Infinity;
 for(let i=0;i<position.count;i++){
   const x=position.getX(i),z=position.getZ(i),r=Math.hypot(x,z),y=position.getY(i);
   minR=Math.min(minR,r);maxR=Math.max(maxR,r);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   minAngle=Math.min(minAngle,Math.abs(norm(Math.atan2(x,z)-heading)));
 }
 near(minR,7.787);near(maxR,7.895);near(minY,2.665);near(maxY,2.786);near(minAngle,halfGap);
 assert.ok(maxR<8.34,'old eaves already reach this horizontal envelope');
 assert.ok(maxY<3.42-(1.05+.20)/2,'whole new strip below the unmodified lowest outer window frame');
 for(const u of[-.95,.95])for(const v of[8.015,8.185]){
   const [x,z]=lK(u,v),angle=Math.abs(norm(Math.atan2(x-cK[0],z-cK[1])-heading));
   assert.ok(angle<halfGap-.015,'both sides of the original frame remain in the actual open angular gap');
 }
});

test('all old window glazing, door framing and passage remain unchanged, with no new canopy or venue',()=>{
 // The unchanged old lower-window box registrations have the same geometry,
 // positions and color. The only new triangle mesh lies wholly below the old
 // lowest window frame at y=2.795, and outside its door-frame angular gap.
 const oldY=3.42-(1.05+.20)/2;
 const vertices=candidate.root.children.at(-1).geometry.attributes.position;
 for(let i=0;i<vertices.count;i++)assert.ok(vertices.getY(i)<oldY);
 assert.deepEqual(Object.keys(trim).sort(),['color','from','length','profile']);
 assert.deepEqual(candidate.boxes,original.boxes);
 assert.match(source,/HZe=\[\.\.\.lK\(-13\.2,16\.35\),Math\.atan2/);assert.match(source,/UZe=\[\.\.\.lK\(-\.02,14\.9\),sK\+Math\.PI\]/);
 assert.match(source,/hechaiRound:HZe,hechaiRoundBridge:UZe/);
 const venues=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
 assert.match(venues,/\['hechaiAppliances','合肥家电故事馆'/);assert.doesNotMatch(venues,/\['hechaiRound'/);
});
