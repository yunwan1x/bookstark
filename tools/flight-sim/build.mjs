import { build } from 'esbuild'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const dest=resolve('../../artifacts/flight-sim')
const engine=resolve('../../static/vendor/three/0.185.1')
const meta=JSON.parse(await readFile('tool.json','utf8'))
await mkdir(dest,{recursive:true})
const result=await build({
  bundle:true,entryPoints:['src/main.js'],write:false,format:'iife',minify:true,target:'es2020',
  alias:{three:engine+'/three.module.min.js'},loader:{'.svg':'text','.webp':'dataurl','.bin':'binary','.glb':'binary'},
  legalComments:'none'
})
const [html,css,license,credit]=await Promise.all(['index.html','style.css',engine+'/LICENSE','NOTICE.md'].map(p=>readFile(p,'utf8')))
const page=html.replace('/* bundle */',()=>css)
  .replace('/* application */',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  +'\n<!--\n'+license+'\n'+credit+'\n-->\n'
if(Buffer.byteLength(page)>20*1024*1024)throw Error('HTML exceeds 20 MiB')
await writeFile(dest+'/index.html',page)
await copyFile('tool.json',dest+'/tool.json')
await copyFile('NOTICE.md',dest+'/NOTICE.md')
await copyFile(engine+'/LICENSE',dest+'/THREE-LICENSE.txt')
const archive='bookstark-flight-sim-'+meta.version+'.zip'
execFileSync('zip',['-q','-FS',archive,'tool.json','index.html','NOTICE.md','THREE-LICENSE.txt'],{cwd:dest})
console.log(dest+'/index.html',Buffer.byteLength(page),archive)
