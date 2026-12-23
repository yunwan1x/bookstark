import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const packed=zip=>execFileSync('unzip',['-p',zip,'game.js'],{maxBuffer:6e6}).toString();
const current=process.env.MZ_LIANHUA_B_ZIP
  ?packed(process.env.MZ_LIANHUA_B_ZIP)
  :readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const before=process.env.MZ_LIANHUA_A_ZIP&&packed(process.env.MZ_LIANHUA_A_ZIP);
const clinic='合肥经济技术开发区莲花社区卫生服务中心',gap='\u200a',paint=0x397a9c;
const plain=v=>JSON.parse(JSON.stringify(v)),sha=v=>createHash('sha256').update(v).digest('hex');
const grab=(s,a,b)=>{
  const x=s.indexOf(a),y=s.indexOf(b,x+a.length);
  assert(x>=0&&y>x,a+'…'+b);return s.slice(x,y);
};
const g=(x,z)=>.4025773059760516+.004*(x-918)+.007*(z+367);
const mx=825+110*198/380+29.5,front=-410+82.3*198/380+.08,baseline=g((110+247.5)*198/760+825,(49+82.3)*198/760-410);
const near=(a,b,e=1e-7)=>Math.abs(a-b)<e;
function stage(s){
  const stream=grab(s,'function hM(','var xM=');
  const run=vm.runInNewContext(stream+'\nuFe');
  const shell=[],boxes=[],solids=[],lines=[],labels=[];
  run((...a)=>shell.push(a),(...a)=>boxes.push(a),solids,(...a)=>lines.push(a),(...a)=>labels.push(a),g);
  return plain({shell,boxes,solids,lines,labels});
}
const A=before?stage(before):null,B=stage(current);
const added=B.boxes.filter(v=>v[6]===paint);
const text=B.labels[0];
let createCanvas;
if(process.env.MZ_LIANHUA_REAL_CANVAS==='1')createCanvas=createRequire(import.meta.url)('@napi-rs/canvas').createCanvas;
function makeLabel(code,args,raster=false){
  const U=new T.Group(),canvases=[],notes=[];
  const document={createElement(type){
    assert.equal(type,'canvas');
    const canvas=raster?createCanvas(768,128):{width:0,height:0};
    const host=raster?canvas.getContext('2d'):{fillRect(){},fillText(){}};
    const requests={rect:[],letters:[]};
    const get=()=>new Proxy(host,{
      set(c,k,v){c[k]=v;return true;},
      get(c,k){
        if(k==='fillRect')return (...a)=>{requests.rect.push([c.fillStyle,...a]);return c.fillRect(...a);};
        if(k==='fillText')return (...a)=>{requests.letters.push([c.fillStyle,c.font,...a]);return c.fillText(...a);};
        const x=c[k];return typeof x==='function'?x.bind(c):x;
      },
    });
    const wrapper=raster?new Proxy(canvas,{get(c,k){
      if(k==='getContext')return get;
      const x=c[k];return typeof x==='function'?x.bind(c):x;
    },set(c,k,v){c[k]=v;return true;}}):Object.assign(canvas,{getContext:get});
    canvases.push({canvas,host});notes.push(requests);return wrapper;
  }};
  const W7=vm.runInNewContext(grab(code,'function W7(','function Mbt(')+'\nW7',
    {U,document,yi:T.CanvasTexture,Ke:T.SRGBColorSpace,I:T.Mesh,ma:T.PlaneGeometry,Dr:T.MeshBasicMaterial});
  const mesh=W7(...args);
  return {mesh,notes:notes[0],...canvases[0]};
}
const [beam,...edges]=added;
test('unchanged entrance, canopy, windows, roofs, parking markings, solid registrations and other hospital title',()=>{
  assert(B.boxes.some(p=>near(p[0],mx)&&near(p[2],front+.462)&&p[3]===7.8&&p[4]===3.26));
  assert(B.boxes.some(p=>near(p[0],mx)&&near(p[2],front+1.31)&&p[3]===16.3&&p[5]===2.2));
  assert.equal(B.solids.length,10);
  assert.equal(B.lines.length,16);
  assert.deepEqual(B.labels.slice(1).map(v=>v[0]),['合肥经开区莲花社区卫生服务中心','安徽医科大学第二附属医院']);
  assert(current.includes('oFe=[918,-296.8,Math.PI],sFe=[860,-361.8,Math.PI]'));
  assert(current.includes('.join(`\\u200a`),-1473.4,o+23.1,-1213.48,59.6,9.6'),'preserve separate original AHMU main-campus eave after last delivery');
  if(A){
    for(const k of ['shell','solids','lines'])assert.deepEqual(B[k],A[k],k);
    assert.deepEqual(B.boxes.filter(v=>v[6]!==paint),A.boxes);
    assert.deepEqual(B.labels.slice(1),A.labels.slice(1));
    assert.equal(A.labels[0][0],'莲花社区卫生服务中心');
    assert.equal(A.labels[0][4],16);
    assert.equal(A.labels[0][7],'#397a9c');
    assert.equal(grab(current,'function W7(','function Mbt('),grab(before,'function W7(','function Mbt('));
  }
});
test('one widened existing-height blue fascia and four shallow attached corners, with the real original door section open visually',()=>{
  assert.equal(added.length,5);
  assert(near(beam[0],mx+.6)&&near(beam[2]+beam[5]/2,front+.48));
  assert(near(beam[1]+g(beam[0],beam[2])-baseline,4.24));
  assert.equal(beam[3],26.8);assert.equal(beam[4],1.12);
  const oldDoor=[mx-3.9,mx+3.9],minz=beam[2]-beam[5]/2;
  const [ring]=B.shell[0];
  const south=x=>Math.max(...ring.slice(1).flatMap(([toX,toZ],i)=>{
    const [fromX,fromZ]=ring[i];
    const t=(x-fromX)/(toX-fromX);
    return t>=0&&t<=1?[fromZ+t*(toZ-fromZ)]:[];
  }));
  for(const x of [beam[0]-beam[3]/2,beam[0],beam[0]+beam[3]/2])assert(minz<south(x),'blue beam backs onto old shell');
  for(const [i,edge] of edges.entries()){
    const y=edge[1]+g(edge[0],edge[2])-baseline;
    const nearFace=edge[2]+edge[5]/2,back=edge[2]-edge[5]/2;
    assert(near(y,1.86)&&y+edge[4]/2>=4.24-1.12/2);
    assert(nearFace>minz&&nearFace<=front+.59);
    const min=edge[0]-edge[3]/2,max=edge[0]+edge[3]/2;
    assert(max<=oldDoor[0]-.42||min>=oldDoor[1]+.42,'none of the four surface pilasters intrudes into the old glass-door opening or its shoulders');
    assert(min>=beam[0]-beam[3]/2&&max<=beam[0]+beam[3]/2);
    for(const x of [min,edge[0],max]){
      assert(back<south(x)&&nearFace>south(x),'blue pilaster crosses, rather than floats before, the original shell');
      if(i===0||i===3)assert(nearFace-south(x)<.42,'outer decoration stays within a player radius from the original wall');
      else assert(nearFace-(front+.27+.31/2)<.021,'inner decoration rises just 2 cm in front of the old central backing');
    }
  }
  assert.deepEqual(edges.map(o=>Math.round((o[0]-mx)*100)/100),[-12.25,-4.95,4.95,13.45]);
});
test('replace the old clinic plate with the original W7 alpha path, same mesh count; use the complete 19-character clinic title',()=>{
  assert.equal(B.labels.length,3);
  assert.equal(text[0].replaceAll(gap,''),clinic);
  assert.equal(text[0].split(gap).length,19);
  assert.deepEqual(text.slice(3,9),[front+.506,21,3.5,0,null,'#f5f1da']);
  assert(near(text[1],mx+.6)&&near(text[2],baseline+4.54));
  const {mesh,notes}=makeLabel(current,text);
  assert.equal(mesh.geometry.index.count/3,2);
  assert(mesh.material.isMeshBasicMaterial&&!mesh.material.transparent&&mesh.material.depthWrite);
  assert.equal(mesh.material.alphaTest,.35);
  assert.deepEqual(notes.rect,[]);
  assert.deepEqual(notes.letters,[['#f5f1da',text[9],text[0],384,89]]);
  if(A)assert.equal(makeLabel(before,A.labels[0]).mesh.material.alphaTest,0);
});
test('actual stock W7 software canvas: 19 independent white glyphs with 18 clear gaps, using no new font asset',
  {skip:!createCanvas},()=>{
  const {host,canvas}=makeLabel(current,text,true);
  const data=host.getImageData(0,0,canvas.width,canvas.height).data;
  const shape=[],cols=new Set();
  for(let y=0;y<128;y++)for(let x=0;x<768;x++)if(data[(y*768+x)*4+3]>=255*.35){
    shape.push([x,y]);cols.add(x);
  }
  const mm=(i,f)=>f(...shape.map(p=>p[i]));
  const ink=[mm(0,Math.min),mm(1,Math.min),mm(0,Math.max),mm(1,Math.max)];
  assert.equal(data[3],0);assert.equal(data.at(-1),0);
  assert(ink[0]>12&&ink[2]<756);
  const width=host.measureText(text[0]).width,chars=Array.from(clinic);
  const centers=chars.slice(0,-1).map((_,i)=>{
    const a=chars.slice(0,i+1).join(gap),b=a+gap;
    return Math.round(384-width/2+(host.measureText(a).width+host.measureText(b).width)/2);
  });
  assert(centers.every(x=>!cols.has(x)));
  for(let i=0;i<chars.length;i++)assert(shape.filter(p=>p[0]>(centers[i-1]??-1)&&p[0]<(centers[i]??768)).length>100);
  const lo=4.54+(.5-ink[3]/128)*3.5,hi=4.54+(.5-ink[1]/128)*3.5;
  assert(lo>=4.24-1.12/2&&hi<=4.24+1.12/2,'real white ink fits on blue beam, not on existing windows');
  assert(3.5*(ink[3]-ink[1])/128>.85);
  console.log('LIANHUA-W7-RASTER',JSON.stringify({ink,inkColumns:cols.size,characters:chars.length,gaps:centers,inkHeight:[lo,hi],
    inkSpan:(ink[2]-ink[0]+1)*21/768,rgbaSHA:sha(data)}));
});
