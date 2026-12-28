import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, resolve, posix} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import vm from 'node:vm';

// Test-only adapter for the actual r187 bundle, never the product entry.
// An unfamiliar bundle, namespace, import or global is a HOLD, not fallback.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const knownErrors = new Set(['Error','AssertionError','SyntaxError','ReferenceError','RangeError','TypeError','EvalError','URIError','AggregateError']);
const phaseNames = new Set(['inputs','zip','dependencies','engine','bindings','link','negative','browser-import','browser-assets','browser-first','browser-stable','browser-dispose']);
class GateError extends Error {
  constructor(code,role='engine',line=null,count=null){
    super(code);this.code=code;this.role=role;this.line=line;this.count=count;
  }
}
const check=(value,code,role='engine',line=null,count=null)=>{
  if(!value)throw new GateError(code,role,line,count);
};
const ownFile=fileURLToPath(import.meta.url);
const roles=new Set(['engine','actor','namespace','package','module','dependencies','fixture','renderer','qa']);
function diagnostic(phase,error){
  const gated=error instanceof GateError,role=gated&&roles.has(error.role)?error.role:'qa';
  // No raw exception text, stack, URLs, file names or fixture data.
  const own=String(error?.stack||'').split('\n').find(s=>s.includes(ownFile+':'));
  const line=own?.match(/:(\d+):\d+\)?$/)?.[1];
  return {status:'HOLD',phase:phaseNames.has(phase)?phase:'inputs',errorClass:knownErrors.has(error?.name)?error.name:'Error',
    code:gated?error.code:'unexpected-exception',role,qaLine:line?Number(line):null,
    sourceLine:gated&&Number.isSafeInteger(error.line)?error.line:null,count:gated?error.count:null};
}
const exe=(command,args,maxBuffer=32*1024*1024)=>
  execFileSync(command,args,{encoding:null,maxBuffer,stdio:['ignore','pipe','pipe']});

function deps(toolRoot){
  // Explicit existing QA root for current validation only; no auto lookup.
  const req=createRequire(toolRoot?resolve(toolRoot,'package.json'):import.meta.url);
  function checkedPackage(name,version){
    let d=dirname(req.resolve(name));
    for(let depth=0;depth<8;depth++,d=dirname(d)){
      try{
        const meta=JSON.parse(readFileSync(resolve(d,'package.json'),'utf8'));
        if(meta.name===name){
          check(meta.version===version,'wrong-parser-version','dependencies');return req(name);
        }
      }catch(e){if(e instanceof GateError)throw e;}
    }
    throw new GateError('missing-package-metadata','dependencies');
  }
  const acorn=checkedPackage('acorn','8.15.0'),scope=checkedPackage('eslint-scope','8.4.0');
  checkedPackage('esrecurse','4.3.0');checkedPackage('estraverse','5.3.0');
  return {acorn,scope};
}

const allowedMember=name=>typeof name==='string'&&/^[A-Za-z0-9_./-]+$/.test(name)&&
  !name.startsWith('/')&&!name.split('/').includes('..')&&name===posix.normalize(name);
function packageReader(zip,expected){
  check(/^[a-f0-9]{64}$/.test(expected||''),'expected-sha-required','package');
  const archive=readFileSync(zip);
  check(archive.length<=64*1024*1024&&sha(archive)===expected,'archive-mismatch','package');
  const entries=exe('unzip',['-Z1',zip]).toString('utf8').trimEnd().split('\n');
  check(entries.length<=256&&entries.every(n=>allowedMember(n)&&!n.endsWith('/'))&&
    new Set(entries).size===entries.length&&entries.includes('game.js'),'archive-member-domain','package');
  exe('unzip',['-tqq',zip]); // actual complete CRC, no worktree extraction
  const listing=new Set(entries),memo=new Map();
  function read(name){
    check(allowedMember(name)&&listing.has(name),'member-not-allowed','module');
    if(!memo.has(name))memo.set(name,exe('unzip',['-p',zip,name],64*1024*1024));
    return memo.get(name);
  }
  return {read,listing,packageBytes:archive.length,memberCount:entries.length,packageSha:expected};
}

const ENGINE_START='var e=`attached`,t=1e3,n=1001';
const ENGINE_END='},ls=new Map';
const NS_START='const __mzTHREE = {';
const NS_END='loadCitySurfaces(__mzTHREE);';
const ACTOR_START='function Vle(style,child=false,role){';
const MATRIX_OLD='_7.matrixWorld.constructor',matrixAlias='en';
const REAL_EXTERNALS=new Map([['worldFinish',{imported:'worldFinish',local:'worldFinish',source:'./scenes.js'}]]);
const BROWSER_GLOBALS=new Set(`AbortController AbortSignal Array ArrayBuffer CustomEvent DOMParser DataView Error
FinalizationRegistry Float16Array Float32Array HTMLCanvasElement HTMLImageElement HTMLVideoElement Headers ImageBitmap
ImageData Int16Array Int32Array Int8Array JSON Map Math Number Object OffscreenCanvas ProgressEvent Promise
ReadableStream RegExp Request Response Set String Symbol TextDecoder TypeError URL Uint16Array Uint32Array Uint8Array
Uint8ClampedArray VideoFrame WeakMap WeakRef WebGLRenderingContext XRWebGLBinding XRWebGLLayer
__THREE_DEVTOOLS__ console createImageBitmap document fetch isFinite isNaN navigator parseFloat parseInt self
setTimeout window`.split(/\s+/).filter(Boolean));
// __THREE_DEVTOOLS__ is the original optional browser hook, never defined here.
// This list defines a boundary, not a polyfill.

function one(text,needle,role='engine'){
  const i=text.indexOf(needle);
  check(i>=0&&text.indexOf(needle,i+needle.length)<0,'unrecognized-anchor',role);
  return i;
}
function walk(ast,visit){
  const queue=[ast];
  while(queue.length){
    const n=queue.pop();
    if(!n||typeof n!=='object'||typeof n.type!=='string')continue;
    visit(n);
    for(const [k,v] of Object.entries(n)){
      if(k==='loc'||k==='start'||k==='end')continue;
      if(Array.isArray(v))for(let i=v.length-1;i>=0;i--)queue.push(v[i]);
      else if(v&&typeof v==='object')queue.push(v);
    }
  }
}
const parse=(tools,text)=>tools.acorn.parse(text,{ecmaVersion:'latest',sourceType:'module',ranges:true,locations:true});
function freeScope(tools,text){
  const ast=parse(tools,text);
  const scopes=tools.scope.analyze(ast,{ecmaVersion:2024,sourceType:'module',impliedStrict:true,ignoreEval:false});
  const free=new Map();
  for(const ref of scopes.globalScope.through){
    const k=ref.identifier.name,prev=free.get(k)||{count:0,line:ref.identifier.loc.start.line};
    prev.count++;free.set(k,prev);
  }
  return {scopes:scopes.scopes.length,free};
}
function assertOnlyBrowser(report,role){
  const unknown=[...report.free].filter(([n])=>!BROWSER_GLOBALS.has(n));
  check(unknown.length===0,'unbound-identifiers',role,unknown[0]?.[1]?.line??null,unknown.length);
}
function manifestImport(tools,prologue,needed){
  const out=[],lines=prologue.match(/^import[^\n]*;\s*$/gm)||[];
  for(const [name,contract] of needed){
    const matches=[];
    for(const line of lines){
      for(const decl of parse(tools,line).body)if(decl.type==='ImportDeclaration'){
        for(const sp of decl.specifiers)if(sp.local.name===name){
          matches.push({source:decl.source.value,imported:sp.imported?.name,local:sp.local.name,originalSHA:sha(line)});
        }
      }
    }
    check(matches.length===1,'original-import-missing-or-ambiguous','module');
    const hit=matches[0];
    check(hit.local===contract.local&&hit.imported===contract.imported&&hit.source===contract.source,'original-import-contract-changed','module');
    out.push(hit);
  }
  return out;
}
function buildBridge(tools,raw){
  const a=one(raw,ENGINE_START),b=one(raw,ENGINE_END)+1;
  check(a<b&&b-a<1024*1024,'engine-range-invalid');
  const engine=raw.slice(a,b)+';';
  check(one(engine,'__THREE__=`187`')>=0&&one(engine,'Kie=class')>=0,'engine-revision');
  const ast=parse(tools,engine);
  let actualWorldMatrix=0,actualRendererClass=0,actualMatrixClass=0;
  walk(ast,n=>{
    if(n.type!=='VariableDeclarator')return;
    if(n.id?.name==='Kie'&&n.init?.type==='ClassExpression')actualRendererClass++;
    if(n.id?.name===matrixAlias&&n.init?.type==='ClassExpression')actualMatrixClass++;
    if(n.id?.name!=='vn'||n.init?.type!=='ClassExpression')return;
    walk(n.init,sub=>{
      const l=sub.left,r=sub.right;
      if(sub.type==='AssignmentExpression'&&l?.type==='MemberExpression'&&l.object?.type==='ThisExpression'&&
        l.property?.name==='matrixWorld'&&r?.type==='NewExpression'&&r.callee?.name===matrixAlias)actualWorldMatrix++;
    });
  });
  check(actualWorldMatrix===1&&actualRendererClass===1&&actualMatrixClass===1,'matrix-renderer-contract');
  const u=one(raw,NS_START,'namespace'),v=one(raw,NS_END,'namespace');
  check(u<v&&u>b&&v-u<3000,'namespace-range-invalid','namespace');
  const nsRaw=raw.slice(u,v);
  one(nsRaw,MATRIX_OLD,'namespace');
  const ns=nsRaw.replace(MATRIX_OLD,matrixAlias);
  const na=one(raw,ACTOR_START,'actor'),ne=raw.indexOf('\n}',na)+2;
  check(ne>na&&ne-na<1000,'actor-range-invalid','actor');
  const f=raw.slice(na,ne),fa=parse(tools,f),calls=[];
  walk(fa,n=>{if(n.type==='CallExpression'&&n.callee?.name==='createCharacterFactory')calls.push(n);});
  check(calls.length===1&&calls[0].arguments[0]?.type==='ObjectExpression','actor-namespace-contract','actor');
  const actorAst=calls[0].arguments[0],actorRaw=f.slice(actorAst.start,actorAst.end);
  const preliminary=engine+'\n'+ns+'\nconst ActorT='+actorRaw+';\nexport {__mzTHREE as T,ActorT,Kie as Renderer};\n';
  const first=freeScope(tools,preliminary);
  const needed=new Map([...first.free].filter(([k])=>REAL_EXTERNALS.has(k)).map(([k])=>[k,REAL_EXTERNALS.get(k)]));
  check(needed.size===REAL_EXTERNALS.size,'required-production-binding-missing','module');
  const unexplained=[...first.free].filter(([k])=>!BROWSER_GLOBALS.has(k)&&!needed.has(k));
  check(unexplained.length===0,'unbound-identifiers','engine',unexplained[0]?.[1]?.line??null,unexplained.length);
  const imports=manifestImport(tools,raw.slice(0,a),needed);
  const prefix=imports.map(x=>'import { '+x.imported+(x.imported!==x.local?' as '+x.local:'')+' } from '+JSON.stringify(x.source)+';\n').join('');
  const bridge=prefix+preliminary,final=freeScope(tools,bridge);
  assertOnlyBrowser(final,'engine');
  // Actual negative: same uncorrected production region, no synthetic global.
  let negative=false;
  try{assertOnlyBrowser(first,'engine');}catch(e){negative=e instanceof GateError&&e.code==='unbound-identifiers';}
  check(negative,'missing-import-negative-not-rejected','engine');
  return {bridge,manifest:{format:1,engine:{revision:187,start:a,end:b,bytes:Buffer.byteLength(engine),sha256:sha(engine)},
    namespace:{bytes:Buffer.byteLength(nsRaw),sha256:sha(nsRaw),matrixAlias},
    actor:{bytes:Buffer.byteLength(actorRaw),sha256:sha(actorRaw)},imports,
    bridge:{bytes:Buffer.byteLength(bridge),sha256:sha(bridge)},freeGlobals:[...final.free.keys()].sort(),
    scopes:final.scopes,missingImportNegativeRejected:true}};
}
async function linkOnly(reader,bridge){
  check(typeof vm.SourceTextModule==='function','vm-modules-flag-required','module');
  const context=vm.createContext({}),modules=new Map(),edges=new Map(),bridgeName='qa-engine-bridge.mjs';
  const memberPath=(specifier,importer)=>{
    check(typeof specifier==='string'&&specifier.startsWith('./')&&/\.(?:m?js)$/.test(specifier),'external-module-import','module');
    const dest=posix.normalize(posix.join(posix.dirname(importer),specifier));
    check(allowedMember(dest)&&dest!=='game.js'&&reader.listing.has(dest),'module-outside-package-or-game-entry','module');
    return dest;
  };
  function get(name){
    if(modules.has(name))return modules.get(name);
    const code=name===bridgeName?bridge:reader.read(name).toString('utf8');
    const mod=new vm.SourceTextModule(code,{context,identifier:name});
    modules.set(name,mod);return mod;
  }
  const main=get(bridgeName);
  await main.link((specifier,reference)=>{
    const target=memberPath(specifier,reference.identifier);
    if(!edges.has(reference.identifier))edges.set(reference.identifier,new Set());
    edges.get(reference.identifier).add(target);return get(target);
  });
  check(main.status==='linked'&&!modules.has('game.js'),'static-link-incomplete','module');
  const hashes=[...modules].map(([name])=>[name,sha(name===bridgeName?bridge:reader.read(name))]).sort((a,b)=>a[0].localeCompare(b[0]));
  const report={linked:true,evaluated:false,modules:modules.size,edges:[...edges.values()].reduce((n,m)=>n+m.size,0),
    moduleManifestSHA256:sha(JSON.stringify(hashes)),gameEntryImported:false};
  return {report, names:Object.freeze([...modules.keys()].sort())};
}
// Runner API: immutable bridge text and exact linked module allowlist. The
// returned byte reader copies bytes; no package path traversal or game entry.
// Assets and browser execution belong to a separate explicit smoke runner.
export async function prepareRoomEngine({zip,expectedSHA,toolRoot}){
  let phase='inputs';
  try{
    check(zip&&typeof zip==='string','package-required','package');
    const zipPath=resolve(zip);
    phase='dependencies';const tools=deps(toolRoot);
    phase='zip';const reader=packageReader(zipPath,expectedSHA);
    phase='engine';const gameBytes=reader.read('game.js'),gameSha256=sha(gameBytes);
    const {bridge,manifest}=buildBridge(tools,gameBytes.toString('utf8'));
    phase='link';const linked=await linkOnly(reader,bridge),allowed=new Set(linked.names);
    const readModule=name=>{
      check(allowed.has(name)&&name!=='game.js','module-not-in-linked-allowlist','module');
      return Buffer.from(name==='qa-engine-bridge.mjs'?bridge:reader.read(name));
    };
    let blockedEntry=false;
    try{readModule('game.js');}catch(e){blockedEntry=e instanceof GateError&&e.code==='module-not-in-linked-allowlist';}
    check(blockedEntry,'game-entry-negative-not-rejected','module');
    const report={status:'STATIC-GO',package:{sha256:reader.packageSha,bytes:reader.packageBytes,members:reader.memberCount,gameSha256},manifest,
      link:linked.report,entryReadNegativeRejected:true,parser:{acorn:'8.15.0',eslintScope:'8.4.0'},browserExecuted:false};
    return Object.freeze({report,bridgeSource:bridge,moduleNames:linked.names,readModule});
  }catch(error){return Object.freeze({report:diagnostic(phase,error)});}
}
export async function audit(options){
  // CLI deliberately never prints bridge source, member contents or paths.
  return (await prepareRoomEngine(options)).report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const opts=Object.fromEntries(process.argv.slice(2).map(x=>{const at=x.indexOf('=');return at<0?[x,true]:[x.slice(0,at),x.slice(at+1)];}));
  const result=await audit({zip:opts['--zip'],expectedSHA:opts['--sha256'],toolRoot:opts['--existing-tool-root']});
  console.log(JSON.stringify(result));
  if(result.status!=='STATIC-GO')process.exitCode=1;
}
