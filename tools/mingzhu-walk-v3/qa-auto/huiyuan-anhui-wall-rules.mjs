import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {huiyuanAnhuiSite as site} from '../src/landmarks/landmarks.js';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const outline=json('../base/assets/site-map.json')
  .find(s=>s.source==='way/333027581').geometry.coordinates[0];
const door=json('building-survey.json').result.find(row=>row[0]==='333027581');
const cs=Math.cos(site.yaw),sn=Math.sin(site.yaw);
const local=(x,z)=>[(x-site.x)*cs-(z-site.z)*sn,(x-site.x)*sn+(z-site.z)*cs];

function fixture(){
  const walls=[],solids=[],skins=[],cutouts=[],text=[],roof=[];
  const k={box:(...v)=>walls.push(v),solid:(...v)=>solids.push(v),plant:(...v)=>skins.push(v),part:g=>roof.push(g)};
  const T={
    Float32BufferAttribute:class{constructor(values){this.array=values;}},
    BufferGeometry:class{setAttribute(name,v){this[name]=v;}setIndex(v){this.indices=v;}computeVertexNormals(){}},
    CanvasTexture:class{constructor(canvas){this.image=canvas;}},
    MeshStandardMaterial:class{constructor(spec){Object.assign(this,spec);}}
  };
  const g={createLinearGradient:()=>({addColorStop(){}}),strokeRect(){},fillRect(){},
    fillText:ch=>text.push(ch),clearRect:(...v)=>cutouts.push(v)};
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>g})};
    site.build(k,{T,materials:{shape:{}},floor:()=>0});
  }finally{
    if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
  }
  return {walls,solids,skins,cutouts,text,roof};
}
function touches(solids,[x,z],margin=0){
  return solids.some(([u,v,w,d,,a=0])=>{
    const c=Math.cos(a),s=Math.sin(a);
    return Math.abs(c*(x-u)-s*(z-v))<=w+margin && Math.abs(s*(x-u)+c*(z-v))<=d+margin;
  });
}

test('pavilion owns one upward roof and matches all four edges of way/333027581',()=>{
  const {roof,solids}=fixture();
  assert.equal(roof.length,1);
  const points=roof[0].position.array;
  for(let i=0;i<4;i++){
    const [x,z]=local(...outline[i]),[X,Z]=local(...outline[i+1]);
    assert(Math.hypot(x-points[3*i],z-points[3*i+2])<.01);
    assert(touches(solids,[(x+X)/2,(z+Z)/2],.01),'wall collision must follow edge '+i);
  }
  for(let i=0;i<6;i+=3){
    const [a,b,c]=roof[0].indices.slice(i,i+3).map(j=>3*j);
    assert((points[b+2]-points[a+2])*(points[c]-points[a])-
      (points[b]-points[a])*(points[c+2]-points[a+2])>0);
  }
});
test('original entry, approach and photo viewpoint remain clear',()=>{
  const {solids}=fixture();
  assert.equal(door[1],'世博安徽馆');
  const [x,z]=local(door[8],door[9]);
  assert(Math.abs(x)<.01 && Math.abs(z-door[11])<.01);
  for(let d=z;d<21;d+=.2)assert(!touches(solids,[x,d],.4));
  const [u,v]=local(...site.spawn);
  assert(Math.hypot(u,v-20)<.02);
  assert(Math.abs(site.spawn[2]-site.yaw-Math.PI)<.001);
  assert(site.name.includes('推演'));
});
test('one procedural skin, open centre and bounded stepped roof detail',()=>{
  const {walls,skins,text,cutouts}=fixture();
  assert.equal(skins.length,1);
  const [mat,,y,,w,h]=skins[0],image=mat.map.image;
  assert(image.width*image.height<=380000 && mat.alphaTest>0);
  assert.equal(text.join(''),'安徽馆');
  assert.equal(cutouts.length,1);
  const [left,top,width,height]=cutouts[0];
  assert(width/image.width*w>=8 && left*2+width===image.width);
  assert(top+height===image.height && y+h/2-top*h/image.height>=3.2);
  assert(walls.length<75);
  const peaks=walls.filter(([x,y,z,w,h,d,c])=>y>=14.8 && w>=3 && c==='#383e43');
  assert(new Set(peaks.map(p=>p[1])).size>=5);
});
