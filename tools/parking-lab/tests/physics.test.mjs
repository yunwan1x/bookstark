import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, angles, corners, clearance, assess } from '../src/physics/physics.js';

const car = { w: 1.8, l: 4.6, rear: 0.9, wb: 2.75, track: 1.54, ratio: 15, lock: 540 };
const start = { x: 0, z: 0, yaw: 0 };
const radius = 5;
const steering = Math.atan(car.wb / radius) * 180 / Math.PI * car.ratio;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('front wheel axes meet on the rear axle and respect steering lock', () => {
  const { left, right } = angles(car, steering);
  close(car.wb / Math.tan(left) - car.track / 2, radius);
  close(car.wb / Math.tan(right) + car.track / 2, radius);
  close(angles(car, -steering).left, -right);
  assert.deepEqual(angles(car, 1000), angles(car, car.lock));
  assert.deepEqual(angles(car, 0), { left: 0, right: 0 });
});

test('straight, tiny steering and exact forward/reverse quarter circles', () => {
  assert.deepEqual(advance(start, car, 0, -3), { x: 0, z: 3, yaw: 0 });
  close(advance(start, car, 1e-12, 4).z, -4);
  const offset = car.l / 2 - car.rear;
  for (const sign of [-1, 1]) {
    const ds = sign * radius * Math.PI / 2;
    const p = advance(start, car, steering, ds);
    close(p.yaw, sign * Math.PI / 2);
    close(p.x, radius + sign * offset);
    close(p.z, offset - sign * radius);
    const back = advance(p, car, steering, -ds);
    for (const key of Object.keys(start)) close(back[key], start[key]);
  }
});

test('whole manoeuvre and 100 substeps agree', () => {
  const p = { x: 2, z: -3, yaw: 1.1 };
  let q = p;
  for (let i = 0; i < 100; i++) q = advance(q, car, -350, -.07);
  const end = advance(p, car, -350, -7);
  for (const key of Object.keys(start)) close(q[key], end[key]);
});

test('corner order follows clockwise yaw', () => {
  const points = corners({ x: 0, z: 0, yaw: Math.PI / 2, w: 2, l: 4 });
  [[2, -1], [2, 1], [-2, 1], [-2, -1]].forEach(([x,z], i) => {
    close(points[i].x, x);
    close(points[i].z, z);
  });
});

test('touching, containment, crossed edges, diagonal and rotated gaps', () => {
  const a = { x: 0, z: 0, w: 2, l: 4 };
  const cases = [
    [{ ...a, x: 2 }, 0],
    [{ ...a, w: .5, l: .5 }, 0],
    [{ ...a, yaw: Math.PI / 2 }, 0],
    [{ ...a, x: 5, z: 8 }, 5],
    [{ ...a, x: 4, yaw: Math.PI / 4 }, 3 - 3 / Math.sqrt(2)],
    [{ ...a, x: 3.4, yaw: -Math.PI / 2 }, .4],
  ];
  for (const [b, gap] of cases) {
    close(clearance(a, b), gap);
    close(clearance(b, a), gap);
  }
});

test('bay orientation, signed errors, full containment and heading wrap', () => {
  const bay = { x: 2, z: 4, yaw: Math.PI / 2, w: 2.5, l: 5.2 };
  const p = { x: 2.3, z: 3.7, yaw: bay.yaw };
  const result = assess(p, car, bay);
  assert.ok(result.inside);
  close(result.lateral, -.3);
  close(result.longitudinal, .3);
  assert.ok(!assess({ ...p, yaw: bay.yaw + .1 }, car, bay).inside);
  close(assess({ ...p, yaw: bay.yaw + Math.PI }, car, bay).angle, 180);
  close(assess({ ...p, yaw: bay.yaw + Math.PI * 1.5 }, car, bay).angle, -90);
});
