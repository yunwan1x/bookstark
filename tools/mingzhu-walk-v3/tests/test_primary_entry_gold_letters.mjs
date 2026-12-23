import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Real school-shell builders and Three matrices; no WebGL/screenshot here.
const input=readFileSync(process.env.MZ_PRIMARY_ENTRY_SOURCE||
  new URL('../src/core/game.js.in',import.meta.url),'utf8');
const pin=process.env.MZ_PRIMARY_ENTRY_ORIGINAL;
const before=pin?readFileSync(pin,'utf8'):input.replace('primaryEntranceNameLetters(e,n,c,l)','');
const GOLD=0xc6a66b, FOOT=0x9f8558;
const palette=new Set([GOLD,FOOT]);
const ground=(x,z)=>.011*(x-740)+.007*(z+675)+.000013*(z+675)**2;
const schoolPoint=(x,z)=>[500+x*320/380,-810+z*320/380];
const axis=schoolPoint(272.5,152);
const [faceX,edgeZ]=schoolPoint(289.52,132.48);
const faceWidth=39.04*320/380, floor=(15.2-.28)/5;
const sill=ground(...axis)+floor+.141, centerZ=edgeZ+faceWidth*.71;
const near=(a,b,e=2e-5)=>Math.abs(a-b)<=e;
const json=x=>JSON.parse(JSON.stringify(x));
const v=(...xyz)=>new T.Vector3(...xyz);
const gradients={addColorStop(){}};
function canvas(){
  const words=[],bmp={words,width:0,height:0};
  const ctx=new Proxy({fillText(...args){words.push(args);},
    createLinearGradient(){return gradients;},createRadialGradient(){return gradients;}},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  bmp.getContext=()=>ctx;
  return bmp;
}
function construct(source){
  const a=source.indexOf('var hF=14475492'), b=source.indexOf('var EF=',a);
  assert.ok(a>=0&&b>a);
  const sourceSlice=source.slice(a,b);
  let rnd=134745362,calls=0;
  const savedRandom=Math.random;
  try {
    // Test-only paired seed, not a replacement for the game's RNG.
    Math.random=()=>{calls++;rnd=(Math.imul(1664525,rnd)+1013904223)>>>0;return rnd/4294967296;};
    const {aze,word}=vm.runInNewContext(sourceSlice+
      '\n({aze,word:typeof primaryEntryLetterStrokes==="undefined"?"":primaryEntryLetterStrokes.map(row=>row[0]).join("")})',{
      yn:T.Group, L:T.MeshStandardMaterial, xi:T.BoxGeometry, vn:T.Object3D,
      P:T.Color, ri:T.InstancedMesh, yi:T.CanvasTexture, Ke:T.SRGBColorSpace,
      t:T.RepeatWrapping, It:T.MathUtils, N:T.Vector3,
      document:{createElement:canvas}, JRe:()=>()=>{},
    });
    const root=new T.Group(),draw=[],steps=[];
    aze((...record)=>draw.push(record),ground,root,(...record)=>steps.push(record));
    root.updateMatrixWorld(true);
    const facade=root.children.find(o=>o.name==='合肥市明珠小学 · 教学楼立面');
    assert.ok(facade);
    const original={},lit={},gold=[];
    for(const m of facade.children){
      assert.ok(m.isInstancedMesh);
      assert.ok(!Object.hasOwn(original,m.name));
      const other=[];
      m.geometry.computeBoundingBox();
      for(let i=0;i<m.count;i++){
        const matrix=new T.Matrix4(), color=new T.Color();
        m.getMatrixAt(i,matrix); m.getColorAt(i,color);
        const hex=color.getHex();
        if(palette.has(hex)){
          const world=matrix.clone().premultiply(m.matrixWorld);
          const bounds=m.geometry.boundingBox.clone().applyMatrix4(world);
          gold.push({hex,bounds,world,geometry:m.geometry,batch:m.name});
        }else other.push([matrix.toArray(),color.toArray()]);
      }
      original[m.name]=other;
      lit[m.name]={
        cast:m.castShadow,receive:m.receiveShadow,emissive:m.material.emissiveIntensity,
        map:m.material.map&&[m.material.map.image.width,m.material.map.image.height,
          m.material.map.image.words],originalMaterialUUID:m.material.uuid,geometryUUID:m.geometry.uuid,
      };
    }
    return {gold,original,lit,draw:json(draw),steps:json(steps),calls,word};
  } finally {
    Math.random=savedRandom;
  }
}
const A=construct(before), B=construct(input);

test('exact original facade batches, lights, display text, geometry steps and render-random calls survive',()=>{
  assert.deepEqual(B.original,A.original);
  assert.deepEqual(B.lit,A.lit);
  assert.deepEqual(B.draw,A.draw);
  assert.deepEqual(B.steps,A.steps);
  assert.equal(B.calls,A.calls);
  assert.equal(A.gold.length,0);
  assert.equal(B.steps.length,4,'three treads and the original inner landing');
  assert.deepEqual(B.steps.slice(0,3).map(([a,b])=>[a.x,b.x].map(x=>Number((x-faceX).toFixed(3)))),
    [[.695,1.01],[.38,.695],[.065,.38]]);
  assert.equal(B.lit.display.emissive,.48);
  assert.deepEqual(B.lit.display.map,[512,160,[['合肥市明珠小学',256,81]]]);
});

test('seven separate gold glyph groups have real thickness and supports touching the original white sill',()=>{
  assert.equal(B.word,'合肥市明珠小学');
  const feet=B.gold.filter(g=>g.hex===FOOT).sort((a,b)=>b.bounds.max.z-a.bounds.max.z);
  const glyphs=B.gold.filter(g=>g.hex===GOLD);
  assert.equal(feet.length,7);
  assert.ok(glyphs.length>=48&&glyphs.length<96);
  assert.ok(B.gold.every(g=>g.batch==='fineTrim'),'only the already existing trim draw is used');
  const left=edgeZ+faceWidth*.54,right=edgeZ+faceWidth*.88;
  const fits=B.gold.every(g=>g.bounds.min.z>left+.4&&g.bounds.max.z<right-.4&&
    g.bounds.min.x>faceX+.36&&g.bounds.max.x<faceX+.472);
  assert.ok(fits,'all solid points fit the old open door span and white beam depth');
  assert.ok(glyphs.every(g=>g.bounds.min.y>sill+.025&&g.bounds.max.y<sill+.57&&
    near(g.bounds.max.x-g.bounds.min.x,.046)),'separate glyph strokes have actual depth and no backdrop');
  let matched=0;
  for(const [i,foot] of feet.entries()){
    const at=centerZ+(3-i)*.89;
    const local=glyphs.filter(g=>Math.abs(g.bounds.getCenter(v()).z-at)<.27);
    assert.ok(local.length>=4&&local.length<=17);
    matched+=local.length;
    assert.ok(near(foot.bounds.min.y,sill-.009));
    assert.ok(foot.bounds.max.y>sill+.05);
    assert.ok(local.some(g=>g.bounds.intersectsBox(foot.bounds)),'a solid rear foot joins a real glyph stroke');
  }
  assert.equal(matched,glyphs.length);
});

test('the real gold geometry has a between-letter view gap, not a filled nameplate',()=>{
  const art=B.gold.map(g=>{
    const m=new T.Mesh(g.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
    m.matrixAutoUpdate=false;m.matrix.copy(g.world);m.updateMatrixWorld(true);return m;
  });
  const ray=(y,z)=>new T.Raycaster(v(755,y,z),v(-1,0,0)).intersectObjects(art,false);
  assert.ok(ray(sill+.5276,centerZ+2.67).length>0,'the fixed apex ray must actually hit the first glyph');
  assert.ok(ray(sill+.3083,centerZ-1.7833).length>0,'the fixed central stroke ray must actually hit the sixth glyph');
  for(let i=-2.5;i<=2.5;i++)for(let j=.04;j<.55;j+=.025)
    assert.equal(ray(sill+j,centerZ+i*.89).length,0,'see original background through each letter gap');
  const letterStrokes=B.gold.filter(g=>g.hex===GOLD);
  for(const g of letterStrokes){
    const p=g.bounds.getCenter(v());
    assert.ok(ray(p.y,p.z).length>0,'front rays hit actual gold cuboids');
  }
  assert.equal(ray(sill+.18,edgeZ+faceWidth*.30).length,0,'gold never overlays the right-hand LED');
});
