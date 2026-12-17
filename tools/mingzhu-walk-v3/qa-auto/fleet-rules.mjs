import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roadProfile,dutyFor,propulsion,districtRole} from '../src/vehicles/road-fleet.js';
import {livery,markPaint,forms,titles,roofs,reserveCampaign,campaign} from '../src/vehicles/fleet-art.js';
import {citySimulation} from '../src/core/city-simulation.js';
import {streetNavigation} from '../src/roads/street-navigation.js';

const styles=new Set(),marques=new Set(),kits=new Set();
const paint={userData:{restSpace:[2.24,.82,.02]}};
for(let i=0;i<3000;i++){
  const plate='皖A·'+i;
  const sedan=roadProfile(plate,'saloon');
  assert.deepEqual(sedan,roadProfile(plate,'sedan'));
  assert.deepEqual(roadProfile(plate,'utility'),roadProfile(plate,'suv'));
  assert.equal(roadProfile(plate,'taxi').style[0],1);
  const truck=roadProfile(plate,'truck');
  assert.ok(forms.truck.includes(truck.form));
  assert.equal(truck.style[0]===0,forms.truck.slice(0,4).includes(truck.form));
  assert.equal(roadProfile(plate,'scooter').wrapped,false);
  assert.equal(roadProfile(plate,'suv',{taxi:true}).kit,'taxi');
  assert.ok(roadProfile(plate,'sedan',{personal:true}).style[0]>=2);
  for(const spec of [sedan,roadProfile(plate,'suv')]){
    assert.ok(propulsion(spec,10,1)<propulsion(spec,10,0));
    assert.ok(spec.kit!=='rack'||spec.model==='suv');
    styles.add(spec.style.join('/'));marques.add(spec.make);kits.add(spec.kit);
    const params=paint.printParams,style=paint.paintPattern;
    markPaint(paint,plate,spec.model,spec);
    if(params){assert.equal(params,paint.printParams);assert.equal(style,paint.paintPattern);}
    assert.deepEqual(paint.printParams.value,livery(plate).params);
    assert.deepEqual(paint.paintPattern.value,spec.style);
    assert.deepEqual(paint.fleetPrint.value,paint.userData.restSpace);
  }
}
for(const [kind,ids] of Object.entries(forms)){
  for(const [i,form] of ids.entries()){
    const p=roadProfile('q'+i,kind,{form});
    assert.equal(p.form,form);assert.equal(p.title,titles[form]);assert.ok(p.mass>0&&p.torque>0);
    if(kind==='bus'||kind==='truck')assert.equal(roadProfile('reg',kind,{fleetNumber:i}).form,form);
  }
}
assert.equal(Object.keys(roofs).length,10);
const booking=new Set();
for(let j=0;j<48;j++){
  const p=roadProfile('定班'+j,'bus');reserveCampaign(p);
  const tile=campaign(p.plate);reserveCampaign(p);assert.equal(campaign(p.plate),tile);booking.add(tile);
}
assert.equal(booking.size,48);
assert.equal(marques.size,4);assert.equal(styles.size,36);
for(const k of ['rack','lip',''])assert.ok(kits.has(k));
const jobs=new Set();
for(const zone of ['industry','works','business','mixed','park','lake']){
  for(let i=0;i<1800;i++){
    const role=districtRole(zone,'sedan',i,640);
    const job=dutyFor(zone,role,i,640);
    if(role==='utility')assert.ok(job.form);
    jobs.add(dutyFor(zone,'utility',i,640).form);
  }
}
assert.deepEqual(jobs,new Set(forms.truck.filter(id=>!id.endsWith('Semi'))));
for(const [j,form] of forms.truck.slice(10).entries()){
  const rig=roadProfile('半挂'+j,'truck',{fleetNumber:j+10});
  assert.equal(rig.form,form);assert.ok(rig.trailer>=12&&rig.mass>18000&&rig.torque>0);
  assert.equal(rig.style[0],0);
}
assert.equal(districtRole('home','sedan',29,640),'sedan');
assert.equal(dutyFor('works','utility',1,650).goal,'industry');
assert.equal(dutyFor('mixed','utility',2,650).goal,'business');
assert.equal(dutyFor('park','utility',0,650).goal,'park');
const busy=minute=>Array.from({length:300},(_,i)=>districtRole('business','sedan',i,minute)).filter(v=>v==='utility').length;
assert.ok(busy(630)>busy(1230)&&busy(630)<55);
assert.equal(dutyFor('hospital','sedan',4,800).service,'医疗转运');
assert.equal(dutyFor('works','suv',5,700).service,'巡检');
assert.equal(dutyFor('home','sedan',70,1200).goal,'home');
const nav=streetNavigation([['road',1,'road','primary',0,[[0,0],[95,0],[200,0]]]],{});
const city=citySimulation({tile:160,tiles:[],palette:[]},nav,{},()=>10);
const day={days:0,time:0,stage:1,minute:640};
city.addHub('rail',12,21,355,t=>t>6?.68:.12);
city.addHub('freight',145,54,355);
city.advance(day,false,false,0);
const earlier=city.demand(1,1);
city.advance(day,false,false,9);
assert.ok(city.demand(1,1)>earlier);
for(const [i,role] of [[0,'taxi'],[1,'utility']]){
  const dest=city.destination(()=>0,dutyFor('mixed',role,i,690));
  assert.equal(dest.z,0);assert.equal(dest,city.hubs[i].approach);
}
// Quantized body, glass and rim rotation remain separate after GLB batching.
for(const model of ['sedan','suv','sport']){
  const data=readFileSync(new URL('../release/assets/car-'+model+'.glb',import.meta.url));
  const {nodes,meshes,materials}=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  const shell=nodes.find(n=>n.name==='body_shell');
  if(model!=='sport')assert.ok('_CANOPY' in meshes[shell.mesh].primitives[0].attributes);
  assert.equal(nodes.filter(n=>n.name.endsWith('_spin')).length,4);
  assert.ok(nodes.some(n=>n.name==='hl_led_-1'));
  assert.ok(shell.scale[0]>2&&shell.scale[0]<2.4);
  assert.equal(new Set(shell.scale).size,1);
  assert.equal(materials[meshes[shell.mesh].primitives[0].material].name,'car_paint');
  assert.equal(nodes.filter(n=>meshes[n.mesh]?.primitives.some(p=>materials[p.material].name==='car_paint')).length,1);
}
console.log('PASS 3,000 plates, 4 makes, 36 paint/palette keys, pool reuse, parts, duties, demand, road targets and 3 player GLBs.');
