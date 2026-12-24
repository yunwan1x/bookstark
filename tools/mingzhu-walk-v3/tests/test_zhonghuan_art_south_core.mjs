import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {gallerySouthCore as core,gallerySouthCoreGeometry,paintGallerySouthCore} from '../src/landmarks/zhonghuan-art-south-core.js';
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const find=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf(b,source.indexOf('function '+a+'(')+1));
const IS=[-2138.2,-202.7],end=[-2056.1,-201.1];
const LS=Math.hypot(end[0]-IS[0],end[1]-IS[1]),RS=24.9,VS=6.2,HS=21.7;
const zS=(end[0]-IS[0])/LS,BS=(end[1]-IS[1])/LS;
const US=(u,v)=>[IS[0]+u*zS-v*BS,IS[1]+u*BS+v*zS];
const WS=(l,t,r,b)=>[US(l,t),US(r,t),US(r,b),US(l,b),US(l,t)];
const approx=(a,b,e=4e-5)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
const g=gallerySouthCoreGeometry(T),p=g.attributes.position;

test('actual Three mesh retains all lower cuts and subtle folds on the old south-only block face',()=>{
  assert.equal(core.start,46.5);assert.equal(core.width,27.5);assert.equal(core.height,6.2);
  assert.equal(core.holes.length,10);assert.equal(core.seams.length,11);
  assert.equal(g.attributes.color.count,p.count);assert.ok(g.attributes.normal.array.every(Number.isFinite));
  for(let k=0;k<p.count;k++){
    assert.ok(p.getX(k)>.02&&p.getX(k)<core.width-.02);
    assert.ok(p.getY(k)>.02&&p.getY(k)<core.height-.02);
    assert.ok(p.getZ(k)>.020&&p.getZ(k)<.066);
  }
  assert.equal(g.index.count/3,252);assert.ok(g.boundingSphere.radius>13);
  const dark=new T.Color(0x41535e),c=g.attributes.color,tri=g.index;
  let darkTriangles=0;const darkArea=[];
  for(let k=0;k<tri.count;k+=3){
    const vertices=[tri.getX(k),tri.getX(k+1),tri.getX(k+2)];
    const [a,b,C]=vertices.map(i=>new T.Vector3().fromBufferAttribute(p,i));
    const n=b.sub(a).cross(C.sub(a));assert.ok(n.z>1e-9,'all real triangles face south, even the thin trims');
    if(vertices.every(i=>Math.abs(c.getX(i)-dark.r)<1e-6&&Math.abs(c.getY(i)-dark.g)<1e-6&&Math.abs(c.getZ(i)-dark.b)<1e-6)){
      darkTriangles++;darkArea.push(n.z*.5);
    }
  }
  assert.equal(darkTriangles,core.holes.reduce((sum,poly)=>sum+poly.length-2,0));
  const area=darkArea.reduce((a,b)=>a+b,0);
  assert.ok(area>8.75&&area<11.5,'about 5–7% glazing, preserving the photo-supported sparse lower surface');
  const name=core.name;assert.equal(name.text.replace(/\s/g,''),'中環藝術館');
  assert.equal(name.text.split('　').length,5,'real space between the five naturally proportioned glyphs');
  approx(name.width/name.height,768/128);assert.match(name.font,/^600 /);
  assert.ok(name.u-name.width/2>.1&&name.u+name.width/2<core.width-.1);
  assert.ok(name.y-name.height/2>.03&&name.y+name.height/2<core.height);
});

function fakeCanvas(){
  const fills=[],rects=[],paths=[],text=[];
  let tx=0,ty=0,sx=1,sy=1,styles=[],path=[];
  const ctx={fillStyle:null,textAlign:null,font:null,
    beginPath(){path=[];},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},closePath(){},
    fill(){fills.push(this.fillStyle);paths.push(path);},fillRect(...a){rects.push([...a,this.fillStyle]);},
    save(){styles.push([tx,ty,sx,sy,this.fillStyle,this.textAlign,this.font]);},
    restore(){[tx,ty,sx,sy,this.fillStyle,this.textAlign,this.font]=styles.pop();},
    translate(x,y){tx=x;ty=y;},scale(x,y){sx=x;sy=y;},
    fillText(label,x,y){text.push({label,x:tx+sx*x,y:ty+sy*y,sx,sy,style:this.fillStyle,font:this.font,align:this.textAlign});}
  };
  return {ctx,fills,rects,paths,text,canvas:{getContext:()=>ctx,width:0,height:0}};
}

test('one existing reflection canvas uses exactly the same polygon vertex coordinates and the original W7 name alignment',()=>{
  const {ctx,paths,text}=fakeCanvas();paintGallerySouthCore(ctx,1024,256,LS,HS);
  const m=paths.flat();assert.equal(m.length,p.count);
  for(let k=0;k<p.count;k++){approx(m[k][0],(core.start+p.getX(k))*1024/LS);approx(m[k][1],256*(1-p.getY(k)/HS));}
  assert.equal(text.length,1);const n=core.name,t=text[0];assert.equal(t.label,n.text);assert.equal(t.style,n.color);assert.equal(t.font,n.font);assert.equal(t.align,'center');
  approx(t.x,(core.start+n.u)*1024/LS);approx(t.y,256*(1-n.y/HS)+n.height*256/(128*HS)*25);
  approx(t.sx,n.width*1024/(LS*768));approx(t.sy,n.height*256/(HS*128));
});

const samples=[[[.1,.1],[.12,.3],[.14,.1]],[[.7,.3],[.73,.5],[.73,.2]]];
const common={LS,RS,VS,HS,BS,zS,US,WS,FS:{roofPads:[[WS(7,3,9,6)]],southApertures:samples}};

test('original building owner keeps both complete solid cores, old polygon openings, four collision pillars, and one thin instance plus existing transparent name',()=>{
  const scene=new T.Group(),poly=[],box=[],collision=[],sign=[];
  const ground=(x,z)=>(x+2100)*.038+(z+189)*.023;
  const ctx={...common,P:T.Color,_r:T.BufferGeometry,F:T.Float32BufferAttribute,
    Gi:T.Shape,Wi:T.Path,ga:T.ShapeGeometry,Oa:T.MeshLambertMaterial,I:T.Mesh,
    gallerySouthCore:core,gallerySouthCoreGeometry,W7:(...v)=>sign.push(v),
    scene,poly:(...v)=>poly.push(v),box:(...v)=>box.push(v),ground,collision};
  vm.runInNewContext(find('Fbe','function Ibe(')+';Fbe(scene,poly,box,ground,collision);',ctx);
  const catalog=poly.find(x=>x[4]==='zhonghuan-art-east-core');
  const [xm,zm]=US(LS/2,RS/2),floor=ground(xm,zm);
  assert.deepEqual(JSON.parse(JSON.stringify(catalog)),[WS(46.5,5.3,74,RS),6.34,0,14539985,'zhonghuan-art-east-core',[],0,false,true,0,0,floor,floor]);
  assert.deepEqual(poly.filter(x=>x[4]!=='zhonghuan-art-east-core').map(x=>x[4]),['zhonghuan-art-inner','zhonghuan-art-soffit','zhonghuan-art-roof','zhonghuan-art-roof-panel','zhonghuan-art-west-core']);
  assert.deepEqual(collision.map(a=>[...a]),[[32.2,4.6],[32.2,20.3],[42.3,4.6],[42.3,20.3]].map(([x,z])=>[...US(x,z),.31,.31,VS]));
  assert.ok(box.slice(0,4).every(v=>v[3]===.62&&v[4]===VS&&v[5]===.62));
  assert.equal(box.length,5);assert.equal(scene.children.length,4,'four original shape faces retain explicit holes');
  const [x,y,z,w,h,d,col,yaw,added]=box[4];const [a,b]=US(core.start,RS);approx(x,a);approx(z,b);approx(y+ground(x,z),floor);assert.deepEqual([w,h,d,col],[1,1,1,0xffffff]);approx(yaw,-Math.atan2(BS,zS));
  assert.equal(added.index.count,g.index.count);
  assert.equal(sign.length,1);const [text,tx,ty,tz,sw,sh,turn,bg,tone,font,root]=sign[0],n=core.name;const [ex,ez]=US(core.start+n.u,RS+.072);
  assert.equal(text,n.text);approx(tx,ex);approx(ty,floor+n.y);approx(tz,ez);assert.equal(sw,n.width);assert.equal(sh,n.height);approx(turn,yaw);assert.equal(bg,null);assert.equal(tone,n.color);assert.equal(font,n.font);assert.equal(root,scene);
});

test('old Lbe dimensions, pool shader, upper holes, and new shared lower painter all remain active in exact production code',()=>{
  const art=fakeCanvas(),oldTexture=class{constructor(c){this.image=c;}};
  const material={onBeforeCompile(){this.called=1;}},ctx={...common,paintGallerySouthCore,document:{createElement:()=>art.canvas},yi:oldTexture,Ke:T.SRGBColorSpace,N:T.Vector3,M:T.Vector2,material,flat:()=>5};
  vm.runInNewContext(find('Lbe','}var GS=')+'};Lbe(material,flat)',ctx);
  assert.deepEqual([art.canvas.width,art.canvas.height],[1024,256]);
  assert.equal(art.rects.length,2);assert.deepEqual(art.rects[0],[0,0,1024,256*(1-VS/HS),'#c6caca']);
  assert.deepEqual(art.rects[1],[46.5/LS*1024,256*(1-VS/HS),27.5/LS*1024,256-256*(1-VS/HS),'#c6caca']);
  assert.equal(art.fills[0],'#425457');assert.equal(art.fills[1],'#425457');assert.equal(art.text[0].label,core.name.text);
  const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};material.onBeforeCompile(shader,{});
  assert.equal(material.called,1);assert.equal(shader.uniforms.galleryFacade.value.image,art.canvas);
  assert.deepEqual(shader.uniforms.gallerySize.value.toArray(),[LS,HS]);
  assert.equal(material.customProgramCacheKey(),'zhonghuan-art-pool-reflection');assert.match(shader.fragmentShader,/texture2D\(galleryFacade,uv\)/);
  assert.match(source,/zhonghuanArtPool:\[-2080,-132,-2\.78\]/);
  assert.match(source,/zhonghuanArtArcade:\[-2102,-216,\.06\]/);
  const oldPool=find('Ibe','function Lbe(');assert.match(oldPool,/FS\.coping[\s\S]+\[FS\.pool\]/);assert.match(oldPool,/n\.set\(FS\.pool,\.83\)/);
  const venue=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');assert.match(venue,/\['zhonghuanArtArcade','中环艺术馆','art','光与色','当代版画展'\]/);
  const doors=readFileSync(new URL('../src/landmarks/venues/venue-doors.js',import.meta.url),'utf8');assert.match(doors,/range>2\.55/);
});

// Run with MZ_ZHONGHUAN_CANVAS=path/to/@napi-rs/canvas. This is an actual CJK
// software canvas check, not a WebGL acceptance substitute. The production
// W7 is executed unchanged; both the facade and its mirrored text use the
// same local descriptor and 768x128 reference layout.
const native=process.env.MZ_ZHONGHUAN_CANVAS?createRequire(import.meta.url)(process.env.MZ_ZHONGHUAN_CANVAS):null;
function inkGroups(w,h,hit){
  const columns=Array(w).fill(null);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(hit(x,y)){
    const p=columns[x]??(columns[x]={lo:y,hi:y,count:0});p.lo=Math.min(p.lo,y);p.hi=Math.max(p.hi,y);p.count++;
  }
  const groups=[];let g=null;
  for(let x=0;x<=w;x++){
    const p=columns[x];if(!p){if(g)groups.push(g);g=null;continue;}
    if(!g)g={l:x,r:x,lo:p.lo,hi:p.hi,count:0};
    g.r=x;g.lo=Math.min(g.lo,p.lo);g.hi=Math.max(g.hi,p.hi);g.count+=p.count;
  }
  return groups;
}

test('real CJK raster: five independent natural-width glyphs, stronger strokes, and no ink reaching the nearest lower window', {skip:!native},()=>{
  for(const weight of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+weight+'.ttc');
  const {name}=core;
  const parent=new T.Group(),ctx={document:{createElement:()=>native.createCanvas(768,128)},yi:T.CanvasTexture,Ke:T.SRGBColorSpace,I:T.Mesh,ma:T.PlaneGeometry,Dr:T.MeshBasicMaterial,U:parent,
    name,parent};
  vm.runInNewContext(find('W7','function Mbt(')+';W7(name.text,0,name.y,0,name.width,name.height,0,null,name.color,name.font,parent)',ctx);
  assert.equal(parent.children.length,1);const mesh=parent.children[0];assert.equal(mesh.material.alphaTest,.35);assert.equal(mesh.geometry.parameters.width,name.width);assert.equal(mesh.geometry.parameters.height,name.height);
  const bitmap=mesh.material.map.image,raw=bitmap.getContext('2d').getImageData(0,0,768,128).data;
  const groups=inkGroups(768,128,(x,y)=>raw[(y*768+x)*4+3]>=90);
  assert.equal(groups.length,5,'five clearly separated ink groups rather than disconnected glyph fragments');
  const coverage=group=>group.count/((group.r-group.l+1)*(group.hi-group.lo+1));
  for(const g of groups){
    const width=(g.r-g.l+1)*name.width/768,height=(g.hi-g.lo+1)*name.height/128;
    assert.ok(width/height>.75&&width/height<1.18,`native glyph aspect ${width/height}`);
    const top=name.y+(.5-g.lo/128)*name.height;
    assert.ok(top<1.72&&name.y+(.5-g.hi/128)*name.height>.46,'ink remains lower than the real near window edge at y=1.8');
  }
  assert.ok(groups[0].l>=10&&groups.at(-1).r<758,'no ink gets clipped by the original W7 texture');
  const old=native.createCanvas(768,128).getContext('2d');old.font='300 90px "Noto Sans CJK TC", sans-serif';old.textAlign='center';old.fillStyle=name.color;old.fillText('中環藝術館',384,89);
  const oldPixels=old.getImageData(0,0,768,128).data,oldGroups=inkGroups(768,128,(x,y)=>oldPixels[(y*768+x)*4+3]>=90);
  const mean=arr=>arr.reduce((a,b)=>a+coverage(b),0)/arr.length;
  assert.ok(mean(groups)>mean(oldGroups)*1.18,'stronger real CJK strokes, not merely a font property');
  // Run actual painter in its actual-sized mirror atlas and isolate the
  // final name raster from the unmodified old wall, folds and glazing.
  const ref=native.createCanvas(1024,256).getContext('2d');ref.fillStyle='#c6caca';ref.fillRect(core.start/LS*1024,256*(1-VS/HS),core.width/LS*1024,256*VS/HS);
  let before,after;
  const wrapper=new Proxy(ref,{get(o,k){if(k==='fillText')return (...a)=>{before=o.getImageData(0,0,1024,256).data;o.fillText(...a);after=o.getImageData(0,0,1024,256).data;};const v=Reflect.get(o,k,o);return typeof v==='function'?v.bind(o):v;},set(o,k,v){Reflect.set(o,k,v,o);return true;}});
  paintGallerySouthCore(wrapper,1024,256,LS,HS);
  assert.ok(before&&after);
  const reflected=inkGroups(1024,256,(x,y)=>{const i=(y*1024+x)*4;return Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>=15;});
  assert.equal(reflected.length,5,'same five natural-width glyphs survive in the unchanged mirror canvas resolution');
  for(const g of reflected){const width=(g.r-g.l+1)*LS/1024,height=(g.hi-g.lo+1)*HS/256;assert.ok(width/height>.65&&width/height<1.28);}
  console.log('CJK ink',JSON.stringify({groups,coverage:{R1:mean(oldGroups),R2:mean(groups)},reflected}));
});
