// Optional QA on an explicitly selected Windows SSH host. A disposable
// Edge profile owns the debugging port. Connect only through loopback and
// a verified SSH host key. No driver install or account browser is used.
import {chromium} from 'playwright'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
const auth=['-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=9','-o','ServerAliveInterval=10','-o','ServerAliveCountMax=2']
async function unusedPort(){
  const server=createServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const {port}=server.address()
  server.close();await once(server,'close')
  return port
}
// Transfer and the short-lived test tunnel share one authenticated session.
// This avoids opening multiple new SSH transports against a busy test PC.
export async function windows(raw,dir){
  const home=mkdtempSync(join(tmpdir(),'classroom-edge-'))
  const socket=join(home,'client')
  const opts=[...auth,'-o','ControlPath='+socket,'-o','ControlMaster=auto','-o','ControlPersist=8']
  const host=process.env.CLASSROOM_WIN11
  function release(){
    if(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(host))try{
      execFileSync('ssh',[...auth,'-S',socket,'-O','exit',host],{stdio:'ignore',timeout:3200})
    }catch{}
    rmSync(home,{recursive:true,force:true})
  }
  try{
    const current=await session(raw,dir,opts)
    const close=current.close
    return {...current,close:async()=>{try{await close()}finally{release()}}}
  }catch(err){release();throw err}
}
async function session(raw,dir,options){
  const host=process.env.CLASSROOM_WIN11
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(host)||!raw.startsWith('file:')||!raw.endsWith('.html'))throw Error('Specify a trusted Windows SSH alias and a standalone file URL.')
  const src=fileURLToPath(raw)
  const sha=createHash('sha256').update(readFileSync(src)).digest('hex')
  const tag='bookstark-driving-classroom-'+randomUUID()
  function start(code){
    const prefix="$ProgressPreference='SilentlyContinue'\n$ErrorActionPreference='Stop'\n[Console]::OutputEncoding=[System.Text.Encoding]::UTF8\n"+
      "$base=Join-Path $env:TEMP '"+tag+"'\n$edge=Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft/Edge/Application/msedge.exe'\n"
    const encoded=Buffer.from(prefix+code,'utf16le').toString('base64')
    if(encoded.length>7950)throw Error('PowerShell test too long')
    return ['ssh',[...options,host,'powershell.exe -NoProfile -NonInteractive -NoLogo -EncodedCommand '+encoded]]
  }
  const run=code=>execFileSync(...start(code),{timeout:26000,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  const meta=JSON.parse(run(`
$platform=Get-CimInstance Win32_OperatingSystem
$cpu=Get-CimInstance Win32_Processor
$gpu=Get-CimInstance Win32_VideoController
$ver=(Get-Item -LiteralPath $edge).VersionInfo.FileVersion
$null=New-Item -ItemType Directory -Path $base
[PSCustomObject]@{folder=$base.Replace([char]92,[char]47);system=$platform.Caption;build=$platform.BuildNumber;cpu=$cpu.Name;ramMiB=[math]::Round($platform.TotalVisibleMemorySize/1024);gpu=@($gpu|ForEach-Object {$_.Name});version=$ver}|ConvertTo-Json -Compress`))
  const {folder,...platform}=meta
  if(!/^[a-z]:\/[a-z0-9._/ -]+$/i.test(folder)||!folder.endsWith('/'+tag))throw Error('Unexpected temporary directory')
  writeFileSync(dir+'/platform.json',JSON.stringify({...platform,sha},null,2))
  console.log('Windows',platform.system,platform.cpu,platform.version)
  const rss=[]
  let tunnel,runner,browser,protocol
  const done=async proc=>{
    if(!proc||proc.exitCode!==null||proc.signalCode)return
    const wait=once(proc,'exit').catch(()=>null)
    const timer=setTimeout(()=>proc.kill(),13000)
    await wait;clearTimeout(timer)
  }
  const close=async()=>{
    if(browser?.isConnected())await protocol?.send('Browser.close').catch(()=>{})
    await browser?.close().catch(()=>{})
    if(runner?.stdin.writable)runner.stdin.end()
    await done(runner)
    tunnel?.kill();await done(tunnel)
    writeFileSync(dir+'/edge-memory.json',JSON.stringify(rss))
    try{
      run(`
if(Test-Path -LiteralPath $base){
  for($i=0;$i -lt 8;$i++){
    try {Remove-Item -Recurse -Force -LiteralPath $base;break}
    catch {Start-Sleep -Milliseconds 280}
  }
}
if(Test-Path -LiteralPath $base){throw 'Temporary Edge profile still busy'}`)
    }catch{
      writeFileSync(dir+'/cleanup-pending.json',JSON.stringify({tag,sha}))
      console.warn('Temporary directory needs cleanup:',tag)
    }
  }
  try{
    execFileSync('scp',['-q',...options,src,host+':'+folder+'/lesson.html'],{timeout:64000})
    const data="$digest='"+sha+"'\n$measure="+(process.env.PERF_RSS?'$true':'$false')+"\n"+readFileSync(new URL('edge.ps1',import.meta.url),'utf8')
    runner=spawn(...start(data))
    runner.stdin.on('error',()=>{})
    runner.stderr.on('data',chunk=>{
      if(process.env.EDGE_LOG)console.error(chunk.toString().slice(0,360))
    })
    const lines=createInterface({input:runner.stdout})
    const port=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No Edge endpoint')),31000)
      runner.on('exit',code=>{clearTimeout(timer);reject(Error('Temporary Edge process ended early, status '+code))})
      lines.on('line',line=>{
        const [cmd,key,size,priv]=line.trim().split(' ')
        if(cmd==='ready'&&Number(key)>0){clearTimeout(timer);resolve(Number(key))}
        if(cmd==='error')console.error(line.slice(0,270))
        if(cmd==='memory'){
          const n=Number(size)/1048576
          rss.push({unix:Date.now(),rssMiB:n,privateMiB:Number(priv)/1048576})
          if(rss.length===1)console.log('Temporary Edge working set',n.toFixed(2),'MiB')
        }
      })
    })
    const local=await unusedPort()
    tunnel=spawn('ssh',[...options,'-o','ExitOnForwardFailure=yes','-NT','-L','127.0.0.1:'+local+':127.0.0.1:'+port,host],{stdio:'ignore'})
    const base='http://127.0.0.1:'+local
    let reply
    for(let n=0;n<52;n++){
      try{reply=await (await fetch(base+'/json/version',{signal:AbortSignal.timeout(900)})).json();break}
      catch{await delay(130)}
    }
    if(!reply?.webSocketDebuggerUrl)throw Error('Local Edge tunnel unavailable')
    const route=new URL(reply.webSocketDebuggerUrl).pathname
    browser=await chromium.connectOverCDP('ws://127.0.0.1:'+local+route,{timeout:15000})
    protocol=await browser.newBrowserCDPSession()
    browser.classroomMemory=async()=>rss.at(-1)?.rssMiB||0
    // A newly started Edge GPU process can reject a WebGL2 context
    // on an empty page. Allow an optional warm-up of the temporary
    // browser, always record the probe before opening the lesson.
    const settle=Math.min(10000,Math.max(0,Number(process.env.EDGE_SETTLE_MS)||0))
    if(settle)await delay(settle)
    const {gpu}=await protocol.send('SystemInfo.getInfo')
    const check=await browser.contexts()[0].newPage()
    const probe=await check.evaluate(()=>{
      const el=document.createElement('canvas')
      let error
      el.addEventListener('webglcontextcreationerror',e=>{error=e.statusMessage})
      const gl=el.getContext('webgl2',{antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
      return {ok:!!gl,error,samples:gl?.getParameter(gl.SAMPLES)}
    })
    await check.close()
    console.log('Independent blank page WebGL 2',probe)
    writeFileSync(dir+'/graphics.json',JSON.stringify({renderer:gpu.auxAttributes.glRenderer,status:gpu.featureStatus,settle,probe},null,2))
    console.log('Windows GPU',gpu.auxAttributes.glRenderer,gpu.featureStatus.webgl)
    return {browser,url:encodeURI('file:///'+folder+'/lesson.html'),close}
  }catch(error){await close();throw error}
}
