import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const code=readFileSync(new URL('../src/landmarks/culture-park.js',import.meta.url),'utf8');
const start=code.indexOf('    // Paired angular curls,');
const end=code.indexOf('    for(let y=0;y<=256;y+=64){',start);
assert(start>=0&&end>start);
const oldLoop=`    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const x=i*32,y=j*32;g.save();g.translate(x+16,y+16);g.rotate(((i+j)%4)*Math.PI/2);
      g.beginPath();g.moveTo(-15,15);g.lineTo(-15,-14);g.lineTo(14,-14);g.lineTo(14,13);g.lineTo(-10,13);
      g.lineTo(-10,-9);g.lineTo(9,-9);g.lineTo(9,7);g.lineTo(-4,7);g.lineTo(-4,-3);g.lineTo(4,-3);
      g.stroke();g.restore();
    }
`;
const restored=code.slice(0,start)+oldLoop+code.slice(end);
const baseline=process.env.MZ_SHUSHAN_BRONZE_BASELINE
  ?readFileSync(process.env.MZ_SHUSHAN_BRONZE_BASELINE,'utf8'):restored;
const kinds=[['paving','plaza'],['stone','slate'],['deck','plaza'],['metal','slate'],['glass','glass'],['strata','strata'],['bronze','bronze'],['lawn','lawn']];
const sha=b=>createHash('sha256').update(b).digest('hex');
const textureFn=(source,document)=>vm.runInNewContext(source.slice(source.indexOf('function texture('),source.indexOf('function surfaces('))+'\n(texture)',{document});
const pixel=(data,p)=>data.subarray(p*4,p*4+4);
const same=(a,b)=>a.every((x,i)=>x===b[i]);

function recorder(source,kind){
  const paths=[],overlays=[],base=[],strokes=[];
  let tx=0,ty=0,rotation=0,segments=[],saved=[];
  const g={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:(v,x,y)=>base.push({sha:sha(v.data),x,y}),
    createLinearGradient:(...coords)=>({coords,stops:[],addColorStop(...stop){this.stops.push(stop);}}),
    fillRect(...v){const f=this.fillStyle;overlays.push([typeof f==='string'?f:{coords:f.coords,stops:f.stops},...v]);},
    save(){saved.push([tx,ty,rotation]);},
    restore(){[tx,ty,rotation]=saved.pop();},
    translate(x,y){tx+=x;ty+=y;},
    rotate(v){rotation+=v;},
    beginPath(){segments=[];},
    moveTo(x,y){segments.push(['M',x,y]);},
    lineTo(x,y){segments.push(['L',x,y]);},
    stroke(){strokes.push({tx,ty,rotation,width:this.lineWidth,style:this.strokeStyle,segments});paths.push(segments);}
  };
  const canvas={getContext:()=>g};
  const tex=textureFn(source,{createElement:tag=>{assert.equal(tag,'canvas');return canvas;}})(T,kind);
  const config={width:canvas.width,height:canvas.height,colorSpace:tex.colorSpace,wrapS:tex.wrapS,wrapT:tex.wrapT,anisotropy:tex.anisotropy,minFilter:tex.minFilter,magFilter:tex.magFilter,flipY:tex.flipY,generateMipmaps:tex.generateMipmaps,repeat:tex.repeat.toArray(),offset:tex.offset.toArray(),rotation:tex.rotation};
  tex.dispose();
  assert.equal(saved.length,0);
  return {base,overlays,strokes,config};
}

test('inverse of the bronze-only stroke change restores the full old production source',()=>{
  assert.notEqual(code,baseline);
  assert.equal(restored,baseline);
  assert.equal(code.slice(end),baseline.slice(baseline.indexOf('    for(let y=0;y<=256;y+=64){')));
});

test('all eight original base rasters, texture shapes and final overlays are unchanged; non-bronze paint is identical',()=>{
  for(const [label,kind] of kinds){
    const A=recorder(baseline,kind),B=recorder(code,kind);
    assert.deepEqual(A.base,B.base,label);
    assert.equal(A.base.length,1);
    assert.deepEqual(A.config,B.config,label);
    assert.deepEqual(A.overlays,B.overlays,label);
    if(kind!=='bronze')assert.deepEqual(A,B,label);
  }
});

test('sixteen original repeat tiles use only the old dark pen in mirrored angular pairs, inside the protected 2..61 cell interior',()=>{
  const {strokes}=recorder(code,'bronze');
  assert.equal(strokes.length,16);
  assert.equal(new Set(strokes.map(v=>[v.tx,v.ty].join(','))).size,16);
  for(const s of strokes){
    assert([32,96,160,224].includes(s.tx)&&[32,96,160,224].includes(s.ty));
    assert.equal(s.rotation,0);
    assert.equal(s.width,1.2);
    assert.equal(s.style,'rgba(37,34,35,.65)');
    const n=s.segments.length;
    assert.equal(n%2,0);
    assert(n>=48);
    const m=s.segments.slice(0,n/2),r=s.segments.slice(n/2);
    assert.deepEqual(m.map(([op,x,y])=>[op,-x,y]),r);
    assert(m.filter(v=>v[0]==='M').length>=3);
    let length=0;
    for(let i=0;i<n;i++){
      const [op,x,y]=s.segments[i];
      assert(Math.abs(x)<=28&&Math.abs(y)<=28);
      if(op==='L'){
        assert(i>0);
        const [,X,Y]=s.segments[i-1];
        assert(x===X||y===Y,'original angular penwork');
        length+=Math.hypot(x-X,y-Y);
      }
    }
    assert(length>=350);
  }
});

function native(source,kind,createCanvas){
  const bases=[];
  const canvas=createCanvas(256,256);
  const g=canvas.getContext('2d');
  const old=g.putImageData.bind(g);
  g.putImageData=(data,x,y)=>{bases.push(Buffer.from(data.data));old(data,x,y);};
  const tex=textureFn(source,{createElement:tag=>{assert.equal(tag,'canvas');return canvas;}})(T,kind);
  assert.equal(tex.image,canvas);
  assert.equal(bases.length,1);
  const final=Buffer.from(g.getImageData(0,0,256,256).data);
  const png=canvas.toBuffer('image/png');
  tex.dispose();
  return {base:bases[0],final,png};
}

const reference=process.env.MZ_SHUSHAN_BRONZE_A;
const masks=process.env.MZ_SHUSHAN_BRONZE_MASKS;
test('actual Native Canvas source paint passes the fixed independent raw-pixel protection and density gate', {skip:!reference},()=>{
  assert(masks&&process.env.MZ_SHUSHAN_BRONZE_BASELINE);
  const require=createRequire(import.meta.url);
  const {createCanvas}=require('@napi-rs/canvas');
  const {PNG}=require('pngjs');
  const decode=(dir,name)=>PNG.sync.read(readFileSync(resolve(dir,name)));
  const raw=name=>{
    const p=decode(masks,name+'.png');
    assert.equal(p.width,256);assert.equal(p.height,256);
    return Array.from({length:65536},(_,i)=>p.data[i*4]>0);
  };
  const refs=JSON.parse(readFileSync(resolve(reference,'receipt.json'),'utf8')).native.maps;
  const overlay=raw('raw-overlay-protected'),domain=raw('raw-new-motif-interior'),target=raw('raw-A-to-B-allowed');
  assert.equal(overlay.filter(Boolean).length,3584);
  assert.equal(domain.filter(Boolean).length,56064);
  assert.equal(target.filter(Boolean).length,58928);
  const oldBase=decode(reference,'bronze-actual-observed-base.png').data;
  const oldFinal=decode(reference,'map-bronze.png').data;
  assert.equal(sha(oldBase),'a452d73351dda2083375b716928745f69087c68258eef81fadcb4b61aad249d8');
  assert.equal(sha(oldFinal),'a24549ac3c38582c31836d707971ed302e1c4b4a312fbf7445d6d23f8c62a741');
  const summaries=[];
  let candidate;
  for(const [label,kind] of kinds){
    const A=native(baseline,kind,createCanvas),B=native(code,kind,createCanvas);
    assert.deepEqual(A.base,B.base,label);
    const ref=refs.find(x=>x.label===label);
    assert.equal(sha(B.base),ref.initialBaseRGBASHA,label+' actual old DOM base');
    if(kind!=='bronze')assert.deepEqual(A.final,B.final,label);
    else candidate=B;
    summaries.push({label,base:sha(B.base),nativeA:sha(A.final),nativeB:sha(B.final),originalDOM:ref.rgbaSHA});
  }
  const counts=Array.from({length:16},()=>({strongChanged:0,newInk:0}));
  const errors={overlayChanged:0,outsideTarget:0,newInkOutsideDomain:0,range:0,alpha:0};
  for(let i=0;i<65536;i++){
    const b=pixel(candidate.final,i),a=pixel(oldFinal,i),base=pixel(oldBase,i);
    const changed=!same(a,b),ink=!same(b,base)&&!overlay[i];
    if(overlay[i]&&changed)errors.overlayChanged++;
    if(!target[i]&&changed)errors.outsideTarget++;
    if(ink&&!domain[i])errors.newInkOutsideDomain++;
    if(b[3]!==255)errors.alpha++;
    if(!overlay[i]&&[0,1,2].some(c=>b[c]>base[c]||b[c]<[37,34,35][c]))errors.range++;
    const record=counts[Math.floor(i/16384)*4+Math.floor((i%256)/64)];
    if(ink)record.newInk++;
    if([0,1,2].some(c=>Math.abs(b[c]-a[c])>=2))record.strongChanged++;
  }
  const report={scope:'Native source Canvas only; not DOM/WebGL B, not game screenshot',summaries,errors,counts};
  console.log('SHUSHAN-BRONZE-NATIVE',JSON.stringify(report));
  assert.deepEqual(errors,{overlayChanged:0,outsideTarget:0,newInkOutsideDomain:0,range:0,alpha:0});
  assert(counts.every(r=>r.strongChanged>=128&&r.newInk>=256));
  if(process.env.MZ_SHUSHAN_BRONZE_NATIVE_OUT){
    const dir=process.env.MZ_SHUSHAN_BRONZE_NATIVE_OUT;
    writeFileSync(resolve(dir,'native-source-bronze.png'),candidate.png,{flag:'wx'});
    writeFileSync(resolve(dir,'native-source-proof.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  }
});
