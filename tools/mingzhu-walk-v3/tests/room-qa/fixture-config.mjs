import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const sha=b=>createHash('sha256').update(b).digest('hex');
function deepFreeze(x){if(x&&typeof x==='object'){for(const v of Object.values(x))deepFreeze(v);Object.freeze(x);}return x;}
export const APPROVED_FIXTURE=deepFreeze({
  "taskId": "anonymous-soup-original-A",
  "clientModule": "soup-original-A-client.mjs",
  "clientRelative": "fixtures/soup-original-A-client.mjs",
  "clientSHA256": "b974c5bcfdf96a15ca21a543e26c2bb01dc31d84e91656b63807ae9eaf409884",
  "clientExport": "runSoupOriginalA",
  "packageSHA256": "13563121e6c72128aa4f479d8bb9a179a5f4bb49908a3f05366a3686a12de8f7",
  "viewport": {
    "width": 1040,
    "height": 720
  },
  "contexts": 1,
  "timeoutMs": 120000,
  "pngDecoder": {"name":"Pillow","version":"13.0.0"},
  "assets": [
    {
      "member": "assets/city-surface-atlas.webp",
      "bytes": 18904,
      "sha256": "568796243fc78b702ef803b03a82309c3250a0ba61bbfce5e84d1aad74c89e50",
      "mime": "image/webp"
    },
    {
      "member": "assets/city-props.bin",
      "bytes": 267591,
      "sha256": "9e4f298e4a1eb407c1793d17dd5c74504ea4caf6ed581fedd505f95f57750e2b",
      "mime": "application/octet-stream"
    },
    {
      "member": "assets/character-cloth.webp",
      "bytes": 1064,
      "sha256": "1af380d2a85f8df237747949c7d56b8236e550f36d956f4e7f0eb3c224b06ab2",
      "mime": "image/webp"
    },
    {
      "member": "assets/character-distance.webp",
      "bytes": 184020,
      "sha256": "b3103057e8a21fa337d390424aa3e0ed50e8f38099463b88a05e1fd8dd0e13f6",
      "mime": "image/webp"
    },
    {
      "member": "assets/floor_tiles_02.webp",
      "bytes": 20844,
      "sha256": "d0feecfda2821566c9ec9f621997299bc6de3fae9c5753a7c46dab5da49bfba7",
      "mime": "image/webp"
    },
    {
      "member": "assets/floor_tiles_06.webp",
      "bytes": 25544,
      "sha256": "b51210050fead98ec1f4c7a20f2c3420eec63fb109b09ad0a1699ada309da995",
      "mime": "image/webp"
    },
    {
      "member": "style.css",
      "bytes": 89408,
      "sha256": "5078862745284ae7b2d26440c1a2f1588e14e64fe36e15c490ebe3167bbf9059",
      "mime": "text/css; charset=utf-8"
    }
  ],
  "directImports": [
    "qa-engine-bridge.mjs",
    "city-rooms.js",
    "community-street.js",
    "atmosphere.js",
    "characters.js",
    "city-props.js",
    "tenants.js",
    "building-plan.js",
    "city-simulation.js",
    "city-surfaces.js",
    "room-furniture.js",
    "road-clearance.js"
  ],
  "expectedLink": {
    "modules": 199,
    "edges": 719
  },
  "expectedBridgeSHA": "cb6058ced3bdf4948dcbe1c2a04a5043866b9b4e8013cc22bafb1a3ac73e3bb4",
  "expectedSharedModuleManifestSHA": "7e7975da1bfd10f497c65fa8975e1d06170232482ec6cb2ba68c3502f3e7d989",
  "phaseOrder": [
    "P0_entry",
    "P0_left",
    "P0_left_hidden",
    "P0_right",
    "P0_right_hidden",
    "P1_entry",
    "P1_left",
    "P1_left_hidden",
    "P1_right",
    "P1_right_hidden",
    "P2_entry",
    "P2_left",
    "P2_left_hidden",
    "P2_right",
    "P2_right_hidden",
    "N0_entry",
    "N1_entry"
  ],
  "perImageBytes": 2000000,
  "totalImageBytes": 16777216,
  "expectedCounts": {
    "normal": 11,
    "hidden": 6,
    "restore": 6,
    "inventory": 6,
    "moveFrames": 255
  },
  "routes": [
    {"label":"P0","mirror":-1,"blocks":10,"spots":9,"visited":2398,"leftLegs":4,"rightLegs":1,"leftPlannedSteps":64,"rightPlannedSteps":25,"minimumClearanceMicrometres":70000,"originalF2of2":true},
    {"label":"P1","mirror":-1,"blocks":10,"spots":9,"visited":1401,"leftLegs":4,"rightLegs":1,"leftPlannedSteps":45,"rightPlannedSteps":25,"minimumClearanceMicrometres":70000,"originalF2of2":true},
    {"label":"P2","mirror":1,"blocks":10,"spots":9,"visited":2632,"leftLegs":8,"rightLegs":1,"leftPlannedSteps":71,"rightPlannedSteps":25,"minimumClearanceMicrometres":4138,"originalF2of2":true}
  ],
  "fixtures": [
    {
      "label": "P0",
      "recipe": 81,
      "front": 5,
      "index": 0,
      "marker": true
    },
    {
      "label": "P1",
      "recipe": 82,
      "front": 4,
      "index": 2,
      "marker": true
    },
    {
      "label": "P2",
      "recipe": 85,
      "front": 1,
      "index": 1,
      "marker": true
    },
    {
      "label": "N0",
      "recipe": 89,
      "front": 1,
      "index": -1,
      "marker": false
    },
    {
      "label": "N1",
      "recipe": 81,
      "front": 5,
      "index": 0,
      "marker": false
    }
  ]
});
export function approvedFixture(id){
  if(id!==APPROVED_FIXTURE.taskId)throw new FixtureGate('unknown-approved-fixture');
  return APPROVED_FIXTURE;
}
export class FixtureGate extends Error{constructor(code){super(code);this.qaCode=code;}}
const gate=(condition,code)=>{if(!condition)throw new FixtureGate(code);};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const num=(n,max=10000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const keys=(o,list)=>o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===list.length&&list.every(k=>Object.hasOwn(o,k));
const PNG=Buffer.from([137,80,78,71,13,10,26,10]);

// Explicit immutable assets from the same already hash-verified in-memory ZIP.
// No caller paths, glob, unapproved members, map or real-world external reads.
export function checkFixtureDecoder(spec){
  gate(spec===APPROVED_FIXTURE,'unknown-approved-fixture');
  const version=execFileSync('python3',['-c','import PIL; print(PIL.__version__)'],{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','pipe']}).trim();
  gate(version===spec.pngDecoder.version,'fixture-decoder-version');
  return {name:'Pillow',version};
}
export function readApprovedAssets(packet,spec){
  gate(spec===APPROVED_FIXTURE&&sha(packet)===spec.packageSHA256,'unknown-approved-fixture');
  const script=`import io,sys,zipfile,json,base64,hashlib
wanted=json.loads(sys.argv[1]); b=sys.stdin.buffer.read()
with zipfile.ZipFile(io.BytesIO(b)) as z:
 out={}
 for x in wanted:
  a=z.read(x['member'])
  assert len(a)==x['bytes'] and hashlib.sha256(a).hexdigest()==x['sha256']
  if x['member']=='style.css':
   text=a.decode('utf8').lower()
   assert 'url(' not in text and '@import' not in text
  out[x['member']]=base64.b64encode(a).decode('ascii')
 print(json.dumps(out))`;
  const raw=JSON.parse(execFileSync('python3',['-c',script,JSON.stringify(spec.assets)],{input:packet,maxBuffer:2*1024*1024,stdio:['pipe','pipe','pipe']}));
  return new Map(spec.assets.map(a=>{
    const b=Buffer.from(raw[a.member],'base64');gate(b.length===a.bytes&&sha(b)===a.sha256,'approved-asset-byte-mismatch');
    return [a.member,b];
  }));
}
const phases=new Set(['route-preflight','browser-init','browser-assets','anonymous-entry','actual-building-room','first-original-frame','stable-original-assets','normal-entry','left-original-walk','left-original-view','left-visible-diagnostic','original-checkout','right-original-walk','right-original-view','right-visible-diagnostic','original-room-dispose','browser-dispose','browser-import']);
const classes=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','DOMException','SecurityError','AbortError']);
function errorSummary(e){
  if(!e)return null;
  return {phase:phases.has(e.phase)?e.phase:'browser-import',errorClass:classes.has(e.errorClass)?e.errorClass:'Error',
    code:typeof e.code==='string'&&/^[a-z0-9-]{1,75}$/.test(e.code)?e.code:'unexpected-exception',
    role:e.role==='module'?'module':'fixture',qaLine:num(e.qaLine,10000)?e.qaLine:null};
}
const resourceNames=['lights','casters','actors','propKinds','meshes','instances','triangles','geometries','materials'];
const countNames=['normal','hidden','restore','inventory','moveFrames','toast'];
function cleanMeta(rows,spec){
  gate(Array.isArray(rows)&&rows.length===spec.fixtures.length,'fixture-meta-count');
  return rows.map((r,i)=>{
    const d=spec.fixtures[i];
    gate(keys(r,['label','recipe','front','index','marker','stockRows','oldTargetRows','resources','initialRngCalls','visible','finalRngCalls','release']),
      'fixture-meta-keys');
    for(const k of ['label','recipe','front','index','marker'])gate(r[k]===d[k],'fixture-meta-identity');
    gate(r.stockRows===120&&num(r.oldTargetRows,120)&&num(r.initialRngCalls)&&num(r.finalRngCalls),'fixture-meta-count');
    gate(r.oldTargetRows===(d.index>=0?2:0),'fixture-meta-target-count');
    gate(keys(r.resources,resourceNames)&&resourceNames.every(k=>num(r.resources[k]))&&
      r.resources.actors>0&&r.resources.propKinds===2&&r.resources.casters===0,'fixture-resources');
    gate(keys(r.release,['instancedOwners','released'])&&num(r.release.instancedOwners)&&r.release.instancedOwners===r.release.released,'fixture-resource-release');
    gate(Array.isArray(r.visible)&&r.visible.length===(i<3?2:0),'fixture-visible-count');
    const visible=r.visible.map((v,j)=>{
      gate(keys(v,['side','actualChangedPixels','alphaDifferences','restoredRGBAExact'])&&v.side===['left','right'][j]&&
        num(v.actualChangedPixels,1040*720)&&v.actualChangedPixels>=36&&v.alphaDifferences===0&&v.restoredRGBAExact===true,'fixture-visible-meta');
      return {side:v.side,actualChangedPixels:v.actualChangedPixels,alphaDifferences:0,restoredRGBAExact:true};
    });
    return {...d,stockRows:r.stockRows,oldTargetRows:r.oldTargetRows,resources:Object.fromEntries(resourceNames.map(k=>[k,r.resources[k]])),
      initialRngCalls:r.initialRngCalls,finalRngCalls:r.finalRngCalls,visible,release:{instancedOwners:r.release.instancedOwners,released:r.release.released}};
  });
}
// Decode actual browser PNGs independently in one bounded local pass.
// The page only supplies its synchronous raw readPixels SHA, not raw arrays.
function decodeFrames(images){
  const script=`import sys,io,json,base64,hashlib
from PIL import Image
items=json.load(sys.stdin); out={}; pixels={}
for x in items:
 a=base64.b64decode(x['png'],validate=True)
 with Image.open(io.BytesIO(a)) as im:
  assert im.format=='PNG' and im.size==(1040,720) and im.mode in ('RGBA','RGB')
  im.verify()
 with Image.open(io.BytesIO(a)) as im:
  b=im.convert('RGBA').tobytes()
  assert len(b)==1040*720*4 and all(v==255 for v in b[3::4])
  stride=1040*4
  bottom=b''.join(b[i:i+stride] for i in range(len(b)-stride,-1,-stride))
  out[x['phase']]=hashlib.sha256(bottom).hexdigest()
  pixels[x['phase']]=b
pairs={}
for k,b in pixels.items():
 if k.endswith('_hidden'):
  a=pixels[k[:-7]]; rgb=alpha=0
  for i in range(0,len(a),4):
   rgb+=a[i:i+3]!=b[i:i+3]; alpha+=a[i+3]!=b[i+3]
  pairs[k]={'rgb':rgb,'alpha':alpha}
print(json.dumps({'hashes':out,'pairs':pairs}))`;
  const input=JSON.stringify(images.map(x=>({phase:x.phase,png:x.png})));
  return JSON.parse(execFileSync('python3',['-c',script],{input,maxBuffer:256*1024,timeout:30000,stdio:['pipe','pipe','pipe']}));
}
// Fixed aggregate route evidence only. No route points, coordinates, camera
// arrays, raw collision geometry or other browser data cross this boundary.
function cleanRoutes(raw,spec,complete){
  const planned=raw.routePreflight??[],actual=raw.routeActual??[];
  gate(Array.isArray(planned)&&Array.isArray(actual)&&planned.length<=spec.routes.length&&actual.length<=planned.length&&
    (!complete||planned.length===3&&actual.length===3),'fixture-route-count');
  const routePreflight=planned.map((r,i)=>{
    const d=spec.routes[i],names=Object.keys(d);
    gate(keys(r,names)&&names.every(k=>r[k]===d[k]),'fixture-route-preflight-contract');
    return {...d};
  });
  const routeActual=actual.map((r,i)=>{
    const d=spec.routes[i];
    gate(keys(r,['label','leftLegs','rightLegs','leftSteps','rightSteps','minimumClearanceMicrometres','originalF2of2'])&&
      r.label===d.label&&r.leftLegs===d.leftLegs&&r.rightLegs===d.rightLegs&&
      r.leftSteps===d.leftPlannedSteps&&r.rightSteps===d.rightPlannedSteps&&
      num(r.minimumClearanceMicrometres,10000000)&&r.minimumClearanceMicrometres>=d.minimumClearanceMicrometres&&
      r.originalF2of2===true,'fixture-actual-route-contract');
    return {label:r.label,leftLegs:r.leftLegs,rightLegs:r.rightLegs,leftSteps:r.leftSteps,rightSteps:r.rightSteps,
      minimumClearanceMicrometres:r.minimumClearanceMicrometres,originalF2of2:true};
  });
  return {routePreflight,routeActual};
}
// A fixed task-specific schema, not a generic spread of browser result data.
export function acceptFixtureOutput(raw,spec,out,label){
  gate(spec===APPROVED_FIXTURE&&label==='A1'&&raw&&typeof raw==='object','fixture-output-type');
  const complete=raw.status==='GO';gate(complete||raw.status==='HOLD','fixture-output-status');
  const routes=cleanRoutes(raw,spec,complete);
  const fr=raw.frames;
  gate(Array.isArray(fr)&&fr.length<=spec.phaseOrder.length&&(!complete||fr.length===spec.phaseOrder.length),'fixture-frame-count');
  let total=0;const images=fr.map((f,i)=>{
    const name=spec.phaseOrder[i];
    gate(keys(f,['phase','kind','width','height','png','rgbaSHA','cameraSHA','draws','triangles'])&&f.phase===name&&
      f.kind===(name.endsWith('_hidden')?'hidden':'normal')&&f.width===1040&&f.height===720&&
      typeof f.png==='string'&&f.png.length<=Math.ceil(spec.perImageBytes/3)*4&&/^[A-Za-z0-9+/]*={0,2}$/.test(f.png)&&
      hex(f.rgbaSHA)&&hex(f.cameraSHA)&&num(f.draws)&&f.draws>0&&num(f.triangles)&&f.triangles>0,'fixture-frame-contract');
    const png=Buffer.from(f.png,'base64');total+=png.length;
    gate(png.length<=spec.perImageBytes&&total<=spec.totalImageBytes&&png.length>=33&&png.subarray(0,8).equals(PNG)&&
      png.readUInt32BE(8)===13&&png.toString('ascii',12,16)==='IHDR'&&png.readUInt32BE(16)===1040&&png.readUInt32BE(20)===720,'fixture-png-boundary');
    return {phase:name,kind:f.kind,png:f.png,bytes:png,record:{phase:name,kind:f.kind,width:1040,height:720,
      pngBytes:png.length,pngSHA:sha(png),rgbaSHA:f.rgbaSHA,cameraSHA:f.cameraSHA,draws:f.draws,triangles:f.triangles}};
  });
  const decoded=decodeFrames(images);
  for(const f of images)gate(decoded.hashes[f.phase]===f.record.rgbaSHA,'actual-raw-png-sha-mismatch');
  for(const f of images.filter(x=>x.kind==='hidden')){
    const key=f.phase,normal=images.find(x=>x.phase===key.slice(0,-7)),p=decoded.pairs[key];
    gate(normal&&p?.rgb>=36&&p.alpha===0&&normal.record.cameraSHA===f.record.cameraSHA,'actual-hidden-visible-png-pair');
  }
  for(const f of images)writeFileSync(resolve(out,label+'-'+f.phase+'.png'),f.bytes,{flag:'wx'});
  // Failed fixtures may have partial image evidence; do not spread their data.
  let meta=[],counts=null,renderer=null;
  if(raw.renderer!==undefined){
    const r=raw.renderer;
    gate(keys(r,['webgl2','samples','viewport','sameProductionNamespace','shadowEnabled','shadowAuto'])&&
      r.webgl2===true&&num(r.samples,64)&&r.samples>=4&&Array.isArray(r.viewport)&&r.viewport.length===2&&
      r.viewport[0]===spec.viewport.width&&r.viewport[1]===spec.viewport.height&&
      r.sameProductionNamespace===true&&r.shadowEnabled===true&&r.shadowAuto===false,'actual-renderer-profile');
    renderer={webgl2:true,samples:r.samples,viewport:[r.viewport[0],r.viewport[1]],sameProductionNamespace:true,shadowEnabled:true,shadowAuto:false};
  }
  if(complete){
    gate(renderer,'actual-renderer-evidence-missing');
    gate(keys(raw.counts,countNames)&&countNames.every(k=>num(raw.counts[k],720))&&
      Object.entries(spec.expectedCounts).every(([k,v])=>raw.counts[k]===v)&&
      raw.closed===true&&raw.rendererDisposed===true&&raw.contextLost===true&&!raw.error,'fixture-acceptance-counts');
    counts=Object.fromEntries(countNames.map(k=>[k,raw.counts[k]]));
    meta=cleanMeta(raw.actualFixtures,spec);
    for(const r of meta)for(const side of r.visible){
      const p=decoded.pairs[r.label+'_'+side.side+'_hidden'];gate(p.rgb===side.actualChangedPixels&&p.alpha===side.alphaDifferences,'fixture-png-meta-difference');
    }
  }
  return {status:complete?'GO':'HOLD',error:errorSummary(raw.error),frames:images.map(x=>x.record),
    counts,actualFixtures:meta,renderer,...routes,independentDecodedRGBA:true,hiddenPairs:decoded.pairs,
    closed:raw.closed===true,rendererDisposed:raw.rendererDisposed===true,contextLost:raw.contextLost===true};
}
