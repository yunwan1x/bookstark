import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../src/airport/airport-cabin.js',import.meta.url),'utf8');
const begin=source.indexOf('function boardingAssignments('),end=source.indexOf('export function airportCabin(',begin);
assert(begin>=0&&end>begin);
const assign=new Function(source.slice(begin,end)+';return boardingAssignments;')();
const make=n=>Object.freeze(Array.from({length:n},(_,id)=>Object.freeze({id})));
const pairs=rows=>rows.map(({seat,i})=>[seat.id,i]);
function check(pool,residents,preferred,result){
  assert.equal(new Set(result.map(x=>x.seat)).size,result.length);
  assert(result.every(x=>pool.includes(x.seat)&&!residents.includes(x.seat)));
  assert(result.every((x,i)=>i===0||x.i>result[i-1].i));
  const firstValid=new Map();
  preferred.forEach((s,i)=>{if(pool.includes(s)&&!residents.includes(s)&&!firstValid.has(s))firstValid.set(s,i);});
  for(const [seat,i] of firstValid)assert(result.some(x=>x.seat===seat&&x.i===i));
}

test('original 30 fictional passenger slots keep all 15 residents and three boarding ordinals',()=>{
  const slots=make(30),resident=Object.freeze(slots.filter((_,i)=>i%2===0));
  const preferred=Object.freeze(slots.filter((_,i)=>i%9===3).slice(0,3));
  const result=assign(slots,resident,preferred);
  assert.deepEqual(preferred.map(s=>s.id),[3,12,21]);
  assert.deepEqual(pairs(result),[[3,0],[13,1],[21,2]]);
  check(slots,resident,preferred,result);
  assert.equal(new Set([...resident,...result.map(r=>r.seat)]).size,18);
});

test('reserves every distinct originally valid preference before cyclic fallback',()=>{
  const p=make(7),r=[p[1],p[5]],preferred=[p[1],p[2],p[5]];
  const result=assign(p,r,preferred);
  assert.deepEqual(pairs(result),[[3,0],[2,1],[6,2]]);check(p,r,preferred,result);
  const q=make(5);assert.deepEqual(pairs(assign(q,[q[4]],[q[4],q[1]])),[[0,0],[1,1]]);
  assert.deepEqual(pairs(assign(q,[],[q[1],q[1],q[2]])),[[1,0],[3,1],[2,2]]);
});

test('empty/full, shortages, repeated pool references, invalid preferences retain valid ordinals',()=>{
  const p=make(3);
  assert.deepEqual(assign([],[],[]),[]);assert.deepEqual(assign(p,p,[p[1],p[2]]),[]);
  assert.deepEqual(pairs(assign(p,[p[0],p[1]],[p[0],p[2],p[1]])),[[2,1]]);
  assert.deepEqual(pairs(assign(p,[],[{},p[1]])),[[1,1]]);
  const q=make(4),pool=[q[0],q[1],q[1],q[2],q[3]],r=[q[0]],preferred=[q[0],q[1],q[1]];
  const result=assign(pool,r,preferred);
  assert.deepEqual(pairs(result),[[2,0],[1,1],[3,2]]);check(pool,r,preferred,result);
});

test('pure deterministic finite capacity: all 1024 four-slot resident masks and three-preference combinations',()=>{
  const slots=make(4),random=Math.random,now=Date.now;
  try{
    Math.random=()=>{throw Error('assignment must not consume randomness');};
    Date.now=()=>{throw Error('assignment must not consume time');};
    for(let mask=0;mask<16;mask++)for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++){
      const r=Object.freeze(slots.filter((_,i)=>mask&(1<<i))),p=Object.freeze([slots[a],slots[b],slots[c]]);
      const result=assign(slots,r,p);
      check(slots,r,p,result);
      assert.equal(result.length,Math.min(3,4-r.length));
      assert.deepEqual(pairs(result),pairs(assign(slots,r,p)));
      const reserved=new Set(p.filter(s=>!r.includes(s))),used=new Set(r);
      const expected=[];
      for(const [i,s] of p.entries()){
        let next=s;
        if(used.has(s))next=slots.slice(slots.indexOf(s)+1).concat(slots.slice(0,slots.indexOf(s))).find(v=>!used.has(v)&&!reserved.has(v));
        if(next!==undefined){used.add(next);expected.push([next.id,i]);}
      }
      assert.deepEqual(pairs(result),expected);
    }
  }finally{Math.random=random;Date.now=now;}
});

test('production owner feeds exact original eligible list and keeps original style, delay and final seat action',()=>{
  assert(source.includes('const residentSeats=seats.filter((_,i)=>i%2===0);'));
  assert(source.includes('const residents=residentSeats.map((s,i)=>{'));
  assert(source.includes('boardingAssignments(seats,residentSeats,seats.filter((_,i)=>i%9===3).slice(0,3)).map(({seat:s,i})=>{'));
  assert(source.includes('actor({seated:makePerson},v.root,i+3)'));
  assert(source.includes('actor({seated:makePerson},v.root,i+5)'));
  assert(source.includes('const distance=(time-entered-s.i*5.95)*.805;'));
  assert(source.includes('if(distance>s.path.length)seatActor(s.person,time,s.x,s.z,0);'));
  assert(source.includes('const windowSeat='));
});
