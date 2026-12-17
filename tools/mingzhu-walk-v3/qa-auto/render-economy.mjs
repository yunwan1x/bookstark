import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pixelRatio,surveyStream} from '../src/core/render-budget.js';

test('economy limits 3D pixels without changing high quality or photo dimensions',()=>{
  for(const [w,h,dpr,mobile] of [[1280,720,1,false],[1920,1080,1,false],[1440,900,2,false],[390,844,3,true]]){
    const normal=pixelRatio(w,h,dpr,mobile,true,.8);
    const eco=pixelRatio(w,h,dpr,mobile,true,.8,true);
    assert(eco<normal);
    assert(Math.max(w,h)*eco<=960);
    assert(Math.min(w,h)*eco<=600);
    assert.equal(pixelRatio(w,h,dpr,mobile,false,.8,true),pixelRatio(w,h,dpr,mobile,false));
  }
  assert.equal(pixelRatio(1280,720,1,false,true,.8,true),.6);
});

function streamFixture(){
 const built=[];
 const stream=surveyStream([0,0],jobs=>built.push(...jobs));
 for(const x of [1000,1450,2110]){
  assert(stream.defer([[x,0],[x+1,0],[x+1,1]],x,0));
 }
 return {stream,built};
}
test('economy only prepares nearby survey geometry; toggling refreshes the same location',()=>{
 const {stream,built}=streamFixture();
 stream.update(700,0,0,0,false,true);
 assert(built.includes(1000));
 assert(!built.includes(2110));
 stream.update(700,0,0,0,false,false);
 assert(built.includes(2110));
 assert.equal(stream.pending,0);
});
test('arrival and overview still prepare distant street geometry',()=>{
 const {stream,built}=streamFixture();
 stream.arrive(2110,0);
 assert.deepEqual(built,[2110]);
 stream.update(0,0,0,0,true,true);
 assert.equal(stream.pending,0);
 assert.equal(new Set(built).size,3);
});
