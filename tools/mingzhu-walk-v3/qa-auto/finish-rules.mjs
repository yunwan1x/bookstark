// Deterministic guardrails for the optional street pass. Real WebGL is
// exercised by "node tests/qa_auto.mjs finish-quality" against the packed game.
import assert from 'node:assert/strict';
import {streetPass} from '../src/rendering/view-light.js';

let allocated=0,copied=0,depthOK=true,screen=null,now=100;
class RenderTarget {
 constructor(width,height,args){
   Object.assign(this,{width,height,texture:{},...args});allocated++;
 }
 dispose(){allocated--;}
}
class Matrix {
 elements=Array(16).fill(0);
 equals(m){return this.elements.every((x,i)=>m.elements[i]===x);}
 copy(m){this.elements=[...m.elements];return this;}
 clone(){return new Matrix().copy(this);}
 invert(){return this;}
}
const gl={getParameter:()=>4,FRAMEBUFFER_COMPLETE:1,checkFramebufferStatus:()=>+depthOK};
const renderer={
 domElement:{width:1100,height:680},capabilities:{maxSamples:4},
 info:{render:{frame:0}},getContext:()=>gl,setRenderTarget(v){screen=v;},
 getRenderTarget:()=>screen,initRenderTarget(){},
 copyTextureToTexture(a,b){assert.notEqual(a,b);copied++;},
 render(){this.info.render.frame++;}
};
const T={RenderTarget,Vector2:class{set(){}},Scene:class{add(){}},
 Mesh:class{},PlaneGeometry:class{},ShaderMaterial:class{},DepthTexture:class{}};
const camera={id:1,near:.25,far:650,updateMatrixWorld(){},
 matrixWorld:new Matrix(),projectionMatrix:new Matrix(),projectionMatrixInverse:new Matrix()};
camera.projectionMatrix.elements[5]=1.4;
const p=streetPass(T,renderer);
const draw=(move=false,delta=20)=>{
 const original=camera.projectionMatrix.clone();
 p.draw(camera,()=>renderer.render(),now+=delta,move);
 assert.equal(screen,null);assert.ok(original.equals(camera.projectionMatrix));
 return p.blend;
};
const waitForStill=()=>{for(let i=0;i<6;i++)draw();assert.equal(p.blend,.5);};
assert.equal(draw(),0);waitForStill();assert.ok(copied>=2);
assert.equal(allocated,2);assert.equal(draw(true),0);waitForStill();
camera.matrixWorld.elements[0]+=.0001;assert.equal(draw(),0);waitForStill();
camera.projectionMatrix.elements[5]+=.01;assert.equal(draw(),0);waitForStill();
assert.equal(draw(false,300),0);waitForStill();
assert.throws(()=>p.draw(camera,()=>{throw Error('interrupted');},now+=20,false),/interrupted/);
assert.equal(screen,null);assert.equal(camera.projectionMatrix.elements[8],0);
renderer.domElement.width=1080;assert.equal(draw(),0);assert.equal(allocated,1);
renderer.domElement.height=3200;assert.equal(draw(),0);assert.equal(allocated,0);
renderer.domElement.height=540;depthOK=false;assert.equal(draw(),0);
assert.equal(allocated,0);assert.equal(p.active,false);p.release();
console.log('Street pass OK: motion, rotation, FOV, cuts, restore, resize, pixel limit and incomplete framebuffer');
