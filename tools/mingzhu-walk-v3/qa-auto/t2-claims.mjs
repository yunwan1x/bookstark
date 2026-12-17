import {test} from 'node:test';
import assert from 'node:assert/strict';
import {claimPose} from '../src/airport/terminal-fitout.js';
const pi=Math.PI,phase=.143,omega=2*pi,lap=4*(10.37+2.22-2*.65)+omega*.65;
const speed=lap/omega*phase,r=.65,trackZ=2.22-r;
const close=(a,b,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<=epsilon,a+' != '+b);
const corners=[[-.168,-.111],[-.168,.111],[.168,-.111],[.168,.111]];
// Body is .336 x .20, side pocket extends to z=.111. Conservative symmetric
// footprint when rotated about +Y. Check the entire footprint too via its disk.
const bodyRadius=Math.hypot(.168,.111);
const metalGap=(x,z)=>Math.hypot(Math.max(0,Math.abs(x)-9.5),Math.max(0,Math.abs(z)-1.58));
const rimGap=(x,z)=>Math.min(11-Math.abs(x),2.83-Math.abs(z));

test('36,000 poses: four corners, full envelope, steel island and outer rim',()=>{
 let steel=Infinity,rim=Infinity;
 for(let i=0;i<36000;i++){
  const [x,z,yaw]=claimPose(i*omega/36000),c=Math.cos(yaw),s=Math.sin(yaw);
  assert.ok(metalGap(x,z)>bodyRadius&&rimGap(x,z)>bodyRadius);
  for(const [u,v] of corners){
   const X=x+c*u+s*v,Z=z-s*u+c*v;
   steel=Math.min(steel,metalGap(X,Z));rim=Math.min(rim,rimGap(X,Z));
  }
 }
 assert.ok(steel>.43&&rim>.40);
 console.log('minimum sampled corner margins (m)',{steel,rim});
});

test('four axes, +Z tangent, continuous yaw and equal speed even at joins',()=>{
 const axes=[[10.37,0],[0,2.22],[-10.37,0],[0,-2.22],[10.37,0]];
 for(const [i,[u,w]] of axes.entries()){
  const [x,z,yaw]=claimPose(i*pi/2);
  close(x,u);close(z,w);close(yaw,-i*pi/2);
 }
 const steps=7200,h=1e-6,angles=Array.from({length:steps},(_,i)=>omega*i/steps);
 for(let k=-2;k<4;k++)for(const distance of [0,trackZ,trackZ+r*pi/2,lap/4]){
  for(const sign of [-1,1])angles.push(k*pi+sign*omega*distance/lap);
 }
 for(const a of angles){
  const [x0,z0,y0]=claimPose(a-h),[x1,z1,y1]=claimPose(a+h);
  const [x,z,yaw]=claimPose(a),[u,w,t]=claimPose(a+omega);
  close(u,x);close(w,z);close(t,yaw-omega);
  const dx=x1-x0,dz=z1-z0,ds=Math.hypot(dx,dz);
  close(ds/(2*h),lap/omega,1e-7);
  close(dx/ds,Math.sin(yaw),4e-6);close(dz/ds,Math.cos(yaw),4e-6);
  assert.ok(Math.abs(y1-y0)<=2*h*lap/omega/r+1e-10);
 }
});

test('nine equally phased cases: 30/60 Hz frames, seam crossings, full lap and after 24 h',()=>{
 let gap=Infinity;
 for(const fps of [30,60])for(const start of [0,86400]){
  const dt=1/fps,arc=speed*dt;
  for(let i=0;i<=Math.ceil(omega/phase*fps);i++){
   const a=(start+i*dt)*phase;
   for(let j=0;j<9;j++){
    const b=a+j*omega/9,[x,z,yaw]=claimPose(b),[u,w,t]=claimPose(b+phase*dt);
    const chord=Math.hypot(x-u,z-w);
    assert.ok(chord<=arc+1e-9&&chord>=2*r*Math.sin(arc/(2*r))-1e-9);
    assert.ok(t<=yaw+1e-9&&t>=yaw-arc/r-1e-9);
    const [nx,nz]=claimPose(b+omega/9);
    gap=Math.min(gap,Math.hypot(nx-x,nz-z));
   }
  }
 }
 assert.ok(gap>2*bodyRadius);
 console.log('metres/lap, seconds/lap, metres/second, min adjacent centres',{lap,period:omega/phase,speed,gap});
});
