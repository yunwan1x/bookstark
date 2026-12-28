// The low anonymous reading profile shares the established outdoor bookcase.
// This small portable test checks actual emitted arguments. The real r187
// complete-owner, resource/lifetime and WebGL tests are independent.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/world/regional-park.js',import.meta.url),'utf8');
const colors=['#c74a41','#efb943','#298e97','#925294','#23546b','#d17345'];
const helper=source.slice(source.indexOf('function outdoorBookcase('),source.indexOf('function leisureKit('));
const emit=new Function('colors',helper+';return outdoorBookcase;')(colors);
const mix={tone:'#457662'},timber='#986844';
function legacy(h){
 const rows=[],block=(u,y,v,w,H,d,c)=>rows.push([u*h,y,v*h,w*h,H,d*h,c]);
 block(0,1.114,-.72,2.917,1.976,.12,mix.tone);
 for(const a of [-1,1])block(a*1.43,1.093,-.551,.115,1.987,.492,timber);
 for(let i=0;i<4;i++){
  block(0,.415+i*.422,-.507,2.855,.073,.457,timber);
  for(let j=-6;j<=6;j++){const H=.194+.056*((j+7+i)%3);block(j*.204,.458+H/2+i*.422,-.476,.176,H,.227,colors[(j+6+3*i)%6]);}
 }
 block(0,2.117,-.46,3.39,.173,.94,mix.tone);
 return rows;
}
function expected(p,low){
 const old=legacy(p.h);
 if(!low)return old.map(([x,y,z,w,H,d,c])=>[p.x+x,y,p.z+z,w,H,d,c]);
 return [0,1,2,3,7,8,9,10,11,12,13,59].map((idx,i)=>{
  let [x,y,z,w,H,d,c]=old[idx];
  x*=.413;w*=.413;z=(z+.46*p.h)*(.24/.94)+1.18*p.h;d*=.24/.94;
  if(i<3){const below=.65-.173/2;y=(.079+below)/2;H=below-.079;}
  else if(i===3)y=.20;
  else if(i===11)y=.65;
  else{x=(i-7)*.1565*p.h;w*=13/7;y=.2365+H/2;}
  return [p.x+x,y,p.z+z,w,H,d,c];
 });
}
for(const p of [{x:0,z:0,h:1},{x:-8.215,z:8.215,h:26.5/27}]){
 test('default donor sixty original ordered rows and low twelve exact rows',()=>{
  for(const low of [false,true]){
   const rows=[];emit({box(...a){rows.push(a)}},p,mix,low);
   assert.equal(rows.length,low?12:60);
   assert.deepEqual(rows,expected(p,low));
   if(low){
    const bs=rows.slice(4,11);assert.equal(bs.length,7);
    for(const b of bs){assert([.194,.194+.056,.194+.056*2].includes(b[4]));assert(Math.abs((b[1]-b[4]/2)-.2365)<1e-15);assert(b[1]+b[4]/2<.65-.173/2);}
   }
  }
 });
}
test('restrict selection and append after every original park stock row',()=>{
 const guard="if(large&&!s.door&&kind==='city'&&mix.name==='林间读书')readingPad=pad;";
 assert.equal(source.split(guard).length,2);
 assert(source.includes("case '露天书架':\n   outdoorBookcase(k,{x,z,h},mix);\n   k.bench(x,z+.732*h,2.23*h,pi,.09);break;"));
 const end='if(readingPad){elevation=readingPad.rise;outdoorBookcase(k,readingPad,mix,true);elevation=0;}\n k.finish();';
 assert.equal(source.split(end).length,2);
 assert(!helper.includes('rng('));assert(!helper.includes('Math.random'));
});
