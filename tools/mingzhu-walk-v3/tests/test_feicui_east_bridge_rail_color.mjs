// Original bridge owner expressions, stock geometry and historical game maps.
// A supplied release ZIP adds the actual packed coordinates; Native Canvas is optional.
// Isolated source component checks, not normal gameplay, field survey or FPS.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {walkingBridge} from '../src/landmarks/parks/feicui-lake.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';
import {shoreMaterial} from '../src/landmarks/swan/swan-lake.js';
import {configureFeicuiGround,feicuiGround,feicuiShoreDistance,feicuiWaterLevel,smoothFeicui} from '../src/landmarks/parks/feicui-terrain.js';
import {configureNanyanGround,nanyanGround,nanyanWater} from '../src/landmarks/parks/nanyan-terrain.js';
import {expandMap} from '../src/world/map-paths.js';
const root=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const src='src/landmarks/parks/feicui-lake.js',wet='src/landmarks/parks/nanyan-lake.js';
const oldRef=process.env.MZ_FEICUI_OLD_REF;
const current=read(src),nanyanSource=read(wet);
const oldRail="const y=height(s),Y=height(t),rail=road?'#a0a5a0':'#486156';";
const newRail="const y=height(s),Y=height(t),rail=options.railColor??(road?'#a0a5a0':'#486156');";
const oldFoot='  const foot=Object.values(data.footbridges).map(points=>bridge(T,root,points,ground,absolute,deck));';
const newFoot=`  // Historical public aerials support a lighter neutral finish on the long east bridge.
  // Only its existing rail parts change tint; other bridges keep their defaults.
  const foot=Object.entries(data.footbridges).map(([key,points])=>bridge(T,root,points,ground,absolute,deck,false,
    key==='330070947'?{railColor:'#c5cbc7'}:undefined));`;
const reverse=current.replace(newRail,oldRail).replace(newFoot,oldFoot);
const gitOld=f=>execFileSync('git',['show',oldRef+':tools/mingzhu-walk-v3/'+f],{cwd:root,encoding:'utf8'});
const legacy=oldRef?gitOld(src):reverse;
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const oldBridge=new Function('waterY','smoothFeicui',cut(legacy,'const clamp=','export {line as pathLine')+'return bridge;')(feicuiWaterLevel,smoothFeicui);
const native=process.env.MZ_FEICUI_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_FEICUI_NATIVE_CANVAS):null;
globalThis.document={createElement(tag){assert.equal(tag,'canvas');if(native)return native.createCanvas(1,1);
 const canvas={width:1,height:1};let data;const g=new Proxy({canvas,createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),putImageData:d=>data=new Uint8ClampedArray(d.data),getImageData:(_x,_y,w,h)=>({data:data??new Uint8ClampedArray(w*h*4)})},{get(o,k){return k in o?o[k]:()=>{};}});canvas.getContext=()=>g;return canvas;
}};
const maps=[{label:'tracked source maps',feicui:JSON.parse(read('src/assets/feicui-map.json')),nanyan:JSON.parse(read('src/assets/nanyan-map.json'))}];
if(process.env.MZ_FEICUI_MAP_ZIP){const unzip=name=>execFileSync('unzip',['-p',process.env.MZ_FEICUI_MAP_ZIP,name],{maxBuffer:100*1024*1024});const packed=JSON.parse(unzip('assets/district.json'));const data=expandMap(packed,new Uint8Array(unzip('assets/'+packed.pathFile)));assert(data.feicuiMap&&data.nanyanMap);maps.push({label:'actual packed release maps',feicui:data.feicuiMap,nanyan:data.nanyanMap});}
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const texture=t=>t&&[t.image.width,t.image.height,t.colorSpace,t.wrapS,t.wrapT,t.anisotropy,digest(t.image.getContext('2d').getImageData(0,0,t.image.width,t.image.height).data)];
const describe=o=>({name:o.name,type:o.type,count:o.count??1,geo:Object.entries(o.geometry.attributes).map(([k,v])=>[k,v.count,v.itemSize,digest(v.array)]),idx:o.geometry.index&&digest(o.geometry.index.array),matrix:o.matrixWorld.elements,instance:o.instanceMatrix&&digest(o.instanceMatrix.array),mat:[o.material.type,o.material.color.getHex(),o.material.roughness,o.material.metalness,o.material.side,o.material.depthWrite,o.material.depthTest,texture(o.material.map)],cast:o.castShadow,receive:o.receiveShadow});
function owner(code,bridge,data,ground,wetland=false){
 const root=new T.Group(),m=streetMaterials(T,null),deck=shoreMaterial(T,'wood'),asphalt=new T.MeshStandardMaterial({color:0x6d706d,roughness:.97,side:T.DoubleSide}),absolute=landmarkKit(T,m,root,()=>0);
 const calls=[];for(const k of ['rod','box','cyl']){const fn=absolute[k];absolute[k]=(...v)=>{calls.push([k,...v]);return fn(...v);};}
 const s=wetland?cut(nanyanSource,'  const bridges=','  mapFill('):cut(code,'  const foot=','  buildPlaza(');
 const paths=wetland?new Function('T','root','data','ground','absolute','wood','walkingBridge','nanyanWater',s+'return bridges;')(T,root,data,ground,absolute,deck,bridge,nanyanWater):new Function('T','root','data','ground','absolute','deck','asphalt','bridge',s+'return decks;')(T,root,data,ground,absolute,deck,asphalt,bridge);
 const beforeBridgework=root.children.length;absolute.finish();root.updateMatrixWorld(true);
 const mirror=wetland?[]:new Function('root','beforeBridgework',cut(code,'  const mirrorObjects=','  const lamps=')+'return mirrorObjects.map(o=>root.children.indexOf(o));')(root,beforeBridgework);
 const query=wetland?null:new Function('decks','ground','feicuiShoreDistance',cut(code,'  function deckAt(','  return {views,')+'return { '+cut(code,'    deckLevel(','    rest(')+' };')(paths,ground,feicuiShoreDistance);
 const sample=paths.map(b=>{const points=[];for(let n=0;n<=Math.ceil(b.path.length);n++){const s=Math.min(n,b.path.length),[x,z,yaw]=b.path.at(s);for(const side of [-1,0,1]){const X=x+Math.cos(yaw)*(b.half-.35)*side,Z=z-Math.sin(yaw)*(b.half-.35)*side,rise=b.height(s)-ground(X,Z);points.push([s,side,x,z,yaw,b.height(s),rise,b.path.locate(X,Z,b.half-.09),query?.deckLevel(X,Z,rise,.35),query?.blocked(X,Z,rise,false),query?.blocked(X,Z,rise,true),query?.deckLevel(X,Z,rise+10,.35)]);}}return {length:b.path.length,half:b.half,road:b.road,breaks:b.path.breaks,points};});
 const meshes=root.children.map(describe),colors=root.children.filter(o=>o.instanceColor).map(o=>{const c=new T.Color(),list=[];for(let i=0;i<o.count;i++){o.getColorAt(i,c);list.push(c.getHexString());}return list;});
 const mat=new Set(),geo=new Set(),tex=new Set();root.traverse(o=>{if(o.isMesh){mat.add(o.material);geo.add(o.geometry);}});for(const v of [...Object.values(m),deck,asphalt]){if(v.isMaterial)mat.add(v);if(v.isBufferGeometry)geo.add(v);}for(const v of mat)if(v.map)tex.add(v.map);for(const v of geo)v.dispose();for(const v of mat)v.dispose();for(const v of tex)v.dispose();
 return {calls,meshes,colors,sample,mirror,meshCount:root.children.length};
}
test('only east rail color and owner selection change; all remaining source is byte identical',()=>{assert(current.includes(newRail)&&current.includes(newFoot));assert.equal(reverse,legacy);if(oldRef)assert.equal(nanyanSource,gitOld(wet));});
for(const map of maps){
 test(map.label+': true east/west/road owner geometry, materials, colors, samples and reflection registration',()=>{
   assert.deepEqual(Object.keys(map.feicui.footbridges),['330070947','835974847']);configureFeicuiGround(map.feicui);const ground=(x,z)=>feicuiGround(x,z,0);
   const a=owner(legacy,oldBridge,map.feicui,ground),b=owner(current,walkingBridge,map.feicui,ground);
   assert.deepEqual(b.meshes,a.meshes);assert.deepEqual(b.sample,a.sample);assert.deepEqual(b.mirror,a.mirror);assert.equal(b.meshCount,a.meshCount);assert.equal(a.calls.length,b.calls.length);
   const diff={rod:0,box:0};for(let i=0;i<a.calls.length;i++){const x=a.calls[i],y=b.calls[i];if(i<510){assert(x.includes('#486156')&&y.includes('#c5cbc7'));assert.deepEqual(y,x.map(v=>v==='#486156'?'#c5cbc7':v));diff[x[0]]++;}else assert.deepEqual(y,x);}
   // First bridge's railing is emitted before its piers. All later rail and
   // pier colors (including west and road) must stay precisely as before.
   assert.deepEqual(diff,{rod:340,box:170});assert.equal(a.colors.length,b.colors.length);const changes=[];for(let j=0;j<a.colors.length;j++){assert.equal(a.colors[j].length,b.colors[j].length);let n=0;for(let i=0;i<a.colors[j].length;i++)if(a.colors[j][i]!==b.colors[j][i]){assert.equal(a.colors[j][i],'486156');assert.equal(b.colors[j][i],'c5cbc7');n++;}changes.push(n);}assert.deepEqual(changes,[340,170]);
   assert.equal(a.calls.filter(v=>v.includes('#486156')).length,708);assert.equal(b.calls.filter(v=>v.includes('#486156')).length,198);assert.equal(a.calls.filter(v=>v.includes('#a0a5a0')).length,324);assert.equal(b.calls.filter(v=>v.includes('#a0a5a0')).length,324);console.log(map.label,JSON.stringify({meshes:a.meshCount,parts:a.calls.length,changed:diff,samples:a.sample.map(v=>v.points.length),mirror:a.mirror}));
 });
 test(map.label+': actual south wetland caller options, original rail colors and all geometry unchanged',()=>{configureNanyanGround(map.nanyan);const ground=(x,z)=>nanyanGround(x,z,0),a=owner(legacy,oldBridge,map.nanyan,ground,true),b=owner(current,walkingBridge,map.nanyan,ground,true);assert(a.calls.length>0&&a.calls.some(v=>v.includes('#486156')));assert.deepEqual(b,a);console.log(map.label+' wetland control',JSON.stringify({bridges:a.sample.length,parts:a.calls.length,meshes:a.meshCount}));});
}
