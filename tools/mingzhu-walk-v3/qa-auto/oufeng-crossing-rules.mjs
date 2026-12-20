import test from 'node:test';
import assert from 'node:assert/strict';
import {junctionSites,oufengD1Zebra} from '../src/roads/junction-sites.js';
import {crossingEnvelope} from '../src/traffic/traffic-flow.js';

test('the upstream Oufeng stop line protects the existing D1 zebra, not a second simulated crossing',()=>{
  const b=oufengD1Zebra;
  const [x,z,yaw,width,inbound,,axis,,paint,,authored]=junctionSites[0][1];
  assert.equal(authored,b);
  assert.equal(axis,0);
  assert.equal(paint,3); // keep working pedestrian signals and a visible stop line
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const at=(u,v)=>[x+cos*u+sin*v,z-sin*u+cos*v];
  for(const u of [-inbound/2,inbound/2]){
    for(const v of [-.18,.18]){
      const [sx,sz]=at(u,v);
      assert.ok(sx>b.west&&sx<b.east&&sz<b.north-.75);
    }
  }
  for(const u of [-(width-inbound)/2-width/2, -(width-inbound)/2+width/2]){
    const [px,pz]=at(u,-3.14);
    assert.ok(px>b.west&&px<b.east&&pz>b.north&&pz<b.south);
  }
  // A vehicle with the actual obstructing utility's body and heading can
  // stop with its head at the line without any part intersecting the zebra.
  const halfLength=2.7376,halfWidth=1.0504;
  const [vx,vz]=at(0,halfLength+.10);
  assert.equal(crossingEnvelope(b,{x:vx,z:vz,y:0,heading:yaw-Math.PI,halfLength,halfWidth}),false);
});
