import test from 'node:test';
import assert from 'node:assert/strict';
import { rearSpec, rearPixel } from '../src/camera/camera.js';
import { cars } from '../src/scenes/garage/layout.js';
import { forecast } from '../src/physics/motor.js';
import { corners } from '../src/physics/physics.js';

const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-11, a + ' != ' + b);
const visible = ({u,v,depth}) => depth >= .045 && depth <= 80 &&
  u >= 0 && u <= 1 && v >= 0 && v <= 1;

// Construct the ray independently from the physical aim point and a 600×330
// pixel sensor. No call to rearSpec or camera pitch trigonometry here.
function intersect(car,u,v,y = 0) {
  const height = .54 * car.h, back = car.l/2 + .02;
  const length = Math.hypot(height - .04, 1.67);
  const forwardY = (.04 - height) / length, forwardZ = 1.67 / length;
  const focal = 300 / Math.tan(58 * Math.PI/180);
  const dx = (600*u - 300)/focal, down = (330*v - 165)/focal;
  const dy = forwardY - down * forwardZ;
  const dz = forwardZ + down * forwardY;
  const distance = (y - height) / dy;
  return {x:dx * distance, z:back + dz * distance, depth:distance};
}

test('rear camera centre, handedness after mirroring, vertical direction and depth', () => {
  for (const car of cars) {
    const {height,back,hfov,aspect} = rearSpec(car);
    close(hfov,116*Math.PI/180);
    close(aspect,600/330);
    const z = car.l/2 + .02 + 1.67;
    const aim = rearPixel(car,{x:0,y:.04,z});
    close(aim.u,.5);
    close(aim.v,.5);
    close(aim.depth,Math.hypot(.54*car.h - .04,1.67));
    const left = rearPixel(car,{x:-.7,z}), right = rearPixel(car,{x:.7,z});
    assert.ok(left.u < .5 && right.u > .5);
    close(left.u + right.u,1);
    close(left.v,right.v);
    assert.ok(left.v > aim.v && rearPixel(car,{x:0,y:height,z}).v < aim.v);
    const farther = rearPixel(car,{x:.7,z:back+4});
    assert.ok(farther.u < right.u && farther.v < right.v);
  }
});

test('image edges, off-sensor and near/far clipping, blind ground and pinhole plane', () => {
  for (const car of cars) {
    const {height,back} = rearSpec(car);
    for (const u of [-.001,0,.5,1,1.001]) {
      for (const v of [.42,.6,1,1.001]) {
        const ground = intersect(car,u,v);
        const p = rearPixel(car,ground);
        close(p.u,u); close(p.v,v); close(p.depth,ground.depth);
        if (u < 0 || u > 1 || v > 1) assert.ok(!visible(p));
      }
    }
    const tooHigh = rearPixel(car,{x:0,y:height+1,z:back+1});
    assert.ok(tooHigh.v < 0 && !visible(tooHigh));
    const tooClose = rearPixel(car,{x:0,z:back+.1});
    assert.ok(tooClose.v > 1 && !visible(tooClose));
    for (const z of [back-1,back]) {
      const p = rearPixel(car,{x:0,y:height,z});
      assert.ok(p.depth <= 0 && !visible(p));
      assert.ok(Number.isNaN(p.u) && Number.isNaN(p.v));
    }
    assert.ok(!visible(rearPixel(car,{x:0,y:height,z:back+.03})));
    assert.ok(!visible(rearPixel(car,{x:0,z:back+100})));
  }
});

test('rear corners of reverse forecasts agree with independent ground rays and circular arcs', t => {
  let count=0, clipped=0, sumSq=0, max=0;
  const quantized=[[],[],[]];
  const start={x:4.13,z:-.75,yaw:1.17};
  const c=Math.cos(start.yaw), s=Math.sin(start.yaw);
  for (const car of cars) for (const fraction of [-1,-2/3,-1/3,0,1/3,2/3,1]) {
    const wheel=car.lock*fraction;
    const radius=car.wb/Math.tan(wheel/car.ratio*Math.PI/180);
    const poses=forecast({pose:start,wheel,gear:'R'},{obstacles:[]},car);
    assert.equal(poses.length,101);
    for (const [i,pose] of poses.entries()) {
      const rear=corners({...pose,w:car.w,l:car.l}).slice(2);
      const travel=i*.08, yaw=-travel/radius;
      const pixels=rear.map(({x,z})=>rearPixel(car,{
        x:(x-start.x)*c+(z-start.z)*s,
        z:(z-start.z)*c-(x-start.x)*s,
      }));
      if (i===25) {
        assert.ok(pixels[0].u > pixels[1].u);
        const mean=(pixels[0].u + pixels[1].u)/2;
        if (wheel) assert.ok((mean-.5)*wheel > 0);
        else close(mean,.5);
      }
      for (const [j,pixel] of pixels.entries()) {
        if (!visible(pixel)) { clipped++; continue; }
        const point=intersect(car,pixel.u,pixel.v);
        close(point.depth,pixel.depth);
        // Rotate each initial corner about the instantaneous turn centre.
        const side=(j===0?1:-1)*car.w/2;
        const x=wheel ? radius+(side-radius)*Math.cos(yaw)-car.rear*Math.sin(yaw) : side;
        const z=wheel ? car.l/2-car.rear+(side-radius)*Math.sin(yaw)+car.rear*Math.cos(yaw)
                      : car.l/2+travel;
        const err=Math.hypot(point.x-x,point.z-z);
        max=Math.max(max,err);
        sumSq+=err*err;
        count++;
        // Estimate only the loss from reading a single 600×330 pixel centre.
        // The rendered line has a finite width and may also be resampled.
        const sample=intersect(car,(Math.floor(pixel.u*600)+.5)/600,
                                   (Math.floor(pixel.v*330)+.5)/330);
        const distance=z-(car.l/2+.02);
        quantized[distance<2?0:distance<4?1:2].push(Math.hypot(sample.x-x,sample.z-z));
      }
    }
  }
  assert.ok(count>3000 && clipped>0);
  assert.ok(max<1e-10);
  t.diagnostic('Ideal continuous coordinates, metres: '+JSON.stringify({
    count,clipped,max,rms:Math.sqrt(sumSq/count)
  }));
  for (const [i,errors] of quantized.entries()) {
    errors.sort((a,b)=>a-b);
    const rms=Math.sqrt(errors.reduce((sum,e)=>sum+e*e,0)/errors.length);
    t.diagnostic('600×330 pixel-centre rounding only, metres: '+JSON.stringify({
      behindLens:['<2','2 to <4','>=4'][i],count:errors.length,rms,
      p95:errors[Math.ceil(errors.length*.95)-1],max:errors.at(-1)
    }));
  }
});
