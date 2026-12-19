import assert from 'node:assert/strict';
import {cycleSpeed} from '../src/vehicles/player-bike.js';
import {WalkKeys} from '../src/ui/touch.js';

for(const electric of [false,true])for(const fps of [20,60,120]){
 const keys=new WalkKeys();
 let speed=0;
 function step(){
  const axis=keys.axis('KeyW','KeyS',keys.forward,'ArrowUp','ArrowDown');
  const before=speed;
  speed=cycleSpeed(speed,axis,keys.has('Space'),electric,true,1/fps);
  assert.ok(before*speed>=0,'direction changed without stopping');
 }
 function hold(seconds){for(let i=0;i<fps*seconds;i++)step();}
 keys.add('KeyW');hold(2);assert.ok(speed>5);
 keys.clear();keys.add('KeyS');step();assert.ok(speed>0);
 hold(3);const limit=electric?1.6:1.3;
 assert.ok(speed>=-limit&&speed< -limit+.01);
 keys.touch.add('Space');hold(1);assert.equal(speed,0);
 keys.clear();keys.forward=-.5;hold(2);assert.ok(Math.abs(speed+limit/2)<.01);
 keys.clear();hold(1);assert.equal(speed,0);
 keys.add('ArrowDown');hold(1);assert.ok(speed< -1);
 keys.clear();keys.add('ArrowUp');hold(2);assert.ok(speed>4);
}
console.log('PASS cycle reverse, braking, joystick and direction changes at 20/60/120 fps');
