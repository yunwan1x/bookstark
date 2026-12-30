import {chromium} from 'playwright'
import {reviews} from '../scripts/dirs.mjs'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {spawn} from "node:child_process"
import {setTimeout as delay} from "node:timers/promises"
import {tool} from "../scripts/dirs.mjs"
let shared
export async function onWindows(raw,dir,fn){
  if(!process.env.CLASSROOM_WIN11||shared)throw Error('An explicit Windows test host is required')
  mkdirSync(dir,{recursive:true})
  shared=await (await import('./windows.mjs')).windows(raw,dir)
  try{return await fn()}finally{await shared.close();shared=null}
}
export const host=process.env.HOST_URL||'http://127.0.0.1:4196/'
export async function inspect(round,raw,run,{width=1440,height=900,setup,flags=[],...rest}={}){
  let child
  if(!raw.startsWith('file:')&&!process.env.HOST_URL&&!(await fetch(host+"package.json").catch(()=>null))){
    child=spawn(process.execPath,["scripts/serve.mjs"],{cwd:tool,stdio:"ignore"})
    for(let i=0;i<30;i++){await delay(33);if(await fetch(host+"package.json").catch(()=>null))break}
  }
  const dir=path.join(reviews,round)
  mkdirSync(dir,{recursive:true})
  const remote=shared||(process.env.CLASSROOM_WIN11?await (await import('./windows.mjs')).windows(raw,dir):null)
  const browser=remote?.browser||await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader',...flags]})
  const normalEdge=!!remote&&process.env.WIN_CONTEXT==='normal'&&!rest.isMobile&&!rest.hasTouch
  const page=await (normalEdge?browser.contexts()[0].newPage():browser.newPage({viewport:{width,height},...rest})).catch(async e=>{if(!shared)await remote?.close();throw e})
  if(normalEdge)await page.setViewportSize({width,height})
  if(remote)raw=remote.url
  if(raw.startsWith('file:'))await page.context().setOffline(true)
  page.setDefaultTimeout(16000)
  if(!remote)page.setDefaultNavigationTimeout(45000)
  const errors=[]
  page.on('console',e=>{
    if(e.type()==='error'&&/THREE\.WebGLProgram: Shader Error|Fragment shader is not compiled|Vertex shader is not compiled/.test(e.text()))
      errors.push(new Error(e.text().slice(0,700)))
    if(e.type()==='error'||e.type()==='warning'||process.env.VERBOSE)console.log(e.text().slice(0,500))
  })
  page.on('pageerror',e=>{errors.push(e);console.error(e.stack?.slice(0,820))})
  try {
    if(setup)await setup(page)
    await page.goto(new URL(raw,host).href)
    await run(page,async name=>page.screenshot({path:path.join(dir,name+'.png'),fullPage:true}),dir)
    if(errors.length)throw errors[0]
  }finally{
    if(shared)await (normalEdge?page.close():page.context().close())
    else if(remote)await remote.close()
    else await browser.close()
    child?.kill()
  }
}
