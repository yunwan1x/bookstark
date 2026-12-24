import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Source and actual release modules are exercised with the same assertions.
const release=process.env.MZ_CORNER_RELEASE;
const moduleURL=(dir,file)=>release?pathToFileURL(resolve(release,file)):new URL(`../src/${dir}/${file}`,import.meta.url);
const {cityMedia}=await import(moduleURL('world',release?'scenes.js':'city-media.js'));
const {adUV,campaigns}=await import(moduleURL('rendering','ad-art.js'));
const src=readFileSync(release?resolve(release,'game.js'):new URL('../src/core/game.js.in',import.meta.url),'utf8');
const a=src.indexOf('var CZ=-1872.65'),b=src.indexOf('function J4e',a),owner=src.slice(a,b);
const cut=owner.indexOf('// A three-sided local fit');
assert(a>=0&&b>a&&cut>0&&owner.endsWith('}'));
const old=owner.slice(0,cut)+'n(`中环购物中心`,-1709.35-6.85,c+13.25,-315.54,14,14.2,Math.PI,`#b93043`,`#fff4dc`),t(-1707.83,c-o(-1707.83,-314.02000000000004)+13.25,-314.02000000000004,.26,14.2,Math.SQRT2*kZ+.15,12136515,Math.PI/4),n(`中环购物中心`,-1706.31,c+13.25,-298.25,28.8,14.2,Math.PI/2,`#b93043`,`#fff4dc`)}';
const qa=src.indexOf('function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)'),qb=src.indexOf('function kbt()',qa);assert(qa>=0&&qb>qa);
const qsrc=src.slice(qa,qb),plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<=eps,`${a} vs ${b}`);
const corners=[-1709.35,-315.1,-1706.75,-312.5],color=0x30383b;
function run(text,K){
 const draw=[],boxes=[],names=[],floor=[],culls=new Map(),collisions=[],ramps=[],screen=[];
 const O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BoxGeometry(1,1,1),M7=new Map(),j7=new T.Object3D();
 const context={Math,K,O7,oufengCArch,M7,j7,P:T.Color,__mzMedia:{foldedDisplay:(...v)=>screen.push(plain(v))}};
 const {q4e,q,AZ,DZ,H4e,U4e}=vm.runInNewContext(text+'\n'+qsrc+'\n({q4e,q,AZ,DZ,H4e,U4e})',context);
 q4e((...v)=>draw.push(plain(v)),(...v)=>{
   q(...v);const [x,y,z,w,h,d,shade,yaw=0]=v;
   const detail=y>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5,size=detail?144:360;
   const bucket=M7.get([Math.floor(x/size),Math.floor(z/size),O7.uuid,+detail].join(':'));
   const [matrix,c]=bucket.items.at(-1);boxes.push({args:plain(v),xyzh:matrix.toArray(),shade:c.toArray()});
 },(...v)=>names.push(plain(v)),floor,culls,collisions,K,(...v)=>{
    const cb=v.at(-1),args=v.slice(0,-1),probes=[];
    for(const x of [-1872.5,-1800,-1710,-1708,-1706.9])for(const z of [-315,-310,-250,-209])probes.push(cb(x,z));
    ramps.push([plain(args),probes]);
 });
 return {draw,boxes,names,floor:plain(floor),culls:plain([...culls]),collisions:plain(collisions),ramps,screen,poses:plain([AZ,DZ,H4e,U4e]),base:K(...DZ),groups:M7.size};
}
const flat=()=>0,grade=(x,z)=>2+.012*(x+1791)-.006*(z+261);
const grounds=[flat,grade];
for(const [j,K] of grounds.entries()){
 const A=run(old,K),B=run(owner,K),frames=B.boxes.filter(x=>x.args[6]===color);
 test(`old floor, roofs, walking/roof ramps and collisions exactly preserved / grade ${j}`,()=>{
  for(const k of ['draw','floor','culls','collisions','ramps','poses'])assert.deepEqual(B[k],A[k],k);
  assert.deepEqual(B.boxes.filter(x=>x.args[6]!==color),A.boxes.filter(x=>x.args[6]!==12136515));
  assert.equal(A.boxes.filter(x=>x.args[6]===12136515).length,1);
  assert.equal(frames.length,3);assert.equal(A.names.length,2);assert.equal(B.names.length,1);
  assert.equal(B.screen.length,1);assert.equal(A.screen.length,0);
 });
 test(`real Three stock frames fit original fascia and preserve readable original name / grade ${j}`,()=>{
  const [points,bottom,top,id]=B.screen[0],span=points.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
  near(span,29.8);near(bottom,B.base+6.27);near(top,B.base+20.23);assert.equal(id,56);
  const [name,x,y,z,w,h,angle,bg,ink,font,parent,layout]=B.names[0];assert.equal(name,A.names[0][0]);assert.equal(name,A.names[1][0]);
  near(x,-1706.31);near(y,B.base+17.8);near(z,-288.9);near(w,9.9);near(h,5);near(angle,Math.PI/2);
  assert.equal(bg,'#393434');assert.equal(ink,'#fff1d0');assert.match(font,/^bold 91px/);assert.equal(parent,null);
  assert(z-w/2>points[0][1]+.5&&z+w/2<=-283.85);assert(y-h/2>bottom&&y+h/2<20.35+B.base);
  assert.equal(layout.lines.map(line=>line[0]).join(''),name);assert.deepEqual([layout.width,layout.height],[768,388]);
  near(w/h,layout.width/layout.height,.004);assert.deepEqual(layout.lines,[['中环','bold 190px "Noto Sans CJK SC", sans-serif',177],['购物中心','bold 166px "Noto Sans CJK SC", sans-serif',355]]);
  assert.equal(campaigns[id].title,'出站去逛街');
  let frameWidth=0;
  for(const [i,row] of frames.entries()){
   const m=new T.Matrix4().fromArray(row.xyzh),[cx,cy,cz,w,h,d,col,yaw]=row.args;
   frameWidth+=w;near(h,14.2);near(d,.06);near(cy+K(cx,cz),B.base+13.25);
   const p=points[i],q=points[i+1],dx=q[0]-p[0],dz=q[1]-p[1],length=Math.hypot(dx,dz),normal=new T.Vector3(-dz/length,0,dx/length);
   const plane=new T.Vector3(p[0],0,p[1]);
   // The dark frame uses the stock q box and lies wholly behind the display plane.
   for(const px of [-.5,.5])for(const py of [-.5,.5])for(const pz of [-.5,.5]){
    const world=new T.Vector3(px,py,pz).applyMatrix4(m);
    const front=world.clone().sub(plane).dot(normal);assert(front<-.0099&&front>=-.0701,`frame front ${front}`);
    assert(world.y>=B.base+6.14999&&world.y<=B.base+20.35001);
    assert(world.x>=-1723.21&&world.x<=-1706.31+.00001&&world.z>=-315.54-.00001&&world.z<=-283.84);
   }
  }
  near(frameWidth,30);
 });
}
const B=run(owner,flat),[points,bottom,top,id]=B.screen[0];
let fixture;
function mediaFixture(){
 if(fixture)return fixture;
 let canvases=0,requests=0;
 class FakeImage extends EventTarget{constructor(){super();this.complete=false;this.naturalWidth=0;}set src(v){this.url=v;requests++;}get src(){return this.url;}}
 globalThis.Image=FakeImage;
 globalThis.document={createElement(kind){assert.equal(kind,'canvas');canvases++;
  const grad=()=>({addColorStop(){}}),ctx=new Proxy({createLinearGradient:grad},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
  return {getContext:()=>ctx};}};
 const scene=new T.Scene(),media=cityMedia(T,scene,flat),art=media.art,material=art.material,texture=art.texture;
 const n=scene.children.length,version=texture.version,sites=media.sites.length,rooms=media.rooms.size,oldClock=art.clock.value;
 assert.equal(canvases,1);assert.equal(requests,1);
 const panel=media.foldedDisplay(points,bottom,top,id);
 return fixture={scene,media,art,material,texture,n,version,sites,rooms,oldClock,panel,counts:()=>[canvases,requests]};
}
test('one continuous original ad UV across all six front-facing triangles, no alternate atlas or animation',()=>{
 const g=mediaFixture().panel.geometry,p=g.getAttribute('position'),uv=g.getAttribute('uv'),cy=g.getAttribute('adCycle');
 assert.equal(p.count,18);assert.equal(uv.count,18);assert.equal(cy.count,18);assert.equal(g.index,null);
 const [l,b,r,t]=adUV(id,false),d=[0];for(let i=1;i<points.length;i++)d.push(d.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 let bytes=0;for(const a of Object.values(g.attributes))bytes+=a.array.byteLength;assert.equal(bytes,648);
 for(let i=0;i<3;i++){
  const ds=d[i+1]-d[i],dx=points[i+1][0]-points[i][0],dz=points[i+1][1]-points[i][1],normal=new T.Vector3(-dz/ds,0,dx/ds);
  const slots=[[i,0],[i+1,0],[i+1,1],[i,0],[i+1,1],[i,1]];
  for(const [j,[point,v]] of slots.entries()){
   const n=i*6+j;near(p.getX(n),points[point][0],.0002);near(p.getZ(n),points[point][1],.0002);near(p.getY(n),bottom+(top-bottom)*v,.00001);
   near(uv.getX(n),l+(r-l)*d[point]/d.at(-1));near(uv.getY(n),b+(t-b)*v);assert.deepEqual([cy.getX(n),cy.getY(n),cy.getZ(n),cy.getW(n)],[0,0,1,0]);
  }
  for(let j=0;j<2;j++){
   const n=i*6+j*3,a=new T.Vector3().fromBufferAttribute(p,n),v=new T.Vector3().fromBufferAttribute(p,n+1),w=new T.Vector3().fromBufferAttribute(p,n+2);
   assert(v.sub(a).cross(w.sub(a)).normalize().dot(normal)>.9999);
  }
  if(i<2){for(const [a,b] of [[i*6+1,(i+1)*6],[i*6+2,(i+1)*6+5]]){
   assert.deepEqual([p.getX(a),p.getY(a),p.getZ(a),uv.getX(a),uv.getY(a)],[p.getX(b),p.getY(b),p.getZ(b),uv.getX(b),uv.getY(b)]);
  }}
 }
 assert(g.boundingSphere.radius>10&&g.boundingSphere.radius<20);
});
test('production cityMedia uses the exact existing atlas, material and static weather uniforms without another canvas, image or animation registration',()=>{
 const {scene,media,art,material,texture,n,version,sites,rooms,oldClock,panel,counts}=mediaFixture();
 assert.deepEqual(counts(),[1,1]);assert.equal(material.map,texture);assert.equal(material.customProgramCacheKey(),'city-advertising-v1');
 assert.equal(scene.children.length,n+1);assert.equal(panel.parent,scene);assert.equal(panel.material,material);assert.equal(panel.material.map,texture);assert.equal(panel.material.side,T.FrontSide);
 assert.equal(panel.frustumCulled,true);assert.equal(texture.version,version);assert.deepEqual(counts(),[1,1]);
 assert.equal(media.sites.length,sites);assert.equal(media.rooms.size,rooms);assert.equal(media.art.clock.value,oldClock);
 assert.equal(panel.name,'连续转角电子屏 · 出站去逛街');
 media.setWeather('night');assert.equal(art.dark.value,1);media.setWeather('sunny');assert.equal(art.dark.value,0);
 assert.equal(art.clock.value,oldClock);assert.deepEqual(counts(),[1,1]);
 assert.equal(panel.geometry.getAttribute('position').count,18);assert.equal(panel.geometry.getAttribute('adCycle').count,18);
});

const w7a=src.indexOf('function W7('),w7b=src.indexOf('function Mbt(',w7a),w7src=src.slice(w7a,w7b);
const oldW7='function W7(e,t,n,r,i,a,o=0,s=`#285351`,c=`#fff0cb`,l=`bold 66px sans-serif`,parent=U){let u=document.createElement(`canvas`);u.width=768,u.height=128;let d=u.getContext(`2d`);s&&(d.fillStyle=s,d.fillRect(0,0,768,128)),d.fillStyle=c,d.font=l,d.textAlign=`center`,d.fillText(e,384,89);let f=new yi(u);f.colorSpace=Ke;let p=new I(new ma(i,a),new Dr({map:f,side:2,alphaTest:s?0:.35}));p.position.set(t,n,r),p.rotation.y=o,parent.add(p);return p}';
function signPaint(text,args){
 let n=0,canvas,ops=[];const U=new T.Group();
 const document={createElement(kind){assert.equal(kind,'canvas');n++;const ctx=new Proxy({fillRect:(...a)=>ops.push(['fillRect',...a]),fillText:(...a)=>ops.push(['fillText',...a])},{set:(o,k,v)=>(ops.push([k,v]),o[k]=v,true)});return canvas={getContext:(k)=>{assert.equal(k,'2d');return ctx;}};}};
 const {W7}=vm.runInNewContext(text+'\n({W7})',{U,document,yi:T.CanvasTexture,I:T.Mesh,ma:T.PlaneGeometry,Dr:T.MeshBasicMaterial,Ke:T.SRGBColorSpace});
 const argv=args.slice();if(argv[10]===null)argv[10]=undefined;
 const mesh=W7(...argv),tex=mesh.material.map;assert.equal(mesh.parent,U);assert.equal(U.children.length,1);assert.equal(tex.image,canvas);assert.equal(n,1);assert.equal(tex.colorSpace,T.SRGBColorSpace);
 return {n,ops,dims:[canvas.width,canvas.height],geom:[mesh.geometry.parameters.width,mesh.geometry.parameters.height],position:mesh.position.toArray(),rotation:mesh.rotation.y,alpha:mesh.material.alphaTest,side:mesh.material.side};
}
test('actual old W7 canvas, placement, material and default/explicit transparent sign paint operations unchanged for every unspecialised usage',()=>{
 for(const a of [['普通标牌',5,3,8,6,1],['另一处场馆',12,3,16,11.4,1.9,1.2,null,'#c0c5c9','600 83px sans-serif'],['暖色门牌',2,1,4,6.4,1.15,Math.PI,'#685146','#f2e8d5']])assert.deepEqual(signPaint(w7src,a),signPaint(oldW7,a));
});
test('actual local W7 paint uses one stock texture, the entire original name and two visible natural-aspect title rows; no alteration to the passed screen or shared art',()=>{
 const p=signPaint(w7src,B.names[0]);assert.equal(p.n,1);assert.deepEqual(p.dims,[768,388]);assert.deepEqual(p.geom,[9.9,5]);assert.deepEqual(p.position,[-1706.31,17.8,-288.9]);assert.equal(p.alpha,0);
 assert.deepEqual(p.ops.filter(x=>x[0]==='fillRect'),[['fillRect',0,0,768,388]]);
 assert.deepEqual(p.ops.filter(x=>x[0]==='fillText'),[['fillText','中环',384,177],['fillText','购物中心',384,355]]);
 assert.deepEqual(p.ops.filter(x=>x[0]==='font').slice(1),[['font','bold 190px "Noto Sans CJK SC", sans-serif'],['font','bold 166px "Noto Sans CJK SC", sans-serif']]);
});
