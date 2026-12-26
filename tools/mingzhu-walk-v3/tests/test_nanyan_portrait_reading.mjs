// Real local reading-room, actual Three and native Canvas; this is not a DOM,
// browser, WebGL, physical-phone or point-to-point game integration test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {basename,relative} from 'node:path';
const C=createRequire(import.meta.url)('@napi-rs/canvas');
assert(C.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','QA Reading CJK'));
assert(C.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','QA Reading CJK Bold'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const hashJSON=x=>sha(JSON.stringify(x));
const traces=new WeakMap(),pending=[];
let coarse=true,queries=0;
globalThis.matchMedia=q=>{
  assert.equal(q,'(pointer: coarse)');queries++;
  return {get matches(){return coarse;}};
};
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  const c=C.createCanvas(1,1),ctx=c.getContext('2d'),rows=[];
  traces.set(c,rows);
  const fill=ctx.fillText.bind(ctx),rect=ctx.fillRect.bind(ctx);
  ctx.fillRect=(...a)=>{
    if(c.width===512&&c.height===352&&a[0]===0&&a[1]===0&&a[2]===512&&a[3]===352)rows.length=0;
    return rect(...a);
  };
  ctx.fillText=(text,x,y,maxWidth)=>{
    if(c.width!==512||c.height!==352)return fill(text,x,y,maxWidth);
    const font=ctx.font,size=font.match(/([0-9.]+)px/)?.[1];
    assert(size,'real source font');
    // Explicit installed Noto in this Native diagnostic only. Real browser
    // font metrics and original normal screenshots are a separate gate.
    ctx.font=size+'px "'+(font.includes('bold')?'QA Reading CJK Bold':'QA Reading CJK')+'"';
    try{
      const m=ctx.measureText(text);
      rows.push({text,x,y,maxWidth,font,width:m.width,ascent:m.actualBoundingBoxAscent,descent:m.actualBoundingBoxDescent});
      return fill(text,x,y,maxWidth);
    }finally{ctx.font=font;}
  };
  return c;
}};
globalThis.Path2D=C.Path2D;
const assets=new URL('../src/assets/',import.meta.url);
globalThis.Image=class extends C.Image{
  set src(value){super.src=readFileSync(new URL(basename(new URL(String(value)).pathname),assets));}
  decode(){const p=super.decode();pending.push(p);return p;}
};
let random=Number(process.env.MZ_READING_SEED??41226)>>>0,rng=0;
Math.random=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;rng++;return random/4294967296;};
const T=await import('../../../static/vendor/three/0.185.1/three.module.min.js');
const parent=process.env.MZ_READING_PARENT;
async function source(path){
  const url=new URL('../src/'+path,import.meta.url);
  if(!parent)return import(url);
  const cwd=fileURLToPath(new URL('..',import.meta.url));
  const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd,encoding:'utf8'}).trim();
  const text=execFileSync('git',['show',parent+':'+relative(root,fileURLToPath(url))],{cwd,encoding:'utf8'});
  return import('data:text/javascript;base64,'+Buffer.from(text.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href))).toString('base64'));
}
const {readingRoom}=await source('landmarks/venues/reading-room.js');
const {indoorView}=await source('ui/camera-modes.js');
const {streetMaterials}=await import('../src/world/community-street.js');
const {contactTexture}=await import('../src/environment/atmosphere.js');
const {createCharacterFactory}=await import('../src/characters/characters.js');
const factory=createCharacterFactory(T),materials=streetMaterials(T,contactTexture(T));await factory.ready;
const expected=[
 {title:'湖边的故事',category:'I · 文学馆',rows:[['清晨的湖','畔，跑步','的人从柳','树下经','过。'],['坐一会','儿，听风','把水面吹','出细纹。']]},
 {title:'南艳湖观鸟手记',category:'Q · 自然角',rows:[['黄昏时，','白鹭沿浅','滩寻找小','鱼。'],['隔一段距','离看鸟，','留出它们','停歇的空','间。']]},
 {title:'一片叶子的旅行',category:'绘本 · 亲子阅读',rows:[['一片小叶','落到水','上，沿着','风慢慢','漂。'],['它越过岸','边的芦','苇，等下','一阵风','来。']]}
];
const target='visit-nanyanLibrary',aspectPortrait=390/760;
const names={[target]:'悦·书房','visit-qingyuanWendiange':'文典阁','visit-campusLibrary':'翡翠湖校区图书馆'};
const out={mode:parent?'parent':'candidate',revision:T.REVISION,requestedSeed:process.env.MZ_READING_SEED??41226,cases:[]};
const typedHash=a=>a?sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null;
const textureHash=t=>{
 if(!t)return null;
 const im=t.image,ctx=im?.getContext?.('2d');
 return [t.uuid,t.source.uuid,t.colorSpace,t.wrapS,t.wrapT,t.minFilter,t.magFilter,t.anisotropy,t.flipY,im?.width,im?.height,ctx?typedHash(ctx.getImageData(0,0,im.width,im.height).data):null];
};
function sceneHash(scene,book){
 scene.updateMatrixWorld(true);
 const objects=[];
 scene.traverse(o=>{
   const g=o.geometry,m=o.material;
   objects.push([o.name,o.type,o.uuid,o.visible,o.matrixWorld.toArray(),o.castShadow,o.receiveShadow,
     g&&[g.uuid,Object.entries(g.attributes).map(([k,v])=>[k,typedHash(v.array)]),typedHash(g.index?.array)],
     m&&[m.uuid,m.type,m.color?.toArray(),m.side,m.opacity,m.transparent,m.depthWrite,m.roughness,o===book?m.map.uuid:textureHash(m.map)],
     o.count,typedHash(o.instanceMatrix?.array),typedHash(o.instanceColor?.array)]);
 });
 return {count:objects.length,hash:hashJSON(objects)};
}
async function run(key,bookIndex,mode){
 coarse=mode!=='fine';
 let aspect=mode==='landscape'?1.6:aspectPortrait,first=true,fail=false,time=0,scene,camera,observation,lookBefore;
 const notices=[],audio=[],states=[],captures=[],pages=[];
 const beforeQueries=queries;
 const room=readingRoom(T,materials,{key,name:names[key]},factory,{playGateScan(){audio.push('scan');}});
 // MatchMedia absent is covered by the original standalone shelf test. All
 // test modes here use a live coarse/fine MQL, not a fabricated room state.
 const view=indoorView(T,factory),look={pan:0,nod:0,free:false,zoom:1};
 const renderer={render(s,c){
   scene=s;camera=c;
   lookBefore={eye:c.position.toArray(),rotation:c.quaternion.toArray(),height:c.userData.eyeHeight,seated:c.userData.seated,flag:c.userData.portraitReadingEye};
   return view((S,Cam)=>{
     Cam.updateMatrixWorld(true);
     observation={position:Cam.position.toArray(),rotation:Cam.quaternion.toArray(),projection:Cam.projectionMatrix.toArray(),first,flag:Cam.userData.portraitReadingEye};
     if(fail)throw Error('controlled renderer throw');
   },s,c,{time,seated:c.userData.seated,height:c.userData.eyeHeight,stadium:false,first,look,style:0});
 }};
 const tick=(code='',dt=0)=>{
   time+=dt;
   room.frame(renderer,aspect,new Set(code?[code]:[]),dt);
   assert.deepEqual(camera.position.toArray(),lookBefore.eye,'original real eye restored');
   assert(!Object.hasOwn(camera.userData,'portraitReadingEye'),'scope flag absent after real draw');
 };
 tick();await Promise.all(pending);await Promise.resolve();
 const book=scene.getObjectByName('阅览桌 · 展开的图书'),map=book.material.map;
 assert.equal(map.image.width,512);assert.equal(map.image.height,352);
 const rgb=()=>typedHash(map.image.getContext('2d').getImageData(0,0,512,352).data);
 const initial=sceneHash(scene,book),grid=[];
 for(let z=-14;z<=14;z++)for(let x=-10;x<=10;x++)grid.push(room.clear(x,z));
 function snap(label,recordText=false){
   states.push({label,position:room.position,prompt:room.prompt,detail:room.detail,visible:book.visible,toast:notices.at(-1),audio:audio.length,
     camera:lookBefore.eye,actualCameraQuat:camera.quaternion.toArray(),scene:sceneHash(scene,book)});
   captures.push({label,view:{position:observation.position,rotation:observation.rotation,projection:observation.projection},flag:observation.flag??null,version:map.version,rgba:rgb(),seated:lookBefore.seated});
   if(recordText)pages.push({label,rows:structuredClone(traces.get(map.image)),rgba:rgb(),version:map.version});
 }
 function move(i,to){
   const from=room.position[i],dir=i===0?(to>from?'KeyD':'KeyA'):(to>from?'KeyS':'KeyW');
   for(let n=0;Math.abs(room.position[i]-to)>1e-7&&n<600;n++){
     const d=Math.abs(room.position[i]-to);tick(dir,Math.min(.045,d/3.55));
     assert(Math.abs(room.position[i]-to)<d,'actual local clear walk advanced '+key+'/'+i+'/'+to);
     assert(room.clear(room.position[0],room.position[1]));
   }
   assert(Math.abs(room.position[i]-to)<=1e-7);
 }
 const x=v=>move(0,v),z=v=>move(1,v),press=(p,t)=>{
   assert.equal(room.prompt,p);
   const n=notices.length;assert.equal(room.use((...a)=>notices.push(a)),true);
   assert.equal(notices[n]?.[0],t);
   tick();
 };
 const compact=()=>!parent&&key===target&&coarse&&aspect<1;
 const targetEye=()=>compact()?1.16:1.01;
 const eqY=y=>assert(Math.abs(observation.position[1]-y)<1e-10,'real first render eye '+JSON.stringify(observation));
 const eqVersion=(old,delta)=>assert.equal(map.version,old+delta);
 // Unchanged empty-seat first-person and real leave.
 z(1.27);x(5);press('在长桌入座',undefined);assert(!book.visible);eqY(1.01);snap('empty seat');
 press('起身',undefined);x(0);
 const sx=key===target?(bookIndex===2?6.3:-5.40):key==='visit-campusLibrary'?-7.2:-6.8;
 const sz=[-1.60,-5.70,-9.94][bookIndex];
 z(sz);x(sx);
 const title=key===target?expected[bookIndex].title:key==='visit-campusLibrary'?'看懂一座桥':'江淮书院小记';
 press('取阅《'+title+'》','取阅《'+title+'》');snap('holding');x(0);z(1.27);x(5);
 let v=map.version;press('在长桌入座',title);assert(book.visible);eqVersion(v,1);eqY(targetEye());snap('page1',true);
 const page1=rgb(),version1=map.version;
 tick();room.orbit(-50,0);tick();room.orbit(100,0);tick();room.orbit(-50,0);tick();
 assert.equal(rgb(),page1);eqVersion(version1,0);eqY(targetEye());snap('page1 stable pan');
 // First/third switch uses the original camera mode, including body resources.
 first=false;tick();snap('third view');first=true;tick();eqY(targetEye());snap('return first');
 // Scoped property restoration even if original real indoorView/render throws.
 camera.userData.portraitReadingEye='sentinel';fail=true;
 try{time+=.01;assert.throws(()=>room.frame(renderer,aspect,new Set(),.01),/controlled renderer throw/);}
 finally{fail=false;}
 assert.equal(camera.userData.portraitReadingEye,'sentinel');
 assert.deepEqual(camera.position.toArray(),lookBefore.eye);
 delete camera.userData.portraitReadingEye;tick();
 // A portrait/landscape change while on the *same real page* paints once only.
 const priorAspect=aspect,priorMode=compact();v=map.version;aspect=priorAspect<1?1.6:aspectPortrait;tick();
 eqVersion(v,Number(priorMode!==compact()));eqY(targetEye());snap('aspect switched',true);
 const switchedMode=compact();v=map.version;tick();eqVersion(v,0);aspect=priorAspect;tick();eqVersion(v,Number(switchedMode!==compact()));
 eqY(targetEye());assert.equal(rgb(),page1);snap('aspect restored');
 v=map.version;press('翻到下一页',title);eqVersion(v,1);assert.notEqual(rgb(),page1);eqY(targetEye());snap('page2',true);
 const page2=rgb();v=map.version;press('起身',undefined);eqVersion(v,0);assert(!book.visible);assert.equal(rgb(),page2);
 snap('stood holding');
 // Real original game return interaction, no direct write of book/seat state.
 x(0);z(8.93);x(-6.28);press('归还图书','已还书');assert.equal(audio.length,1);snap('returned');
 // Deliberately check original exit result without claiming integration qbt.
 x(0);z(room.exits.exit.z);assert.equal(room.prompt,'出门');assert.equal(room.use(()=>assert.fail('exit notice')),false);
 const actualQueries=queries-beforeQueries;assert.equal(actualQueries,!parent&&key===target?1:0);
 const checkPage=(p,i)=>{
   const rows=p.rows,body=rows.filter(r=>r.x===294),titles=rows.filter(r=>r.x===26&&r.font.includes('bold')),cats=rows.filter(r=>r.x===26&&!r.font.includes('bold'));
   const isBig=!parent&&key===target&&mode==='portrait';
   if(isBig){
     assert.deepEqual(body.map(r=>r.text),expected[bookIndex].rows[i]);
     assert(body.length<=5&&body.every(r=>Array.from(r.text).length<=4&&!/^[，。]/.test(r.text)&&!/^\p{P}+$/u.test(r.text)&&r.font.includes('48px')&&r.width<=196&&r.y-r.ascent>=6&&r.y+r.descent<=342));
     assert.equal(titles.map(r=>r.text).join(''),expected[bookIndex].title);
     assert.equal(cats.map(r=>r.text).join(''),expected[bookIndex].category);
     assert(titles.every(r=>r.font.includes('46px')&&r.width<=198)&&cats.every(r=>r.font.includes('36px')&&r.width<=192));
     assert(rows.some(r=>r.text===String(i+1)&&r.x===454&&r.y===331&&r.font.includes('26px')));
   }else{
     assert(body.every(r=>r.font.includes('19px')));
     assert(titles.every(r=>r.font.includes('25px'))&&cats.every(r=>r.font.includes('20px')));
   }
 };
 checkPage(pages.find(p=>p.label==='page1'),0);checkPage(pages.find(p=>p.label==='page2'),1);
 const dispose=[];for(const o of [book.material,map])o.addEventListener('dispose',()=>dispose.push(o.uuid));
 room.dispose();assert.equal(scene.children.length,0);assert.equal(dispose.length,2);
 return {key,bookIndex,mode,initial,grid:hashJSON(grid),states,captures,pages,notices,audio,dispose,actualQueries};
}
for(const row of [[target,0,'portrait'],[target,1,'portrait'],[target,2,'portrait'],[target,0,'fine'],[target,0,'landscape'],
 ['visit-qingyuanWendiange',0,'portrait'],['visit-campusLibrary',0,'portrait']])out.cases.push(await run(...row));
out.rng=rng;out.next=Math.random();
console.log(JSON.stringify(out));
