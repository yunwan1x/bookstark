import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {SHOP_THEMES,entryLayout,entryFixtures,packageDisplay} from '../src/commerce/shop-layout.js';

const s=readFileSync(new URL('../src/commerce/shop-layout.js',import.meta.url),'utf8');
const v=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
const profile=s.slice(s.indexOf('// Generic packaged display stock'),s.indexOf('// Keep the window display and threshold'));
const helper=v.slice(v.indexOf('// Generic convenience and milk shop set dressing'),v.indexOf('// Only the existing generated generic salon'));
assert(profile.startsWith('// Generic packaged display stock')&&profile.endsWith('}\n\n'));
assert(helper.startsWith('// Generic convenience')&&helper.endsWith('}\n\n'));
const {genericGroceryDisplay,groceryDisplayProfile}=new Function('packageDisplay',helper+'return {genericGroceryDisplay,groceryDisplayProfile};')(packageDisplay);
const once=(txt,a,b)=>{assert.equal(txt.split(a).length,2,a);return txt.replace(a,b)};
const literal="        box(u,.59+h*.5,z,size,h,length,tone);\n        label(u,.61+h*.42,z+length*.51,size*.69,h*.56,books?'#ede0c2':'#eee8d4');\n        label(u,.585+h*.76,z+length*.55,size*.59,.013,accent);";
const oldS=once(once(s,profile,''),'        packageDisplay(box,label,u,z,size,h,length,tone,books,accent);',literal);
const oldV=once(once(once(once(once(v,helper,''),"import {entryFixtures,entryFrame,entryLayout,packageDisplay} from '../../commerce/shop-layout.js';","import {entryFixtures,entryFrame,entryLayout} from '../../commerce/shop-layout.js';"),' const groceryPackages=genericGroceryDisplay(bay,kind)?[]:null;\n',''),"    if(category==='grocery'){\n     if(groceryPackages&&rows===3&&y>0)\n      groceryPackages.push([px,h,z+.08,((w-.19)/n)*.82,.105+(j%3)*.052,tone]);\n     else ball(px,h+.16,z+.08,.20,.21,.21,tone);\n    }","    if(category==='grocery')ball(px,h+.16,z+.08,.20,.21,.21,tone);"),' if(groceryPackages)groceryDisplayProfile(k,groceryPackages,bay.theme.accent);\n','');

test('strict generic convenience and milk scope and complete two-source inverse',()=>{
 const parent=process.env.MZ_CONVENIENCE_BASE;
 if(parent){
  const dir=fileURLToPath(new URL('../',import.meta.url)),git=p=>execFileSync('git',['show',parent+':tools/mingzhu-walk-v3/'+p],{cwd:dir,encoding:'utf8'});
  assert.equal(oldS,git('src/commerce/shop-layout.js'));
  assert.equal(oldV,git('src/landmarks/venues/venue-room.js'));
 }
 const q={type:'infill',surveyedBay:true,theme:{category:'grocery'},themeId:15};
 for(const id of [15,18,35])assert(genericGroceryDisplay({...q,themeId:id},'grocery'));
 for(const id of [16,17,19,20,25,undefined])assert(!genericGroceryDisplay({...q,themeId:id},'grocery'));
 for(const [bay,kind]of [[null,'grocery'],[q,'market'],[q,'flowers'],[{...q,type:'mall'},'grocery'],[{...q,surveyedBay:false},'grocery'],[{...q,surveyedBay:1},'grocery'],[{...q,district:'virtual'},'grocery'],[{...q,surveyedTheme:0},'grocery'],[{...q,publicRoom:'virtual'},'grocery'],[{...q,theme:{category:'books'}},'grocery']])assert(!genericGroceryDisplay(bay,kind));
});
const oldEmitter=new Function('entryLayout','packages',oldS.slice(oldS.indexOf('export function entryFixtures(')).replace('export function','function')+'return entryFixtures;')(entryLayout,['#b16f51','#aab291','#d8c099','#6e8b97','#ede6d2']);
const fixture=(fn,q)=>{const out=[];fn(q,(...a)=>out.push(['box',...a]),(...a)=>out.push(['cylinder',...a]),(...a)=>out.push(['sphere',...a]));return out;};
test('all original storefront categories, no display and 2/3/4 slots emit exactly the old ordered F64 arguments',()=>{
 for(const theme of SHOP_THEMES)for(const seed of [0,1,2,4294967295])for(const portalWidth of [.70,1.27,1.70,3.55]){
  const q={theme,seed,portalWidth,doorWidth:1.20,base:0,height:3.04,floor:.17};
  assert.deepEqual(fixture(entryFixtures,q),fixture(oldEmitter,q));
 }
});
const bounds=(o,i)=>{const m=new T.Matrix4();o.getMatrixAt(i,m);const b=new T.Box3(),p=o.geometry.attributes.position;for(let k=0;k<p.count;k++)b.expandByPoint(new T.Vector3().fromBufferAttribute(p,k).applyMatrix4(m));return b;};
test('stock spheres retained on original lower rows, 108 packages reuse 324 original boxes with real micro-embedded joins',()=>{
 const m={unit:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial()},steel=new T.MeshStandardMaterial(),root=new T.Group(),oldRoot=new T.Group(),k=landmarkKit(T,m,root,()=>0),old=landmarkKit(T,m,oldRoot,()=>0);
 const w=4*.51,n=Math.floor(w/.21),spacing=(w-.19)/n,p=[],boardIndices=[],spheres=[],stock=['#a5604d','#71988b','#d6b37c','#62748b','#ad8e73','#c7bf9d'];let board=0,oldIndex=0;
 for(const side of [-1,1])for(const zz of [-.47,.16,.66]){
  const x=side*4*.64,z=5.7*zz;
  for(let row=0;row<3;row++){
   const h=.32+row*.44; k.finishBox(steel,x,h,z,w,.074,.80,'#aeb8b6');
   for(let j=0;j<n;j++,oldIndex++){
    const u=x+(j+.5-n/2)*spacing,tone=stock[(j+row*3+4)%6];
    old.ball(u,h+.16,z+.08,.20,.21,.21,tone);
    if(row===0){k.ball(u,h+.16,z+.08,.20,.21,.21,tone);spheres.push(oldIndex);}
    else{p.push([u,h,z+.08,spacing*.82,.105+(j%3)*.052,tone]);boardIndices.push([board,oldIndex]);}
   }
   board++;
  }
 }
 groceryDisplayProfile(k,p,'#e6bd47');k.finish();old.finish();
 const boxes=root.children.find(o=>o.material===m.shape&&o.geometry===m.unit),ball=root.children.find(o=>o.material===m.shape&&o.geometry===m.ball),boards=root.children.find(o=>o.material===steel),base=oldRoot.children[0];
 assert.equal(root.children.length,3);assert.equal(boxes.count,324);assert.equal(ball.count,54);assert.equal(boards.count,18);assert.equal(base.count,162);
 assert.equal(boxes.geometry,m.unit);assert.equal(ball.geometry,m.ball);assert(boxes.castShadow&&boxes.receiveShadow&&ball.castShadow&&ball.receiveShadow&&!boards.castShadow&&boards.receiveShadow);
 assert.equal(m.unit.index.count,36);assert.equal(m.ball.index.count,300);
 assert.equal(boxes.count*12+(ball.count-base.count)*100,-6912);
 assert.equal(boxes.instanceMatrix.array.byteLength+boxes.instanceColor.array.byteLength+(ball.count-base.count)*76,16416);
 const row=(o,i)=>[...o.instanceMatrix.array.subarray(i*16,i*16+16),...o.instanceColor.array.subarray(i*3,i*3+3)];
 for(let j=0;j<54;j++)assert.deepEqual(row(ball,j),row(base,spheres[j]));
 let prior=null;let priorBoard=-1;
 for(let j=0;j<108;j++){
  const [bidx,idx]=boardIndices[j],br=bounds(boards,bidx),sphere=bounds(base,idx);
  const a=bounds(boxes,j*3),b=bounds(boxes,j*3+1),c=bounds(boxes,j*3+2),u=a.clone().union(b).union(c);
  assert(br.max.y-u.min.y>.00009&&br.max.y-u.min.y<.00011&&u.min.y-br.min.y>.0738);
  assert(u.min.x>br.min.x&&u.max.x<br.max.x&&u.min.z>br.min.z&&u.max.z<br.max.z);
  assert(u.min.x>sphere.min.x&&u.max.x<sphere.max.x&&u.min.z>sphere.min.z&&u.max.z<sphere.max.z&&u.max.y<sphere.max.y);
  assert(b.min.x>a.min.x&&b.max.x<a.max.x&&b.min.y>a.min.y&&b.max.y<a.max.y&&b.min.z<a.max.z&&b.max.z>a.max.z);
  assert(c.min.x>b.min.x&&c.max.x<b.max.x&&c.min.y>b.min.y&&c.max.y<b.max.y&&c.min.z<b.max.z&&c.max.z>b.max.z);
  if(priorBoard===bidx)assert(u.min.x-prior.max.x>.0369);
  if(bidx%3===1)assert(bounds(boards,bidx+1).min.y-u.max.y>.1570);
  prior=u;priorBoard=bidx;
 }
 for(const o of [...root.children,...oldRoot.children])o.dispose();m.unit.dispose();m.ball.dispose();m.shape.dispose();steel.dispose();
});
