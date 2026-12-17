import assert from 'node:assert/strict';
import {haulPose} from '../src/commerce/commercial.js';
import {followSpeed} from '../src/traffic/traffic-flow.js';
import {contactSystem} from '../src/traffic/drive-impact.js';
const tractor=(x,z,heading=0)=>({x,z,heading,halfWidth:1.245,halfLength:3.46,y:0,speed:0});
for(const length of [13,12.192]){
  const first=haulPose(tractor(0,0),null,length);
  const follower=tractor(0,-19);
  assert.ok(followSpeed(follower,first)<followSpeed(follower,tractor(0,0)));
  assert.equal(followSpeed(tractor(7,-19),first),Infinity);
  const impact=contactSystem(),actor={profile:{mass:24600},position:first};
  impact.frame(.05,{driving:true,x:0,z:0},()=>true);
  impact.hit(actor,first,'truck',follower,24);impact.vehicle(actor,'position');
  assert.notEqual(actor.position,first);
  assert.equal(Math.abs(Math.hypot(actor.position.x-actor.position.trailer.x,actor.position.z-actor.position.trailer.z)-(length/2+.63))<1e-6,true);
  impact.reset('position');assert.equal(actor.position,first);
  for(const direction of [-1,1]){
    let prev=first,max=0;
    for(let i=0;i<440;i++){
      const a=Math.min(Math.PI/2,i*.0175),s=direction*Math.sin(a),c=Math.cos(a);
      const p=haulPose(tractor(direction*(12*(1-c)+Math.max(0,i*.0175-Math.PI/2)*12),12*Math.sin(a),direction*a),prev,length);
      const t=p.trailer,h=length/2-1.28;
      assert.ok(Math.hypot(p.x-1.91*s-h*Math.sin(t.heading)-t.x,p.z-1.91*c-h*Math.cos(t.heading)-t.z)<1e-6);
      assert.ok(Math.hypot(t.x-prev.trailer.x,t.z-prev.trailer.z)<.26);
      const stop=haulPose({...p},p,length).trailer;
      assert.ok(Math.abs(stop.heading-t.heading)<1e-10&&Math.hypot(stop.x-t.x,stop.z-t.z)<1e-10);
      max=Math.max(max,Math.abs(p.heading-t.heading));prev=p;
    }
    assert.ok(max>.4&&max<1.26);
    assert.ok(Math.abs(prev.heading-prev.trailer.heading)<.002);
    const reset=haulPose(tractor(234,235,.9),prev,length);
    assert.equal(reset.trailer.heading,.9);
  }
}
console.log('PASS 1,760 articulated moves, both lengths and turn directions, axle lag, hitch, braking, impact and respawn.');
