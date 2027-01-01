import { build } from 'esbuild'
import {deflateRawSync} from 'node:zlib'
import {pack} from './asset-codec.mjs'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const dest=resolve('../../artifacts/flight-sim')
const engine=resolve('../../static/vendor/three/0.185.1')
const meta=JSON.parse(await readFile('tool.json','utf8'))
await mkdir(dest,{recursive:true})
const assets=new Map()
const result=await build({
  bundle:true,entryPoints:['src/main.js'],write:false,format:'iife',minify:true,target:'es2020',preserveSymlinks:true,
  alias:{three:engine+'/three.module.min.js'},loader:{'.svg':'text','.webp':'dataurl','.bin':'binary','.glb':'binary'},
  plugins:[{name:'compact-binary',setup(api){
    api.onLoad({filter:/\.(bin|webp)$/},async({path})=>{
      const raw=await readFile(path)
      const terrain=/(?:^|[\\/])(?:chart-)?(?:hk|tokyo)\.bin$/.test(path)
      const bytes=terrain?deflateRawSync(raw,{level:9}):raw
      const decoder=terrain?'mapArchive':path.endsWith('.webp')?'webpURL':'unpack'
      // Delay embedding binary strings until the JS has been compressed.
      // Using the relative path as key keeps the archive order deterministic.
      const key=path.slice(process.cwd().length+1).replaceAll('\\','/')
      assets.set(key,pack(bytes,true))
      return {resolveDir:process.cwd(),loader:'js',contents:
        "import {"+decoder+"} from './asset-codec.mjs'; export default "+decoder+"(window.__flightPayload["+JSON.stringify(key)+"],"+bytes.length+",true)"}
    })
  }}],
  legalComments:'none'
})
const [html,css,license,credit]=await Promise.all(['index.html','style.css',engine+'/LICENSE','NOTICE.md'].map(p=>readFile(p,'utf8')))
// Decompress only the code, preserving the
// original image bytes and the on-demand airport archive readers. No eval or
// network is needed. The short inline loader runs after the DOM is available.
const code=deflateRawSync(result.outputFiles[0].contents,{level:9})
const bootstrap=await build({stdin:{resolveDir:process.cwd(),contents:`
  import {mapArchive} from './asset-codec.mjs'
  const app=document.getElementById('app')
  if(Object.keys(window.__flightPayload||{}).length!==${assets.size}){
    const loading=document.getElementById('loading')
    loading.hidden=false
    loading.textContent='离线资源不完整，请将工具包完整解压到同一目录后重新打开'
    delete window.__flightPayload
  }else mapArchive('!FLIGHT_CODE!',${code.length},true)().then(data=>{
    const tag=document.createElement('script')
    tag.textContent=new TextDecoder().decode(data)
    document.body.appendChild(tag)
    tag.remove()
    // A script that fails before restoring preferences must not expose
    // template aircraft or leave the loading indicator running forever.
    if(app.inert&&!app.dataset.starting){
      document.getElementById('loading').textContent='无法载入飞行程序，请重新打开完整的离线包'
    }
  }).catch(()=>{
    document.getElementById('loading').hidden=false
    document.getElementById('loading').textContent='无法解压程序，请使用支持 DecompressionStream 的浏览器'
  }).finally(()=>{delete window.__flightPayload})
`},bundle:true,minify:true,write:false,format:'iife',target:'es2020'})
const entries=[...assets].sort(([a],[b])=>a<b?-1:1)
const boot=bootstrap.outputFiles[0].text.replace('!FLIGHT_CODE!',()=>pack(code,true))
const data=rows=>JSON.stringify(Object.fromEntries(rows))
const maps=([name])=>/^assets\/(orbit-|globe\.)/.test(name)
// A local file has opaque origin restrictions. Both variants use classic
// scripts with no fetch(), so WebGL textures always decode from data URLs.
function page(split){
  const source=split?'':'window.__flightPayload='+data(entries)+';'
  const scripts=split?'<script src="earth-data.js"></script><script src="scene-data.js"></script>':''
  return html.replace('/* bundle */',()=>css)
    .replace('<main id="app"','<main id="app" inert data-starting')
    .replace('<div id="loading" hidden>准备地景…','<div id="loading" role="status">正在恢复飞行设置…')
    .replace('<script>/* application */</script>',()=>scripts+'<script>'+source+boot+'</script>')
    +'\n<!--\n'+license+'\n'+credit+'\n-->\n'
}
const install=dest+'/install-'+meta.version
await mkdir(install,{recursive:true})
const entry=page(true)
await writeFile(install+'/index.html',entry)
await writeFile(install+'/earth-data.js','window.__flightPayload='+data(entries.filter(maps))+';')
await writeFile(install+'/scene-data.js','Object.assign(window.__flightPayload||(window.__flightPayload={}),'+data(entries.filter(row=>!maps(row)))+');')
const standalone=page(false)
await writeFile(dest+'/index.html',standalone)
await copyFile(dest+'/index.html',dest+'/flight-sim-'+meta.version+'.html')
for(const [input,output] of [['tool.json','tool.json'],['NOTICE.md','NOTICE.md'],[engine+'/LICENSE','THREE-LICENSE.txt']]){
  await copyFile(input,dest+'/'+output)
  await copyFile(input,install+'/'+output)
}
const archive='bookstark-flight-sim-'+meta.version+'.zip'
execFileSync('zip',['-q','-FS',dest+'/'+archive,'tool.json','index.html','earth-data.js','scene-data.js','NOTICE.md','THREE-LICENSE.txt'],{cwd:install})
console.log('Standalone',Buffer.byteLength(standalone),'package entry',Buffer.byteLength(entry),archive)
