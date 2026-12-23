import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const before=process.env.MZ_AHMU2_A_ZIP&&execFileSync('unzip',['-p',process.env.MZ_AHMU2_A_ZIP,'game.js'],
  {maxBuffer:6e6}).toString();
const name='安徽医科大学第二附属医院',sep='\u200a';
const backup='i(`安徽医科大学第二附属医院`,c-14.3,u+19.47,f,28,1.44,0,``,`#9c403e`)';
const h=(x,z)=>10.5+.006*(x+1476)+.009*(z+1281);
const base=h(-1476,-1281),top=19.33;
const grab=(s,a,b)=>{
  const i=s.indexOf(a),j=s.indexOf(b,i+a.length);
  assert(i>=0&&j>i, a+'…'+b);return s.slice(i,j);
};
const plain=v=>JSON.parse(JSON.stringify(v));
function stage(s){
  const body=grab(s,'function v5e(','var x$=');
  const plan=grab(s,'v$={west:',',a5e=');
  const hospital=vm.runInNewContext('const _$=(x,z,X,Z)=>[[x,z],[X,z],[X,Z],[x,Z],[x,z]];const '+plan+';'+body+';v5e');
  const poly=[],boxes=[],labels=[],outlines=[],solids=[];
  hospital((...v)=>poly.push(v),(...v)=>boxes.push(v),(...v)=>labels.push(v),outlines,solids,h);
  return plain({poly,boxes,labels,outlines,solids});
}
const a=before?stage(before):null,b=stage(source),args=b.labels[0];
let realCanvas;
if(process.env.MZ_AHMU2_REAL_CANVAS==='1'){
  realCanvas=createRequire(import.meta.url)('@napi-rs/canvas').createCanvas;
}
function draw(s,labels,usePixels=false){
  const U=new T.Group(),canvases=[],calls=[];
  const document={createElement(type){
    assert.equal(type,'canvas');
    const canvas=usePixels?realCanvas(768,128):{width:0,height:0};
    const implementation=usePixels?canvas.getContext('2d'):{
      fillRect(){},fillText(){},measureText(){return {width:0};}};
    const call={fills:[],texts:[]};
    const provider=()=>new Proxy(implementation,{
      set(ctx,field,value){ctx[field]=value;return true;},
      get(ctx,field){
        if(field==='fillRect')return (...v)=>{call.fills.push([ctx.fillStyle,...v]);return ctx.fillRect(...v);};
        if(field==='fillText')return (...v)=>{call.texts.push([ctx.fillStyle,ctx.font,...v]);return ctx.fillText(...v);};
        const item=ctx[field];return typeof item==='function'?item.bind(ctx):item;
      }
    });
    const proxy=usePixels?new Proxy(canvas,{get(c,key){
      if(key==='getContext')return provider;
      const item=c[key];return typeof item==='function'?item.bind(c):item;
    },set(c,key,value){c[key]=value;return true;}}):Object.assign(canvas,{getContext:provider});
    canvases.push({canvas,context:implementation});calls.push(call);return proxy;
  }};
  const W7=vm.runInNewContext(grab(s,'function W7(','function Mbt(')+'\nW7',{
    U,document,yi:T.CanvasTexture,Ke:T.SRGBColorSpace,I:T.Mesh,ma:T.PlaneGeometry,Dr:T.MeshBasicMaterial,
  });
  for(const v of labels)W7(...v);
  U.updateMatrixWorld(true);
  return {U,canvases,calls};
}
const ready=draw(source,b.labels);
test('only the old main-campus south parapet name moves; all original building work and lower clinic label remain',()=>{
  assert.equal(b.labels.length,2);
  assert.equal(args[0].split(sep).length,12);
  assert.equal(args[0].replaceAll(sep,''),name);
  assert.deepEqual(args.slice(1,9),[-1473.4,base+23.1,-1213.48,59.6,9.6,0,null,'#bf3332']);
  assert.equal(b.labels[1][0],'门诊');
  assert(source.includes(backup),'the independent Lianhua clinic name is untouched');
  assert(source.includes('c5e=[-1369.2,-1137.9,-2.29]'),'original map bookmark');
  assert.equal(b.solids.length,2);
  assert(b.boxes.some(o=>Math.abs(o[0]+1477.35)<.0001&&o[1]===18.82+base-h(o[0],o[2])&&o[3]>166));
  if(a){
    assert.deepEqual(a.labels[0],[name,-1526.2,base+20.2,-1213.48,52,2.05,0,'#cfbb9e','#8b3f38']);
    for(const field of ['poly','boxes','outlines','solids'])assert.deepEqual(b[field],a[field],field);
    assert.deepEqual(b.labels[1],a.labels[1]);
    assert.equal(grab(source,'function W7(','function Mbt('),grab(before,'function W7(','function Mbt('));
    assert(before.includes(backup));
  }
});
test('existing W7 creates just one alpha-tested name mesh, preserving the original material system and other plaque defaults',()=>{
  const [nameMesh,clinic]=ready.U.children;
  assert.equal(ready.U.children.length,2);
  assert(nameMesh.material.isMeshBasicMaterial);
  assert.equal(nameMesh.geometry.index.count/3,2);
  assert.equal(nameMesh.material.alphaTest,.35);
  assert.equal(nameMesh.material.depthWrite,true);
  assert.equal(nameMesh.material.transparent,false);
  assert.deepEqual(nameMesh.position.toArray(),args.slice(1,4));
  assert.deepEqual(ready.calls[0].fills,[]);
  assert.equal(ready.calls[0].texts.length,1);
  assert.deepEqual(ready.calls[0].texts[0],['#bf3332',args[9],args[0],384,89]);
  assert.equal(clinic.material.alphaTest,0);
  assert.deepEqual(ready.calls[1].fills,[['#c4c9ba',0,0,768,128]]);
  if(a){
    const oldRendered=draw(before,a.labels);
    const first=oldRendered.U.children[0];
    assert.equal(first.geometry.index.count/3,2);
    assert.equal(first.material.alphaTest,0);
    assert.deepEqual(oldRendered.calls[0].fills,[['#cfbb9e',0,0,768,128]]);
    assert.deepEqual(oldRendered.calls[1],ready.calls[1]);
  }
});
test('actual software CJK canvas has 12 ink groups, 11 clear divisions, no backdrop, and a plausible height above the existing parapet',
    {skip:!realCanvas},()=>{
  const view=draw(source,b.labels,true);
  const [{canvas,context}]=view.canvases;
  const image=context.getImageData(0,0,canvas.width,canvas.height).data;
  const width=canvas.width,height=canvas.height,pixels=[];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=(y*width+x)*4;
    if(image[k+3]>=255*.35)pixels.push([x,y,...image.slice(k,k+3)]);
  }
  assert(pixels.length>3500&&pixels.length<24000);
  const get=(arg,fn)=>fn(...pixels.map(p=>p[arg]));
  const [x0,y0,x1,y1]=[get(0,Math.min),get(1,Math.min),get(0,Math.max),get(1,Math.max)];
  assert(x0>=20&&x1<=747&&y0>=26&&y1<=105,'no clipping');
  assert(pixels.every(p=>p[2]>2*p[3]&&p[2]>2*p[4]),'unlit red ink');
  const letters=Array.from(name),advance=context.measureText(args[0]).width,split=[];
  for(let i=0;i<letters.length-1;i++){
    const tail=letters.slice(0,i+1).join(sep);
    const start=context.measureText(tail).width,end=context.measureText(tail+sep).width;
    const x=Math.round(384-advance/2+(start+end)/2);split.push(x);
    assert(!pixels.some(p=>p[0]===x),'visible ink crosses original transparent gap '+i);
  }
  for(let i=0;i<letters.length;i++){
    const start=split[i-1]??0,end=split[i]??768;
    assert(pixels.filter(p=>p[0]>start&&p[0]<end).length>200,'nonempty name glyph '+letters[i]);
  }
  const posX=x=>args[1]+(x/width-.5)*args[4];
  const posY=y=>args[2]+(.5-y/height)*args[5]-base;
  assert(posX(x0)>-1501&&posX(x1)<-1445);
  const clearance=posY(y1)-top;
  assert(clearance>1.1&&clearance<2.1);
  assert(posY(y0)-posY(y1)>3.5&&posY(y0)-posY(y1)<4.5);
  assert.equal(image[3],0);assert.equal(image.at(-1),0);
  const colorHash=createHash('sha256').update(image).digest('hex');
  console.log('AHMU-ROOF-NAME-RASTER', JSON.stringify({advance,mask:[x0,y0,x1,y1],split,inkPixels:pixels.length,
    gameInkX:[posX(x0),posX(x1)],gameInkHeight:[posY(y1),posY(y0)],eaveClearance:clearance,colorHash}));
});
