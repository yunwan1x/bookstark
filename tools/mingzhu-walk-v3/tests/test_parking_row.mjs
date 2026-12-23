import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {parkingRow} from '../src/roads/junction-surface.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

test('row edges include the terminal edge; optional closed ends follow all edges',()=>{
  const edge=[],end=[],order=[];
  parkingRow({x:10,z:8,stepX:-2,stepZ:3,count:2},
    (...p)=>{edge.push(p);order.push('edge');},(...p)=>{end.push(p);order.push('end');});
  assert.deepEqual(edge,[[10,8,0],[8,11,1],[6,14,2]]);
  assert.deepEqual(end,[[9,9.5,0],[7,12.5,1]]);
  assert.deepEqual(order,['edge','edge','edge','end','end']);
  const vertical=[];
  parkingRow({x:3,z:1,stepX:0,stepZ:5,count:1},(...p)=>vertical.push(p));
  assert.deepEqual(vertical,[[3,1,0],[3,6,1]]);
  parkingRow({x:0,z:0,stepX:0,stepZ:0,count:0},()=>assert.fail());
  for(const bad of [{count:-1},{count:1.5},{stepX:NaN},{stepZ:Infinity},{stepX:0,stepZ:0}])
    assert.throws(()=>parkingRow({x:0,z:0,stepX:1,stepZ:0,count:1,...bad},()=>{}),RangeError);
});

const source=readFileSync(new URL('../src/landmarks/parks/zoo-parking.js',import.meta.url),'utf8');
const baseline=process.env.MZ_ZOO_PARKING_BASE&&readFileSync(process.env.MZ_ZOO_PARKING_BASE,'utf8');
const between=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
// Exercise the actual authored row block, not a test recreation of the caller. Record
// arguments and run them through the real Three/landmarkKit matrix & colour batching.
function captureZoo(src,ground){
  const [lots,paints]=new Function(between(src,'const lots=[','function parkingSurface(')+';return [lots,paints]')();
  const body=new Function('k','lot','paints','parkingRow','vehicles','solid','routes',
    between(src,'for(const [row,[x,z,yaw]] of lot.rows.entries())','const [bx,bz,yaw]=lot.board;'));
  return lots.map(lot=>{
    const events=[],marks=[],solids=[],root=new T.Group();
    const tracked=kind=>{const a=[];Object.defineProperty(a,'push',{value(v){
      events.push(kind);return Array.prototype.push.call(this,v);}});return a;};
    const vehicles=tracked('vehicle'),routes=tracked('route');
    const materials={unit:new T.BoxGeometry(),shape:new T.MeshStandardMaterial()};
    const kit=landmarkKit(T,materials,root,ground);
    body({box(...args){events.push('mark');marks.push(args);kit.box(...args);}},lot,paints,parkingRow,vehicles,
      (...args)=>{events.push('solid');solids.push(args);},routes);
    kit.finish();
    assert.equal(root.children.length,1);
    const [batch]=root.children;assert.equal(batch.geometry,materials.unit);assert.equal(batch.material,materials.shape);
    const matrices=Array.from(batch.instanceMatrix.array),colors=Array.from(batch.instanceColor.array);
    materials.shape.dispose();materials.unit.dispose();batch.dispose();
    return {key:lot.key,marks,solids,vehicles,routes,events,matrices,colors};
  });
}

const rows=[
  [[-5028.4,-5819.2,0],[-5028.4,-5761.4,Math.PI]],
  [[-5737.2,-5885.6,Math.PI],[-5737.2,-5930.25,0]]
];
const boards=[[-4948.1,-5811.5],[-5739.7,-5906.9]];
const paint=['#b3b8b6','#4e6270','#59665e','#c5ae84','#7b4b43','#ded9cf'];
const colour=new T.Color('#d8d4bf').toArray().map(Math.fround);
for(const [name,ground] of [['flat',()=>0],['graded',(x,z)=>.02*x-.013*z+1.75]]){
  test('zoo, '+name+': four rows preserve every raw mark, matrix, parked car, solid and visitor path',()=>{
    const actual=captureZoo(source,ground);
    if(baseline)assert.deepEqual(actual,captureZoo(baseline,ground));
    assert.deepEqual(actual.map(x=>x.key),['zooEastParking','zooSouthParking']);
    for(const [q,{marks,events,matrices,colors,vehicles,solids,routes}] of actual.entries()){
      const expected=[],order=[],cars=[],blocks=[],paths=[],label=['动物园东侧停车区','动物园南门停车区'][q];
      for(const [row,[x,z,yaw]] of rows[q].entries()){
        const front=Math.cos(yaw);
        for(let i=0;i<19;i++)expected.push([x+i*2.86,.158,z,.082,.023,5.33,'#d8d4bf']);
        for(let i=0;i<18;i++)expected.push([x+(i+.5)*2.86,.158,z-2.68*front,2.88,.022,.08,'#d8d4bf']);
        order.push(...Array(37).fill('mark'));
        for(const i of (row?[0,3,7,11,15]:[1,4,8,12])){
          const px=x+(i+.5)*2.86,suv=(i+row)%4===0;
          cars.push({x:px,z,heading:yaw,model:suv?'suv':'sedan',color:paint[(i+2*row)%6],style:{id:cars.length,electric:(i+row)%5===1}});
          blocks.push([px,z,suv?1.02:.95,2.22,suv?1.68:1.48,0,yaw]);order.push('vehicle','solid');
        }
        const v=z+4.23*front;
        paths.push({name:label+' · 步行游客',waitingName:label+' · 查找车位',points:[[x+((row?11:4)+.5)*2.86,v],
          [x+15.3,v],[boards[q][0]+1.53,boards[q][1]+2.8+row*.95]],wait:2.8,offset:row*10.1,pace:.91});
        order.push('route');
      }
      assert.deepEqual(marks,expected);assert.deepEqual(events,order);
      assert.deepEqual(vehicles,cars);assert.deepEqual(solids,blocks);assert.deepEqual(routes,paths);
      assert.deepEqual(matrices,expected.flatMap(([x,y,z,w,h,d])=>
        new T.Matrix4().makeScale(w,h,d).setPosition(x,ground(x,z)+y,z).toArray().map(Math.fround)));
      assert.deepEqual(colors,expected.flatMap(()=>colour));
    }
  });
}
