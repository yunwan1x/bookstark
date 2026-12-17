import assert from 'node:assert/strict';
import {airportFlight,flightRunway,extendedRunway} from '../src/airport/airport-flight.js';
import {expandMap} from '../src/world/map-paths.js';
import {readFileSync as read} from 'node:fs';
const data=expandMap(JSON.parse(read('release/assets/district.json')),read('release/assets/district-paths.bin'));
const runway=flightRunway(extendedRunway(data.luogangMap.runway));
for(const dt of [.05,1/60]){
 const sim=airportFlight(runway,32),p=sim.p;
 const advance=(seconds,command)=>{for(let j=0;j<Math.round(seconds/dt);j++)sim.step(dt,command);};
 advance(55,{throttle:1,pitch:1});assert.ok(!p.ground&&p.altitude>250);
 sim.toggle('gear');const dir=p.heading;
 advance(63,{});assert.ok(runway.locate(p.x,p.z)[0]<-4500&&p.heading===dir);
 const level=p.altitude;advance(4,{bank:1});assert.ok(p.altitude<level&&p.heading>dir);
 advance(8,{pitch:-1});assert.ok(p.climb<0);
 sim.reset();advance(60,{throttle:1});assert.ok(p.ground&&p.lastLanding?.hard);
 // Simulate a short final over the actual runway, then brake to a stop.
 for(const gear of [true,false]){
  sim.reset();Object.assign(p,{speed:71,altitude:9,ground:false,brake:false,gear,gearTravel:+gear});
  advance(4,{pitch:-1});assert.ok(p.ground&&p.lastLanding.paved);
  assert.equal(p.lastLanding.hard,!gear);
  advance(20,{brake:true});assert.ok(p.speed<.001);
 }
 const ride=airportFlight(runway,32,true);
 for(let i=0;i<180/dt;i++)ride.step(dt);
 assert.ok(!ride.p.ground&&ride.p.altitude>50);
 console.log('Passed takeoff, free flight, bank, descent, overrun, landing and passenger flight at',1/dt,'Hz');
}
