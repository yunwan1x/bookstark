import test from 'node:test';
import assert from 'node:assert/strict';
import { cars, scenes, makeLayout } from '../src/scenes/garage/layout.js';
import { advance, assess, clearance } from '../src/physics/physics.js';

for (const [index, scene] of scenes.entries()) {
  test(scene.name + ' · geometry', () => {
    const { bays, target, obstacles, parked, exit, slot } = makeLayout(index);
    assert.equal(bays.filter(b => b.target).length, exit?0:1);
    assert.equal(bays.includes(target), !exit);
    if(exit){
      assert.ok(bays.includes(slot)&&!slot.target);
      assert.ok(target.exit && target.target);
      assert.ok(obstacles.every(o=>clearance(target,o)>0));
    }
    assert.equal(new Set(bays.map(b => b.id)).size, bays.length);
    for (const car of parked) {
      assert.ok(obstacles.includes(car));
      assert.ok(clearance(car, target) > 0);
      for (const other of obstacles) {
        if (other !== car) assert.ok(clearance(car, other) > 0, 'obstacles overlap');
      }
    }
  });
  for (const car of cars) {
    test(scene.name + ' · ' + car.name, () => {
      const { start, route, target, obstacles, narrowLane, outdoor, exit } = makeLayout(index, car);
      if(!outdoor)assert.deepEqual(route.map(step=>Math.sign(step.ds)),narrowLane
        ? (exit?[1,-1,1,1]:[-1,-1,1,-1]) : route.map(()=>-1));
      else assert.ok(route.length>=3);
      let pose = start;
      let minGap = Infinity;
      for (const step of route) {
        assert.ok(Math.abs(step.wheel) <= car.lock);
        assert.ok(Number.isFinite(step.ds));
        const count = Math.ceil(Math.abs(step.ds) / .01);
        for (let i = 0; i <= count; i++) {
          if (i > 0) pose = advance(pose, car, step.wheel, step.ds / count);
          const body = {...pose, w:car.w, l:car.l};
          for (const obstacle of obstacles) {
            minGap = Math.min(minGap, clearance(body, obstacle));
          }
        }
      }
      assert.ok(minGap > .10, 'sampled body gap in metres: ' + minGap);
      const parked = assess(pose, car, target);
      assert.ok(parked.inside);
      assert.ok(Math.abs(parked.angle) < 1e-8);
      assert.ok(Math.hypot(parked.lateral, parked.longitudinal) < 1e-8);
    });
  }
}
