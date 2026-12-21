import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import {activitySites} from '../src/gameplay/block-activities.js';
import {areaAtlas} from '../src/world/area-atlas.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const source=read('../src/world/arrival.js');
const begin=source.indexOf('let t=e9[e];'),endToken='a9=t[3]??0';
const end=source.indexOf(endToken,begin);
assert.ok(begin>=0&&end>begin,'run the ordinary arrival positioning block');
const selectPose=new vm.Script("'use strict';\n"+source.slice(begin,end+endToken.length)+';');

const school=activitySites.find(s=>s.key==='lifeSchoolEast');
const otherSchool=activitySites.find(s=>s.key==='lifeSchoolWest');
const gate=Object.freeze([818.1,-693.2,-1.52]);
const places=Object.freeze({
 lifeSchoolEast:Object.freeze(school.spawn.slice()),
 lifeSchoolWest:Object.freeze(otherSchool.spawn.slice()),
 primaryEastGate:gate,
 lifeTourTest:Object.freeze([77,-6,1.2,1.5]),
});
function land(key='lifeSchoolEast',reason=undefined,points=places){
 const survey=[],tour=[];
 const world={h9:true,e:key,arrivalReason:reason,e9:points,vxt:12000,o9:null,s9:null,c9:null,a9:null,
  __mzSurvey:{arrive:(...p)=>survey.push(p)},__mzTown:{activityArrival:(...p)=>tour.push(p)}};
 selectPose.runInNewContext(world);
 return {pose:[world.o9,world.s9,world.c9,world.a9],survey,tour};
}

test('the normal map button lands dismissal visitors on the original east-gate apron before the local survey',()=>{
 const core=read('../src/core/game.js.in'),integration=read('../src/core/integration.js');
 assert.match(core,/H\(`go`\)\.onclick=O9/);
 assert.match(integration,/const go = H\('go'\)\.onclick;\s*H\('go'\)\.onclick = \(\) => \{ go\(\);/);
 assert.match(core,/primaryEastGate:\w+/);
 const picked=land();
 assert.deepEqual(picked.pose,[818.1,-693.2,places.lifeSchoolEast[2],0]);
 assert.deepEqual(picked.survey,[[818.1,-693.2]]);
 assert.deepEqual(picked.tour,[]);
 near(picked.pose[2],1.62+Math.PI);
});

test('explicit arrivals, the separate east gate, the west school and the usual tour keep their position and heading',()=>{
 for(const reason of ['resume-walk','door','rail-exit','bus-report']){
  assert.deepEqual(land('lifeSchoolEast',reason).pose,[...places.lifeSchoolEast,0],reason);
 }
 assert.deepEqual(land('primaryEastGate').pose,[...gate,0]);
 assert.deepEqual(land('lifeSchoolWest').pose,[...places.lifeSchoolWest,0]);
 assert.deepEqual(land('lifeTourTest'),{pose:[...places.lifeTourTest],survey:[[77,-6]],tour:[['lifeTourTest',12,places.lifeTourTest]]});
 const missing=Object.freeze({lifeSchoolEast:places.lifeSchoolEast});
 assert.deepEqual(land('lifeSchoolEast',undefined,missing).pose,[...places.lifeSchoolEast,0]);
});

test('the simulated school, world anchor and two independently indexed map entries remain unchanged',()=>{
 assert.equal(school.build,otherSchool.build);
 assert.deepEqual([school.x,school.z,school.yaw],[818.1,-693.2,1.62]);
 near(school.spawn[0],827.488623588623);
 near(school.spawn[1],-693.6623279259933);
 const atlas=areaAtlas([]),option=(value,textContent)=>({value,textContent,dataset:{}});
 atlas.index({options:[option(school.key,school.name),option('primaryEastGate','明珠小学 · 东门')]},places);
 const before=atlas.at(...school.spawn.slice(0,2),0);
 for(let i=0;i<3;i++)land();
 assert.deepEqual(atlas.at(...school.spawn.slice(0,2),0),before);
 assert.equal(atlas.all.size,2);
 assert.equal(atlas.all.get(school.key).coords,places.lifeSchoolEast);
 assert.equal(atlas.all.get('primaryEastGate').coords,gate);
 assert.notDeepEqual(atlas.all.get(school.key).coords.slice(0,2),atlas.all.get('primaryEastGate').coords.slice(0,2));
 assert.deepEqual(school.spawn,places.lifeSchoolEast);
});

function near(actual,expected){assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);}
