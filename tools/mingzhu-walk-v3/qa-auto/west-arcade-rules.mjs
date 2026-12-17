import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {westArcadeSite as site} from '../src/landmarks/landmarks.js';

const rows=JSON.parse(readFileSync(new URL('../base/assets/site-map.json',import.meta.url)));
const gate=rows.find(x=>x.source==='survey/mingzhu-west-gate');
function world(x,z){
  const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
  return [site.x+x*c+z*s,site.z-x*s+z*c];
}

test('park view reuses the surveyed gate frame and faces the existing opening',()=>{
  assert.equal(gate.key,'westGate');
  const outline=gate.geometry.coordinates[0];
  for(const [i,x,z] of [[0,-12.4,4.75],[3,2.66,3.85],[8,2.66,9.15]]){
    const [X,Z]=world(x,z);
    assert(Math.hypot(X-outline[i][0],Z-outline[i][1])<.001);
  }
  const [x,z,yaw]=site.spawn,[gx,gz]=world(-2.02,6.58);
  assert(Math.hypot(gx-x-15.42*Math.sin(yaw),gz-z-15.42*Math.cos(yaw))<.001);
});

test('park-side pair preserves a 6 m clear passage; six existing lights share one atlas',()=>{
  const solids=[],panels=[],parts=[],canvases=[];
  const text=[];
  const g={fillText(v){text.push(v);},fillRect(){},beginPath(){},arc(){},fill(){}};
  const T={CanvasTexture:class{constructor(canvas){this.image=canvas;}},MeshStandardMaterial:class{constructor(spec){Object.assign(this,spec);}}};
  const k={solid:(...args)=>solids.push(args),box:(...args)=>parts.push(args),cyl:(...args)=>parts.push(args),plant:(...args)=>panels.push(args)};
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:type=>{assert.equal(type,'canvas');const canvas={getContext:()=>g};canvases.push(canvas);return canvas;}};
    const behavior=site.build(k,{T});
    assert.equal(solids.length,2);assert(solids.every(([x,z,hx])=>Math.abs(x+2.02)-hx>3&&z>6.58));
    assert.equal(panels.length,14);assert.equal(canvases.length,2);
    assert(canvases[0].width*canvases[0].height<=98304);
    assert(canvases[1].width*canvases[1].height<=32768);
    assert.deepEqual(text,['明　珠　广　场','MINGZHU GARDEN']);
    assert.equal(new Set(panels.slice(0,2).map(([m])=>m)).size,1);
    assert.equal(new Set(panels.slice(2).map(([m])=>m)).size,1);
    assert(parts.length<60);
    const posts=[[-6.38,13.62],[2.04,14.23],[-6.43,26.9],[1.12,27.38],[-6.71,48.3],[.09,49]];
    for(const [x,z] of posts){
      assert.equal(panels.filter(([,px,,pz])=>px===x&&Math.abs(Math.abs(pz-z)-.164)<1e-7).length,2);
    }
    const shade=panels[2][0];
    behavior.update(0,0,10,'night');const night=shade.emissiveIntensity;
    behavior.update(0,0,10,'day');assert(shade.emissiveIntensity<night);
  }finally{
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
  }
});
