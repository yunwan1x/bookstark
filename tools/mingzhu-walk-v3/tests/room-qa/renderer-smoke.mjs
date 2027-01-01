import {createHash} from 'node:crypto';
import {createReadStream,readFileSync,mkdirSync,writeFileSync,readdirSync,readlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {dirname,resolve,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import http from 'node:http';
import vm from 'node:vm';
import {prepareRoomEngine} from './engine-bridge.mjs';
import {approvedFixture,readApprovedAssets,acceptFixtureOutput,checkFixtureDecoder,FixtureGate} from './fixture-config.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
const hashFile=async p=>{const h=createHash('sha256');for await(const b of createReadStream(p))h.update(b);return h.digest('hex');};
class RunnerGate extends Error{constructor(code){super(code);this.qaCode=code;}}
const expect=(x,code)=>{if(!x)throw new RunnerGate(code);};
const CLIENT='renderer-smoke-client.mjs',BRIDGE='qa-engine-bridge.mjs',ATLAS='assets/city-surface-atlas.webp';
const TYPE={'js':'text/javascript; charset=utf-8','webp':'image/webp','html':'text/html; charset=utf-8'};
const PNG=Buffer.from([137,80,78,71,13,10,26,10]);
const stages=new Set(['inputs','version','static-package','static-bridge','static-link','server','browser-launch','browser-runtime','browser-import','browser-assets','browser-init','browser-first','browser-stable','browser-reentry','browser-dispose','browser-close','comparison']);
const errorTypes=new Set(['Error','TypeError','ReferenceError','SyntaxError','RangeError','DOMException','TimeoutError','AssertionError']);
function errorRecord(phase,e,role='runner'){
  const stack=String(e?.stack||'');
  const hit=stack.match(/(?:renderer-smoke(?:-client)?\.mjs|qa-engine-bridge\.mjs):(\d+):\d+/);
  return {phase:stages.has(phase)?phase:'inputs',errorClass:errorTypes.has(e?.name)?e.name:'Error',
    code:e instanceof RunnerGate||e instanceof FixtureGate?e.qaCode:'unexpected-exception',
    role,qaLine:hit?Number(hit[1]):null};
}
function publicArgs(argv){
  const opt={};
  for(const a of argv){
    const i=a.indexOf('=');expect(i>2||a==='--browser','unknown-argument');
    const k=i<0?a:a.slice(0,i),v=i<0?true:a.slice(i+1);
    expect(['--zip','--sha256','--atlas-sha256','--existing-tool-root','--playwright-version','--playwright-tool-root','--chromium','--chromium-sha256','--chromium-version','--browser','--sole-browser-permit','--out','--task-id'].includes(k)&&!(k in opt),'unknown-argument');
    opt[k]=v;
  }
  for(const k of ['--zip','--sha256','--atlas-sha256','--chromium','--chromium-sha256','--chromium-version','--playwright-version'])expect(typeof opt[k]==='string'&&opt[k],'required-argument');
  for(const k of ['--sha256','--atlas-sha256','--chromium-sha256'])expect(/^[a-f0-9]{64}$/.test(opt[k]),'required-sha');
  expect(!opt['--browser']||typeof opt['--out']==='string','output-required');
  expect(!opt['--browser']||opt['--sole-browser-permit']==='confirmed','sole-browser-permit-required');
  const lock=JSON.parse(readFileSync(resolve(here,'package.json'),'utf8')).qaBrowser;
  expect(lock.playwright===opt['--playwright-version']&&lock.chromiumSha256===opt['--chromium-sha256']&&
    lock.chromiumVersion===opt['--chromium-version'],'browser-runtime-lock-mismatch');
  return opt;
}
function immutableZip(raw){
  // Parse the single already hashed in-memory packet independently. No
  // path-based unzip race, no data/map bytes emitted or unpacked.
  const script=`import io,sys,json,hashlib,base64,re,zipfile
b=sys.stdin.buffer.read()
with zipfile.ZipFile(io.BytesIO(b)) as z:
 rows=z.infolist()
 assert len(rows)<=256 and sum(x.file_size for x in rows)<=256*1024*1024
 assert len({x.filename for x in rows})==len(rows) and z.testzip() is None
 js={}
 for x in rows:
  n=x.filename
  assert re.fullmatch(r'[A-Za-z0-9_./-]+',n) and not n.startswith('/') and '..' not in n.split('/')
  if n.endswith(('.js','.mjs')):
   a=z.read(n);js[n]=[len(a),hashlib.sha256(a).hexdigest()]
 asset=z.read('assets/city-surface-atlas.webp')
 print(json.dumps({'js':js,'atlas':base64.b64encode(asset).decode(),'members':len(rows)}))`;
  return JSON.parse(execFileSync('python3',['-c',script],{input:raw,maxBuffer:4*1024*1024,stdio:['pipe','pipe','pipe']}));
}
async function staticClientLink(parts,fixture=null){
  expect(typeof vm.SourceTextModule==='function','vm-modules-flag-required');
  const context=vm.createContext({}),mods=new Map(),edges=new Map();
  const get=n=>{
    expect(parts.has(n)&&n!=='game.js','module-not-allowed');
    if(!mods.has(n))mods.set(n,new vm.SourceTextModule(parts.get(n).toString('utf8'),{context,identifier:n}));
    return mods.get(n);
  };
  const main=get(fixture?.clientModule??CLIENT);
  await main.link((spec,ref)=>{
    expect(typeof spec==='string'&&spec.startsWith('./')&&/\.(?:m?js)$/.test(spec),'module-not-allowed');
    const n=posix.normalize(posix.join(posix.dirname(ref.identifier),spec));
    expect(!n.startsWith('../')&&parts.has(n)&&n!=='game.js','module-not-allowed');
    if(!edges.has(ref.identifier))edges.set(ref.identifier,new Set());edges.get(ref.identifier).add(n);
    return get(n);
  });
  expect(main.status==='linked','client-link-incomplete');
  const result={linked:true,evaluated:false,modules:mods.size,edges:[...edges.values()].reduce((n,v)=>n+v.size,0)};
  if(fixture){
    const actual=edges.get(fixture.clientModule);
    expect(actual?.size===fixture.directImports.length&&fixture.directImports.every(n=>actual.has(n))&&
      result.modules===fixture.expectedLink.modules&&result.edges===fixture.expectedLink.edges,'fixture-static-closure-mismatch');
  }
  return result;
}
function getPlaywright(opt){
  const req=createRequire(opt['--playwright-tool-root']?resolve(opt['--playwright-tool-root'],'package.json'):import.meta.url);
  const meta=readFileSync(req.resolve('playwright/package.json')),core=readFileSync(req.resolve('playwright-core/package.json'));
  const a=JSON.parse(meta),b=JSON.parse(core);
  expect(a.version===opt['--playwright-version']&&b.version===a.version,'playwright-version-mismatch');
  const p=req('playwright');expect(typeof p.chromium?.launch==='function','playwright-capability');
  return {p,version:a.version,metadataSHA:sha(meta),coreMetadataSHA:sha(core)};
}
function browserProcesses(){
  const rows=new Map();let unavailable=0;
  for(const name of readdirSync('/proc')){
    if(!/^\d+$/.test(name))continue;
    try{
      const s=readFileSync('/proc/'+name+'/stat','utf8'),end=s.lastIndexOf(')'),left=s.indexOf('('),rest=s.slice(end+2).split(' ');
      const comm=s.slice(left+1,end),state=rest[0],ppid=Number(rest[1]),start=rest[19];
      let exe='';
      try{exe=readlinkSync('/proc/'+name+'/exe').replace(/ \(deleted\)$/,'').split('/').pop();}
      catch(e){if(!['ENOENT','ESRCH'].includes(e.code))unavailable++;}
      const browser=/^(?:chromium|chrome|chrome-headless-shell|chrome_crashpad_handler)(?:$|[- ])/.test(exe||comm);
      rows.set(Number(name),{id:name+':'+start,state,ppid,browser});
    }catch(e){if(!['ENOENT','ESRCH'].includes(e.code))unavailable++;}
  }
  const mine=pid=>{
    const seen=new Set();
    for(let n=pid;n&&!seen.has(n);n=rows.get(n)?.ppid){if(n===process.pid)return true;seen.add(n);}
    return false;
  };
  return {unavailable,rows,active:[...rows].filter(([,r])=>r.browser&&r.state!=='Z'),
    owned:[...rows].filter(([pid,r])=>r.browser&&mine(pid))};
}
async function makeServer(parts,fixture=null){
  const allowed=new Map([...parts].map(([n,b])=>['/'+n,b]));
  allowed.set('/',Buffer.from(fixture?
    '<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css"></head><body></body></html>':
    '<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"></head><body></body></html>'));
  let denied=0,count=0;
  const used=new Map();
  const server=http.createServer((req,res)=>{
    const url=req.url;
    if(req.method!=='GET'||!allowed.has(url)){denied++;res.writeHead(403).end();return;}
    const b=allowed.get(url),type=fixture?.assets.find(a=>'/'+a.member===url)?.mime??
      (url==='/'?TYPE.html:url.endsWith('.webp')?TYPE.webp:TYPE.js);
    const h=sha(b);used.set(url,(used.get(url)||0)+1);count++;
    res.writeHead(200,{'Content-Type':type,'Content-Length':b.byteLength,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-QA-SHA256':h});res.end(b);
  });
  await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
  const origin='http://127.0.0.1:'+server.address().port;
  return {origin,allowed,summary:()=>({responses:count,denied,distinct:used.size,
    servedManifestSHA256:sha(JSON.stringify([...used].map(([url,n])=>[url,n,sha(allowed.get(url))]).sort((a,b)=>a[0].localeCompare(b[0]))))}),close:()=>new Promise((r,j)=>server.close(e=>e?j(e):r()))};
}
function extractFrame(frame,out,label){
  expect(['first','stable','reentry'].includes(frame.phase)&&typeof frame.png==='string'&&frame.png.length<3000000&&
    typeof frame.rgba==='string'&&frame.rgba.length===819200,'frame-format');
  const png=Buffer.from(frame.png,'base64'),rgba=Buffer.from(frame.rgba,'base64');
  expect(frame.width===480&&frame.height===320&&rgba.length===480*320*4&&png.length>=33&&png.subarray(0,8).equals(PNG)&&
    png.readUInt32BE(8)===13&&png.toString('ascii',12,16)==='IHDR'&&png.readUInt32BE(16)===480&&png.readUInt32BE(20)===320,'frame-format');
  const record={...frame};delete record.png;delete record.rgba;
  const file=label+'-'+frame.phase+'.png';
  writeFileSync(resolve(out,file),png,{flag:'wx'});
  return {record:{...record,pngBytes:png.length,pngSHA:sha(png),rgbaBytes:rgba.length,rgbaSHA:sha(rgba)},rgba};
}
async function runContext(browser,server,label,out,fixture=null){
  const context=await browser.newContext({viewport:fixture?.viewport??{width:480,height:320},deviceScaleFactor:1,serviceWorkers:'block'});
  const errors=[];let closed=false,blocked=0,requests=0,result=null,phase='browser-import',buffers=[],fixtureContextLossNotices=0;
  context.on('close',()=>closed=true);
  try{
    await context.route('**/*',async route=>{
      let ok=false;
      try{const u=new URL(route.request().url());ok=u.origin===server.origin&&!u.search&&!u.hash&&server.allowed.has(u.pathname)&&route.request().method()==='GET';}catch{}
      if(!ok){blocked++;await route.abort();}else{requests++;await route.continue();}
    });
    expect(typeof context.routeWebSocket==='function','websocket-capability');
    await context.routeWebSocket('**/*',ws=>{blocked++;ws.close({code:1008,reason:'QA network boundary'});});
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(errorRecord(phase,e,'page')));
    if(!fixture){
      page.on('console',m=>{if(m.type()==='error')errors.push({phase,errorClass:'ConsoleError',code:'actual-console-error',role:'browser',qaLine:null});});
    }else{
      const problem=(code,errorClass)=>errors.push({phase,errorClass,code,role:'browser',qaLine:null});
      page.on('requestfailed',()=>problem('actual-request-failed','RequestFailed'));
      page.on('crash',()=>problem('actual-page-crash','PageCrash'));
      page.on('console',m=>{
        const type=m.type(),message=m.text();
        // Only the exact original renderer lifecycle notice is provisionally
        // accepted; actual disposed/closed/contextLost evidence is required.
        if(message==='THREE.WebGLRenderer: Context Lost.'){fixtureContextLossNotices++;return;}
        if(type==='error'){problem('actual-console-error','ConsoleError');return;}
        if(type==='warning'||type==='warn'){
          if(message.includes('建筑陈设使用简化模型'))problem('actual-model-fallback','ConsoleWarning');
          else if(/THREE\.WebGLProgram:|shader.*(?:compil|link|error|warning)|WebGL: (?:INVALID_|OUT_OF_MEMORY|CONTEXT_LOST_WEBGL)/i.test(message))
            problem('actual-gl-shader-warning','ConsoleWarning');
        }
      });
    }
    await page.goto(server.origin+'/',{waitUntil:'load',timeout:15000});
    phase='browser-runtime';
    let timer;
    try{result=await Promise.race([fixture?page.evaluate(async ({name,entry})=>{
      try{const m=await import('/'+name);return await m[entry]();}
      catch(e){
        const allowed=new Set(['Error','TypeError','ReferenceError','SyntaxError','RangeError','DOMException']);
        const hit=String(e?.stack||'').match(/(?:soup-original-A-client\.mjs|qa-engine-bridge\.mjs):(\d+):\d+/);
        return {status:'HOLD',error:{phase:'browser-import',errorClass:allowed.has(e?.name)?e.name:'Error',code:'actual-module-import-failed',role:'module',qaLine:hit?Number(hit[1]):null},frames:[]};
      }
    },{name:fixture.clientModule,entry:fixture.clientExport}):page.evaluate(async ()=>{
      try{const m=await import('/renderer-smoke-client.mjs');return await m.runSmoke();}
      catch(e){
        const allowed=new Set(['Error','TypeError','ReferenceError','SyntaxError','RangeError','DOMException']);
        const hit=String(e?.stack||'').match(/(?:renderer-smoke-client\.mjs|qa-engine-bridge\.mjs):(\d+):\d+/);
        return {status:'HOLD',error:{phase:'browser-import',errorClass:allowed.has(e?.name)?e.name:'Error',code:'actual-module-import-failed',role:'module',qaLine:hit?Number(hit[1]):null},frames:[]};
      }
    }),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new RunnerGate('fixture-timeout')),fixture?.timeoutMs??30000);})]);}
    finally{clearTimeout(timer);}
    // Never spread raw browser PNG/RGBA into result/error even if extraction fails.
    if(fixture){
      const raw=result;result=null; // even rejected schema never leaks raw PNG/data
      result=acceptFixtureOutput(raw,fixture,out,label);
    }else{
      const {frames:rawFrames,...safeResult}=result;result=safeResult;result.frames=[];
      expect(Array.isArray(rawFrames)&&rawFrames.length<=3,'frame-count');
      for(const f of rawFrames){const b=extractFrame(f,out,label);buffers.push(b);result.frames.push(b.record);}
    }
  }catch(e){errors.push(errorRecord(phase,e));}
  finally{await context.close();}
  if(fixture&&fixtureContextLossNotices&&!(result?.rendererDisposed&&result?.contextLost&&result?.closed))
    errors.push({phase:'browser-dispose',errorClass:'ConsoleWarning',code:'unexpected-context-loss-notice',role:'browser',qaLine:null});
  const fixtureDiagnostics=fixture?{fixtureContextLossNotices}:{};
  return {record:{label,...result,...fixtureDiagnostics,errors,blocked,requests,contextClosed:closed,ok:!!result&&result.status==='GO'&&!errors.length&&!blocked&&closed},buffers};
}
async function main(){
  let phase='inputs',browser,server,output=null,out=null,processBefore=null;const ownedBrowserIDs=new Set();
  function observeOwned(){const p=browserProcesses();expect(!p.unavailable,'browser-process-scan-incomplete');
    for(const [,r] of p.owned)ownedBrowserIDs.add(r.id);
    expect(p.active.every(([pid])=>p.owned.some(([o])=>o===pid)),'non-owned-browser-active');
    return p;}
  try{
    const opt=publicArgs(process.argv.slice(2)),zip=resolve(opt['--zip']),chromium=resolve(opt['--chromium']);
    const fixture=opt['--task-id']?approvedFixture(opt['--task-id']):null;
    if(fixture)expect(opt['--sha256']===fixture.packageSHA256&&opt['--atlas-sha256']===fixture.assets[0].sha256,'fixture-package-lock');
    phase='version';const pw=getPlaywright(opt),chromeSHA=await hashFile(chromium);
    expect(chromeSHA===opt['--chromium-sha256'],'chromium-sha-mismatch');
    phase='static-package';const packet=readFileSync(zip);
    expect(packet.length<=64*1024*1024&&sha(packet)===opt['--sha256'],'packet-sha-mismatch');
    const locked=immutableZip(packet),atlas=Buffer.from(locked.atlas,'base64');
    expect(sha(atlas)===opt['--atlas-sha256'],'atlas-sha-mismatch');
    phase='static-bridge';
    const prepared=await prepareRoomEngine({zip,expectedSHA:opt['--sha256'],toolRoot:opt['--existing-tool-root']});
    expect(prepared.report.status==='STATIC-GO','bridge-static-hold');
    expect(prepared.report.package.gameSha256===locked.js['game.js'][1],'source-packet-mismatch');
    const parts=new Map();
    for(const n of prepared.moduleNames){
      const b=prepared.readModule(n);
      if(n!==BRIDGE)expect(locked.js[n]?.[0]===b.length&&locked.js[n]?.[1]===sha(b),'module-packet-mismatch');
      else expect(sha(b)===prepared.report.manifest.bridge.sha256,'bridge-byte-mismatch');
      parts.set(n,b);
    }
    if(fixture){
      expect(prepared.report.manifest.bridge.sha256===fixture.expectedBridgeSHA&&
        prepared.report.link.moduleManifestSHA256===fixture.expectedSharedModuleManifestSHA,'fixture-engine-lock');
      const b=readFileSync(resolve(here,fixture.clientRelative));
      expect(sha(b)===fixture.clientSHA256,'fixture-client-sha-mismatch');
      parts.set(fixture.clientModule,b);
    }else parts.set(CLIENT,readFileSync(resolve(here,CLIENT)));
    phase='static-link';const link=await staticClientLink(parts,fixture);
    if(fixture){
      for(const [n,b] of readApprovedAssets(packet,fixture))parts.set(n,b);
    }else parts.set(ATLAS,atlas);
    const memberLockSHA256=sha(JSON.stringify([...parts].map(([n,b])=>[n,b.length,sha(b)]).sort((a,b)=>a[0].localeCompare(b[0]))));
    const report={status:'STATIC-GO',package:prepared.report.package,bridge:prepared.report.manifest.bridge,link,memberLockSHA256,servedCount:parts.size,
      atlas:{bytes:atlas.length,sha256:sha(atlas)},playwright:{version:pw.version,metadataSHA:pw.metadataSHA,coreMetadataSHA:pw.coreMetadataSHA},
      chromium:{sha256:chromeSHA,expectedVersion:opt['--chromium-version'],actualVersion:null},browserExecuted:false};
    if(fixture)report.fixture={taskId:fixture.taskId,clientSHA256:fixture.clientSHA256,contexts:fixture.contexts,pngDecoder:checkFixtureDecoder(fixture),
      phaseCount:fixture.phaseOrder.length,assetCount:fixture.assets.length,configSHA256:sha(JSON.stringify(fixture))};
    if(!opt['--browser']){console.log(JSON.stringify(report));return;}
    const target=resolve(opt['--out']);mkdirSync(target);out=target;output={...report,status:'HOLD',browserExecuted:false,runs:[]};
    phase='server';server=await makeServer(parts,fixture);
    phase='browser-launch';processBefore=browserProcesses();
    output.processes={preActive:processBefore.active.length,preScanUnavailable:processBefore.unavailable};
    expect(!processBefore.unavailable&&processBefore.active.length===0,'sole-browser-slot-not-clear');
    output.launchAttempted=true;browser=await pw.p.chromium.launch({executablePath:chromium,headless:true,timeout:25000,args:[
      '--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader',
      '--disable-background-networking','--disable-component-update','--disable-sync']});
    output.browserExecuted=true;output.chromium.actualVersion=browser.version();
    expect(observeOwned().owned.length>0,'no-owned-browser-observed');
    expect(browser.version()===opt['--chromium-version'],'chromium-version-mismatch');
    phase='browser-runtime';const a=await runContext(browser,server,'A1',out,fixture);
    output.runs.push(a.record);observeOwned();expect(a.record.ok,'first-smoke-hold');
    if(!fixture){
      const b=await runContext(browser,server,'A2',out);
      output.runs.push(b.record);observeOwned();expect(b.record.ok,'second-smoke-hold');
      phase='comparison';
      expect(a.buffers.length===3&&b.buffers.length===3,'phase-count');
      output.comparison=a.buffers.map((x,i)=>({phase:x.record.phase,rgbaExact:x.rgba.equals(b.buffers[i].rgba),
        pngExact:x.record.pngSHA===b.buffers[i].record.pngSHA,drawExact:x.record.draws===b.buffers[i].record.draws&&x.record.triangles===b.buffers[i].record.triangles}));
      expect(output.comparison.every(x=>x.rgbaExact&&x.pngExact&&x.drawExact),'actual-a-a-difference');
    }
    output.server=server.summary();expect(!output.server.denied,'network-denied');
    output.status='GO';
  }catch(e){
    output??={status:'HOLD',browserExecuted:false};
    output.status='HOLD';output.error=errorRecord(phase,e);
  }finally{
    if(browser){
      try{
        await browser.close();output.browserDisconnected=!browser.isConnected();
        const limit=Date.now()+5000;let p,tracked;
        do{
          p=browserProcesses();tracked=[...p.rows.values()].filter(r=>ownedBrowserIDs.has(r.id));
          if(!p.unavailable&&!p.active.length&&!tracked.length)break;
          await new Promise(r=>setTimeout(r,100));
        }while(Date.now()<limit);
        Object.assign(output.processes??={}, {ownedIdentities:ownedBrowserIDs.size,afterActive:p.active.length,
          afterTracked:tracked.length,afterScanUnavailable:p.unavailable});
        if(!output.browserDisconnected||!ownedBrowserIDs.size||p.unavailable||p.active.length||tracked.length){
          output.status='HOLD';output.closeError={phase:'browser-close',errorClass:'Error',code:'actual-owned-processes-not-closed',role:'runner',qaLine:null};
        }
      }catch(e){output.status='HOLD';output.closeError=errorRecord('browser-close',e);}
    }
    if(server){
      output.server=server.summary();
      try{await server.close();output.serverClosed=true;}
      catch(e){output.status='HOLD';output.closeError=errorRecord('browser-close',e);}
    }
  }
  if(output){
    if(out)writeFileSync(resolve(out,'smoke-result.json'),JSON.stringify(output,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify(output));if(output.status!=='GO')process.exitCode=1;
  }
}
await main();
