import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {finishChapel} from '../src/chapel.js';
import {WALKS,oufengApproach,fountainApproach,walkCheckpoint} from '../src/district.js';

test('D1 to D tower follows the shared start and crosses the existing west arm of 北海路',()=>{
  const route=WALKS.find(r=>r.id==='d1-oufeng');
  assert.deepEqual(route.stops.map(s=>s[0]),['mingzhuD1Guide','oufengDTower']);
  assert.deepEqual(WALKS.find(r=>r.id==='arcade').stops.map(s=>s[0]),['oufengWestPlaza','oufengCLink','chapelNorth']);
  assert.equal(oufengApproach(70.6,89.4),null);
  const places={mingzhuD1Guide:[316.8,253.2],oufengDTower:[229.64,-37.34]};
  let [x,z]=places.mingzhuD1Guide,south=0,north=0;
  const labels=new Set();
  for(let i=0;i<1300;i++){
    const turn=oufengApproach(x,z);
    if(z>144)assert.deepEqual(turn,fountainApproach(x,z));
    if(turn)labels.add(turn[2]);
    const [u,v]=turn??places.oufengDTower,d=Math.hypot(u-x,v-z);
    if(d<.38)break;
    x+=.378*(u-x)/d;z+=.378*(v-z)/d;
    if(x>218.1&&x<238.1&&z>235){
      assert(Math.abs(z-243.7+(x-218.1)*.027)<1.2);
      south++;
    }
    // West arm at the north junction: 7 m roadway, 3.34 m painted band.
    const dx=x-257.543,dz=z+22.323;
    if(Math.abs(dz*.99878-dx*.04938)<3.8){
      assert(Math.abs(dx*.99878+dz*.04938)<1.2);
      north++;
    }
  }
  assert(south>45&&north>18&&labels.has('观察来车，过北海路'));
  assert(walkCheckpoint(route,1,places,{x,z}));
});

test('packed chapel uses separate wall, roof, window and trim finishes without changing the meshes',()=>{
  const file=readFileSync(new URL('../prebuilt/assets/chapel.glb',import.meta.url));
  const gltf=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
  function makeMaterial(name){
    return {name,color:{setHex(hex){this.value=hex;}},clone(){return makeMaterial(this.name);}};
  }
  const materials=gltf.materials.map(m=>makeMaterial(m.name)),parts=new Map();
  for(const {name,mesh} of gltf.nodes){
    const material=materials[gltf.meshes[mesh].primitives[0].material];
    const part={isMesh:true,userData:{name},material};
    finishChapel(part);
    const first=part.material;
    finishChapel(part);
    assert.equal(part.material,first,'no cloning on repeated calls');
    parts.set(name,part.material);
  }
  for(const [key,mat] of parts)assert.equal(mat.name,key);
  assert.equal(parts.get('Dusty rose render').color.value,0xcd988a);
  assert.equal(parts.get('Carved limestone').color.value,0xf2e1c5);
  assert.notEqual(parts.get('Lead glass').color.value,parts.get('Aged cornice').color.value);
  const spire=parts.get('Spire tile').color.value;
  assert((spire>>16)>(spire&255)*2);
});
