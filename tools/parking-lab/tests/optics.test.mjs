import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { cars } from '../src/scenes/garage/layout.js';
import { forecast } from '../src/physics/motor.js';
import { corners } from '../src/physics/physics.js';
import { rearPixel } from '../src/camera/camera.js';

// Resolve the same checked-in Three.js in unbundled Node as in the browser build.
// With esbuild's --alias:three the two imports below are already bundled.
const vendor = new URL('../../../static/vendor/three/0.185.1/three.module.min.js', import.meta.url).href;
const hook = nodeModule.registerHooks?.({
  resolve(specifier, context, next) {
    const resolved = next(specifier==='three'?vendor:specifier,context);
    if (specifier==='three' || context.parentURL===vendor) resolved.format='module';
    return resolved;
  }
});
const { PerspectiveCamera, Vector3: V } = await import('three');
const { mirrorCamera, mirrorGeometry, rearCamera } = await import('../src/mirrors/optics.js');
hook?.deregister();

const poses = [{x:0,z:0,yaw:0},{x:4.5,z:-2,yaw:Math.PI/2},{x:-10.7,z:5.8,yaw:-2.135}];
const eyes = [];
for (const height of [-10,0,12]) for (const seat of [-14,0,14]) for (const side of [-10,0,10]) {
  eyes.push({height,seat,side});
}
const adjustments = [[0,0],[-12,-12],[12,-12],[-12,12],[12,12]];
function config(i,eye,adjustment) {
  const mirror = [[0,0],[0,0],[0,0]];
  mirror[i] = adjustment;
  return {...eye,mirror,convex:false};
}
function world(p,x,y,z) {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return new V(p.x+x*c-z*s, y, p.z+x*s+z*c);
}
function close(a,b) {
  assert.ok(Math.abs(a-b) < 1e-10, a+' != '+b);
}
// The compositor flips the render texture horizontally; screen y runs down.
function pixelError(ndc,u,v,width,height) {
  return Math.hypot(((1-ndc.x)/2-u)*width, ((1-ndc.y)/2-v)*height);
}

test('plane, reflected eye and off-axis frustum respond independently to all three seat axes', t => {
  const camera = new PerspectiveCamera();
  let views=0, minDistance=Infinity;
  for (const car of cars) for (const p of poses) for (const i of [0,1,2]) {
    const base = mirrorGeometry(p,car,config(i,{height:0,seat:0,side:0},[0,0]),i);
    const center = i===1 ? world(p,0,car.h*.85,-car.l*.075)
      : world(p,(i-1)*(car.w/2+.034),car.h*(car.id==='sealdmi'?.704:.674)-.003,(car.id==='sealdmi'?-.144:-.125)*car.l+.065);
    close(base.center.distanceTo(center),0);
    close(base.w,i===1?.276:.179);
    close(base.h,i===1?.065:.118);
    for (const [yaw,pitch] of adjustments) {
      const az = Math.atan2(base.n.x,base.n.z) + yaw*Math.PI/180;
      const el = Math.asin(base.n.y) + pitch*Math.PI/180;
      const normal = new V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
      const projections = new Set();
      for (const eye of eyes) {
        const g = mirrorGeometry(p,car,config(i,eye,[yaw,pitch]),i);
        const expected = world(p,-car.w*.21+eye.side/100,car.eye+eye.height/100,-.08-eye.seat/100);
        close(g.eye.distanceTo(expected),0);
        close(g.center.distanceTo(base.center),0);
        close(g.n.distanceTo(normal),0);
        close(g.right.length(),1); close(g.up.length(),1);
        close(g.right.dot(g.up),0);
        close(g.right.clone().cross(g.up).distanceTo(g.n),0);
        assert.ok(g.up.y>0 && g.distance>0);
        minDistance=Math.min(minDistance,g.distance);
        const mid=g.eye.clone().lerp(g.virtual,.5);
        close(mid.sub(g.center).dot(normal),0);
        close(g.eye.distanceTo(g.virtual),2*g.distance);
        close(g.eye.distanceTo(g.center),g.virtual.distanceTo(g.center));
        mirrorCamera(camera,g);
        close(camera.position.distanceTo(g.virtual),0);
        close(camera.near,g.distance);
        projections.add(camera.projectionMatrix.elements.map(x=>x.toFixed(8)).join(','));
        views++;
      }
      assert.equal(projections.size,eyes.length);
    }
  }
  t.diagnostic(JSON.stringify({views,minDistance}));
});

test('mirror rays have equal angles, preserve optical length, hit the intended pixel and clip at glass', t => {
  const camera = new PerspectiveCamera();
  let count=0, maxPixel=0, sumSq=0, maxAngle=0, maxLength=0;
  for (const car of cars) for (const p of poses) for (const i of [0,1,2]) {
    const [width,height] = i===1 ? [624,146] : [300,264];
    for (const adjust of adjustments) for (const eye of eyes) {
      const g = mirrorGeometry(p,car,config(i,eye,adjust),i);
      mirrorCamera(camera,g);
      for (const u of [0,.17,.5,.81,1]) for (const v of [0,.25,.5,.89,1]) {
        const glass=g.center.clone().addScaledVector(g.right,(u-.5)*g.w).addScaledVector(g.up,(.5-v)*g.h);
        const incident=glass.clone().sub(g.eye).normalize();
        // Compute the outgoing physical ray from the incident direction alone.
        const reflected=incident.clone().reflect(g.n);
        const fromVirtual=glass.clone().sub(camera.position).normalize();
        const a=incident.negate().angleTo(g.n), b=fromVirtual.angleTo(g.n);
        maxAngle=Math.max(maxAngle,Math.abs(a-b));
        close(glass.clone().project(camera).z,-1);
        assert.ok(glass.clone().addScaledVector(reflected,-.0001).project(camera).z < -1);
        assert.ok(glass.clone().addScaledVector(reflected, .0001).project(camera).z > -1);
        for (const distance of [.1,1.83,12]) {
          const scenePoint=glass.clone().addScaledVector(reflected,distance);
          maxLength=Math.max(maxLength,Math.abs(scenePoint.distanceTo(camera.position)-g.eye.distanceTo(glass)-distance));
          const ndc=scenePoint.project(camera);
          const error=pixelError(ndc,u,v,width,height);
          maxPixel=Math.max(maxPixel,error); sumSq+=error**2; count++;
        }
      }
    }
  }
  assert.ok(maxPixel<1e-8 && maxAngle<1e-10 && maxLength<1e-10);
  t.diagnostic(JSON.stringify({count,maxPixel,rmsPixel:Math.sqrt(sumSq/count),maxAngleRad:maxAngle,maxLengthM:maxLength}));
});

test('mirrored Three.js rear camera agrees with rearPixel on both corners throughout reverse arcs', t => {
  const camera=new PerspectiveCamera();
  let count=0, clipped=0, sumSq=0, maxPixel=0;
  for (const car of cars) for (const p of poses) {
    // The application reuses the same camera between mirrors and the rear feed.
    mirrorCamera(camera,mirrorGeometry(p,car,config(2,eyes[2],[12,-12]),2));
    rearCamera(camera,p,car);
    for (const fraction of [-1,-2/3,-1/3,0,1/3,2/3,1]) {
      const state={pose:{x:0,z:0,yaw:0},wheel:car.lock*fraction,gear:'R'};
      for (const pose of forecast(state,{obstacles:[]},car)) {
        for (const corner of corners({...pose,...car}).slice(2)) {
          const {u,v,depth}=rearPixel(car,corner);
          const point=world(p,corner.x,0,corner.z);
          close(-point.clone().applyMatrix4(camera.matrixWorldInverse).z,depth);
          const ndc=point.project(camera);
          const visible = depth>=camera.near && depth<=camera.far && u>=0 && u<=1 && v>=0 && v<=1;
          assert.equal(Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z))<=1,visible);
          if (!visible) { clipped++; continue; }
          const error=pixelError(ndc,u,v,600,330);
          maxPixel=Math.max(maxPixel,error); sumSq+=error**2; count++;
        }
      }
    }
  }
  assert.ok(count>10000 && clipped>0 && maxPixel<1e-8);
  t.diagnostic(JSON.stringify({count,clipped,maxPixel,rmsPixel:Math.sqrt(sumSq/count)}));
});
