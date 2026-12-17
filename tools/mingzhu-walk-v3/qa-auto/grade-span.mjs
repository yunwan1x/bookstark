import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {splitGrade} from '../src/landmarks/runyuan/runyuan-grade.js';
import {expandMap} from '../src/world/map-paths.js';

const baseline=new URL('../tests/fixtures/grade-original.js',import.meta.url);
const v3=new URL('../release/game.js',import.meta.url);
const assets=new URL('../release/assets/',import.meta.url);
const base=readFileSync(process.env.MZ_GRADE_BASE_GAME??baseline,'utf8');
const game=readFileSync(process.env.MZ_GRADE_CANDIDATE_GAME??v3,'utf8');
function readGrade(source,beforeGame=false){
  const lo=source.indexOf('function Kae(e,t){'),hi=source.indexOf('var Yae=',lo);
  assert(lo>=0&&hi>lo&&hi-lo<2200);
  let body=source.slice(lo,hi);
  if(beforeGame){
    assert.equal(body.split('e(t)-i))}return t}').length,2);
    body=body.replace('e(t)-i))}return t}','e(t)-i))}return splitGrade(t,Kae)}');
  }
  return Function('splitGrade','var Kc=75;'+body+';return {qc,Jae,qae};')(splitGrade);
}
const stock=readGrade(base,!process.env.MZ_GRADE_BASE_GAME);
const candidate=readGrade(game);
const pathsDir=process.env.MZ_GRADE_ASSET_DIR?new URL('file://'+process.env.MZ_GRADE_ASSET_DIR.replace(/\/$/,'')+'/'):assets;
const same=(type,args)=>{
  const before=structuredClone(args);
  const a=stock[type](...args),b=candidate[type](...args);
  assert.deepEqual(b,a);
  assert.deepEqual(args,before,'clipping cannot mutate the input vertices');
};

test('clipping order and exact values hold at empty, repeated, signed zero, signed boundaries and invalid entries',()=>{
  for(const x of [-825,-75,-0,0,75,434,445,456,792,804,816]){
    for(const z of [-450,-150,-128,-110,-92,-47,-36.5,-26,-0,75]){
      for(const e of [0,1e-10,.0001,.5,75-1e-11,75,75+1e-11,168]){
        same('qc',[[[x-e,z-e],[x+e,z-e],[x+e,z+e],[x-e,z+e]]]);
        same('qc',[[[x,z],[x+e,z-e],[x+e,z+e],[x,z+2*e],[x-e,z+2*e]]]);
      }
    }
  }
  for(const p of [[],[[1,2]],[[1,2],[3,4]],[[NaN,0],[1,2],[3,4]]])same('qc',[p]);
});

test('actual road strips and ground triples from current packed district data match in order and coordinates',()=>{
  const raw=JSON.parse(readFileSync(new URL('district.json',pathsDir),'utf8'));
  const data=expandMap(raw,readFileSync(new URL(raw.pathFile,pathsDir)));
  let roads=0,land=0;
  for(const [kind,id,,,level,path] of data.features.concat(data.infill.outer.roads)){
    if(kind==='road'&&level===0){
      const road=data.roadDetails[id]??data.infill.outer.tags[id]??{};
      const w=Number(road.width)||Math.max(3.2,Number(road.lanes??2)*3.25);
      for(let j=1;j<path.length;j++){
        const [x,z]=path[j-1],[u,v]=path[j],d=Math.hypot(u-x,v-z);
        if(d>=.001&&d<=1900&&((++roads)%4===0))same('Jae',[x,z,u,v,w]);
      }
    }else if(['land','park','water'].includes(kind)){
      const first=path[0];
      for(let i=1;i+1<path.length;i++){
        const a=path[i],b=path[i+1];
        if(Math.max(Math.hypot(first[0]-a[0],first[1]-a[1]),Math.hypot(first[0]-b[0],first[1]-b[1]))>1000)continue;
        if((++land)%4===0)same('qae',[[b,a,first]]);
      }
    }
  }
  assert(roads>72000&&land>4000,{roads,land});
});
