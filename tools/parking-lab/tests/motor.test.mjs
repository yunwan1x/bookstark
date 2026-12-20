import test from 'node:test';
import assert from 'node:assert/strict';
import { angles, assess, clearance } from '../src/physics/physics.js';
import { cars, makeLayout, scenes } from '../src/scenes/garage/layout.js';
import { obstacleContour } from '../src/physics/vehicle-outline.js'
import { createState, shiftGear, step, demoFrames, forecast } from '../src/physics/motor.js';

const car = cars[0], straight = makeLayout(1, car);
const close = (a,b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test('optional mirror footprints include both vehicles and rotate with the car', () => {
  const start = {x:0, z:0, yaw:Math.PI/2};
  for (const side of [-1, 1]) {
    const other = {...car, ...start, z:side*(car.w + .3)};
    const layout = {start, obstacles:[other], parked:[other]};
    close(createState(layout, car).gap, .3);
    layout.includeMirrors = true;
    close(createState(layout, car).gap, .3 - 2*.1355);
    other.x = 1;
    close(createState(layout, car).gap, .3 - .1355);
    other.x = 0;
    other.z = side*(car.w + .25);
    assert.equal(createState(layout, car).gap, 0);
  }
});

test('a pillar beside the body can stop a mirror in preview and live driving', () => {
  const pillar = {x:car.w/2 + .12, z:1, w:.1, l:.2};
  const layout = {start:{x:0,z:0,yaw:0}, obstacles:[pillar], includeMirrors:true};
  const s = createState(layout, car);
  const path = forecast(s, layout, car);
  assert.ok(path.length > 1 && path.length < 101);
  step(s, layout, car, {gas:true}, 2);
  assert.ok(s.hit && s.gap < .000001);
  assert.ok(clearance({...s.pose, ...car}, pillar) > .06);
  assert.ok(s.pose.z - path.at(-1).z < .08);
});

for (const [index, scene] of scenes.entries()) {
  for (const vehicle of cars) {
    test(`${scene.name} · ${vehicle.name} · demo clears both mirrors`, () => {
      const layout = makeLayout(index, vehicle);
      layout.includeMirrors = true;
      const min = Math.min(...demoFrames(layout, vehicle).map(f => f.gap));
      assert.ok(min > .09, 'mirror-inclusive gap in metres: ' + min);
    });
  }
}

test('preview defaults to reverse, stops before the wall, and never moves the car', () => {
  const s = createState(straight, car);
  const path = forecast(s, straight, car);
  assert.deepEqual(s, createState(straight, car));
  assert.deepEqual(path[0], s.pose);
  for (const gear of ['P','N']) assert.deepEqual(forecast({...s,gear},straight,car), []);
  const wallGap = 9.1 - car.l/2 - path.at(-1).z;
  assert.ok(wallGap > 0 && wallGap <= .08);
  step(s, straight, car, {gas:true}, 5);
  assert.ok(s.hit && s.pose.z - path.at(-1).z < .08);
  assert.equal(forecast(s, straight, car).length, 1);
  s.gear = 'D';
  assert.ok(forecast(s, straight, car).length > 1);
});

for (const wheel of [-540,-360,-180,180,360,540]) {
  test(`preview, Ackermann radii and forward/reverse motion at ${wheel}°`, () => {
    for (const vehicle of cars) {
      const {wb, ratio, lock, l, rear, track} = vehicle;
      const effective = Math.sign(wheel) * Math.min(Math.abs(wheel), lock);
      const radius = wb / Math.tan(effective / ratio * Math.PI / 180);
      const {left, right} = angles(vehicle, wheel);
      close(1/Math.tan(left) - 1/Math.tan(right), track / wb);
      close(wb/Math.tan(right) + track/2, radius);
      // Start at yaw zero with the rear axle at (0,0) and turn centre (radius,0).
      const offset = l/2 - rear;
      const open = {start:{x:0, z:-offset, yaw:0}, obstacles:[]};
      for (const dir of [-1, 1]) {
        const s = {...createState(open, vehicle), wheel, gear:dir < 0 ? 'R' : 'D',
                   hold:false, v:dir * 7/3.6};
        const path = forecast(s, open, vehicle);
        assert.equal(path.length, 101);
        for (let i = 1; i < path.length; i++) {
          step(s, open, vehicle, {gas:true}, .08 / Math.abs(s.v));
          const {x,z,yaw} = path[i];
          close(s.pose.x, x);
          close(s.pose.z, z);
          close(s.pose.yaw, yaw);
          close(yaw, dir * i * .08 / radius);
          close(Math.hypot(x - offset*Math.sin(yaw) - radius,
                           z + offset*Math.cos(yaw)), Math.abs(radius));
        }
        s.gear = dir < 0 ? 'D' : 'R';
        const back = forecast(s, open, vehicle);
        for (let i = 0; i < path.length; i++) {
          const p = path[100-i];
          close(back[i].x, p.x);
          close(back[i].z, p.z);
          close(back[i].yaw, p.yaw);
        }
      }
    }
  });
}

test('hold, creep, braking priority and P interlock', () => {
  const s = createState(straight, car);
  const drive = (input, dt) => step(s, straight, car, {creep:true, ...input}, dt);
  drive({}, 2);
  assert.deepEqual(s.pose, straight.start);
  drive({gas:true}, .1);
  assert.ok(!s.hold && s.v < 0);
  drive({}, 1);
  close(s.v, -2.5 / 3.6);
  drive({gas:true, brake:true}, .5);
  assert.ok(s.v === 0 && s.hold);
  const stopped = {...s.pose};
  drive({}, 1);
  s.gear = 'P';
  drive({gas:true}, 1);
  assert.deepEqual(s.pose, stopped);
});

test('pending throttle and nonzero velocity each block a gear change', () => {
  const s = createState(straight, car);
  for (const gear of ['D', 'N', 'P', 'R']) {
    const before = structuredClone(s);
    assert.match(shiftGear(s, gear, true), /松开油门/);
    assert.deepEqual(s, before);
    assert.equal(shiftGear(s, gear, false, true), undefined);
    assert.equal(s.gear, gear);
    assert.ok(s.hold);
    step(s, straight, car, {creep:true}, .3);
    assert.deepEqual(s.pose, before.pose);
    if (gear==='P' || gear==='N') continue;
    step(s, straight, car, {gas:true}, .1);
    assert.ok(gear==='D' ? s.v>0 : s.v<0);
    const rolling = structuredClone(s);
    assert.match(shiftGear(s, 'P', false), /停稳/);
    assert.deepEqual(s, rolling);
    step(s, straight, car, {brake:true}, .1);
    assert.ok(s.hold && !s.v);
  }
});

test('leaving Park needs the currently held service brake, not merely a stopped vehicle or auto-hold', () => {
  for (const gear of ['N','R','D']) {
    const parked={...createState(straight,car),gear:'P'};
    for(const brake of [undefined,false]){
      const s=structuredClone(parked);
      assert.match(shiftGear(s,gear,false,brake),/踩住刹车/);
      assert.deepEqual(s,parked);
      step(s,straight,car,{gas:true,creep:true},.25);
      assert.equal(s.gear,'P');
      assert.equal(s.v,0);assert.deepEqual(s.pose,parked.pose);
    }
    const s=structuredClone(parked);
    assert.match(shiftGear(s,gear,true,true),/松开油门/);
    assert.equal(shiftGear(s,gear,false,true),undefined);
    assert.equal(s.gear,gear);
    assert.equal(s.hold,true);
    assert.deepEqual(s.pose,parked.pose);
    step(s,straight,car,{gas:true,creep:true},.25);
    assert.equal(Math.sign(s.v),gear==='D'?1:gear==='R'?-1:0);
  }
});

test('the open aisle permits accelerating to the speed limit', () => {
  const aisle = makeLayout(0, car), s = createState(aisle, car);
  s.gear = 'D';
  step(s, aisle, car, {gas:true}, 2);
  close(s.v, 7 / 3.6);
  step(s, aisle, car, {creep:false}, 3);
  assert.equal(s.v, 0);
});

test('steering can be held, is limited by lock, and recentres gradually', () => {
  const s = createState(straight, car);
  step(s, straight, car, {steering:-1}, 3);
  assert.equal(s.wheel, -car.lock);
  step(s, straight, car, {}, .8);
  assert.equal(s.wheel, -car.lock);
  step(s, straight, car, {center:true}, .25);
  close(s.wheel, -car.lock + 90);
  step(s, straight, car, {center:true}, 2);
  assert.equal(s.wheel, 0);
  assert.deepEqual(s.pose, straight.start);
});

test('collision at the back wall, no penetration, and escape in D', () => {
  const s = createState(straight, car);
  step(s, straight, car, {gas:true}, 5);
  assert.ok(s.hit && s.hold && s.v === 0);
  assert.ok(s.gap > 0 && s.gap < .000001);
  close(s.gap, 9.1 - car.l / 2 - s.pose.z);
  const z = s.pose.z;
  s.gear = 'D';
  step(s, straight, car, {gas:true}, .3);
  assert.ok(!s.hit && s.pose.z < z && s.gap > .05);
});

test('coasting to a stop produces the same distance at different frame rates', () => {
  const run = n => {
    const s = createState(straight, car);
    for (let i = 0; i < n; i++) step(s, straight, car, {gas:true}, 1.7 / n);
    for (let i = 0; i < n; i++) step(s, straight, car, {}, 2.5 / n);
    assert.equal(s.v, 0);
    assert.equal(s.hold, true);
    const stopped = {...s.pose};
    step(s, straight, car, {creep:true}, .3);
    assert.deepEqual(s.pose, stopped);
    return s.pose.z;
  };
  close(run(1), run(101));
});

for (const [index, scene] of scenes.entries()) {
  test(scene.name + ' · timed demo for all three vehicles', () => {
    for (const vehicle of cars) {
      const layout = makeLayout(index, vehicle);
      layout.includeMirrors = false; // independent body and steered-tyre clearance check
      // The generic training cars still use a rectangular envelope.
      // Use the solid footprints of neighbours and round stone posts.
      // Independently check all four rectangle corners and steered tyres.
      const obstacles=layout.obstacles.map(o=>obstacleContour(layout,o))
      const frames = demoFrames(layout, vehicle);
      assert.deepEqual(frames[0], {...createState(layout, vehicle), t:0});
      for (let i = 1; i < frames.length; i++) {
        const f = frames[i], prev = frames[i-1], dt = f.t - prev.t;
        assert.ok(dt > 0 && dt <= .05);
        assert.ok(Math.abs(f.wheel - prev.wheel) <= 360*dt + 1e-9);
        assert.ok(Math.abs(f.v) <= 1.2 && Math.abs(f.v - prev.v) <= dt + 1e-9);
        assert.ok(f.gap > .1 && !f.hit);
        const body = {...f.pose, w:vehicle.w, l:vehicle.l};
        const r = vehicle.suv ? .355 : .32, {left,right}=angles(vehicle,f.wheel);
        const makeTires = h => [-1,1].map(side=>{
          const dx = side*vehicle.track/2, dz = vehicle.l/2-vehicle.rear-vehicle.wb;
          const s = Math.sin(f.pose.yaw), c = Math.cos(f.pose.yaw);
          const l = h < r ? 2*Math.sqrt(Math.max(0, r*r - (r - h)**2)) : 2*r;
          return {x:f.pose.x+c*dx-s*dz,z:f.pose.z+s*dx+c*dz,w:.67*r,l,
                  yaw:f.pose.yaw+(side>0?right:left)};
        });
        close(f.gap, Math.min(...obstacles.flatMap(o=>[body,...makeTires(o.h??Infinity)].map(b=>clearance(b,o)))));
      }
      const end = frames.at(-1), parked = assess(end.pose, vehicle, layout.target);
      assert.ok(end.gear === 'P' && end.wheel === 0 && end.v === 0 && end.hold);
      assert.ok(parked.inside);
      close(parked.angle, 0);
      close(Math.hypot(parked.lateral, parked.longitudinal), 0);
    }
  });
}
