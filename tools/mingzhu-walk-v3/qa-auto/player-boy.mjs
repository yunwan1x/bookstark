import assert from 'node:assert/strict';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {residentSelector, residentProfiles} from '../src/characters/cartoon-population.js';
import {cartoonRig,makeCartoonMesh} from '../src/characters/cartoon-mesh.js';
import {indoorView} from '../src/ui/camera-modes.js';

const pick=residentSelector(),styles=Array.from({length:4},(_,i)=>pick(i,false,'player'));
assert.equal(new Set(styles.map(l=>l.cut)).size,4);
assert.equal(residentProfiles.filter(l=>l.schoolbag).length,4);
for(const look of styles){
  assert.equal(look.years,7);
  assert.ok(look.child&&look.gender==='male'&&look.schoolbag);
  const rig=cartoonRig(look);
  assert.deepEqual(rig.face.features,cartoonRig(styles[0]).face.features);
  for(const detail of [.59,.88]){
    const mesh=makeCartoonMesh(T,look,rig,detail);
    mesh.computeBoundingBox();
    const height=mesh.boundingBox.max.y*.70;
    assert.ok(height>1.18&&height<1.32);
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
    mesh.dispose();
  }
}
const scene=new T.Scene(),camera=new T.PerspectiveCamera();
camera.position.set(0,4.62,0);
const draw=indoorView(T,()=>{throw Error('Unexpected mesh in first person');});
draw(()=>assert.ok(Math.abs(camera.position.y-4.1)<.001),scene,camera,
  {height:1.62,time:0,first:true,look:{pan:0,nod:0}});
assert.equal(camera.position.y,4.62);
console.log('PASS 4 outfits, same face, child proportions and indoor camera restoration');
