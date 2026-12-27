// Camera-only test hook. Both versions run their own game renderer and assets.
// Use SIM_ROOT to select an extracted version of the tool for a comparison.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const testDir=dirname(fileURLToPath(import.meta.url))
const base=resolve(testDir,'../../../artifacts/flight-sim/audit055')
const [folder='after',list='201-300']=process.argv.slice(2)
const dest=resolve(base,folder)
const root=process.env.SIM_ROOT|| (folder==='before'?resolve(base,'lab/tools/flight-sim'):resolve(testDir,'..'))
const width=Number(process.env.REVIEW_WIDTH||1088),height=Math.round(width*9/16)
const filters=list.split(',').map(l=>l.split('-').map(Number))
const selected=id=>filters.some(([lo,hi=lo])=>lo<=id&&id<=hi)
const read=path=>readFile(path,'utf8')
const shots=JSON.parse(await read(process.env.SHOTS_JSON||resolve(testDir,'visual-views.json')))
const queue=shots.filter(s=>selected(s.id))
const key=s=>[s.stage||'takeoff',s.weather||'day',s.model||'b748',s.livery||''].join('/')
queue.sort((a,b)=>key(a).localeCompare(key(b))||a.id-b.id)
assert.ok(queue.length)
await mkdir(dest,{recursive:true})
const entry=`
import {renderer} from './render/view.js'
import {byId} from './sim/brands.js'
import {launchFlight} from './ui/preferences.js'
const canvas=document.querySelector('canvas')
const game=renderer(canvas,{lighting(){}})
let last,aircraft
window.capture=async (s,key)=>{
  const hangar=s.stage==='hangar'
  const model=s.model||'b748'
  if(last!==key){
    const {a,weather}=launchFlight({model,id:s.stage||'takeoff',weather:s.weather||'day',wind:0,crosswind:0},{hangar})
    a.livery=byId.get(s.livery||(model==='a380'?'huawei':'cola'))
    if(!a.livery)throw Error('Unknown livery')
    await game.open(a,weather,1,hangar)
    last=key
    aircraft=a
  }
  window.testView=s
  const view=s.view||'external'
  game.resetOrbit(hangar,view)
  if(s.drag)game.drag(...s.drag)
  if(s.zoom)game.zoom(s.zoom)
  game.frame(aircraft,view,false,hangar,false)
  return [canvas.toDataURL('image/png').split(',')[1],window.testLens]
}`
const app=await build({
  stdin:{contents:entry,resolveDir:resolve(root,'src')},
  bundle:true,write:false,target:'es2020',minify:true,
  alias:{three:resolve(root,'../../static/vendor/three/0.185.1/three.module.min.js')},
  loader:{'.svg':'text','.webp':'dataurl','.bin':'binary','.glb':'binary'},
  plugins:[{name:'review-camera',setup(api){
    api.onLoad({filter:/[/\\]render[/\\]view\.js$/},async ({path})=>{
      const source=await read(path)
      const marker='if(cabin?.visible)cabin.userData.detail(camera)'
      assert.ok(source.includes(marker))
      const hook=`
        const testView=window.testView
        if(testView?.eye){
          camera.position.fromArray(testView.eye)
          camera.lookAt(...testView.at)
          camera.fov=testView.fov||34
          camera.near=testView.near||Math.min(camera.near,Math.max(.1,camera.position.distanceTo(new T.Vector3(...testView.at))*.02))
          camera.updateProjectionMatrix()
        }
        window.testLens=[camera.position.toArray(),camera.quaternion.toArray(),camera.fov,camera.near,camera.far,camera.aspect]
      `
      return {contents:source.replace(marker,hook+marker),loader:'js'}
    })
  }}]
})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']})
try {
  const errors=[]
  const page=await browser.newPage({viewport:{width,height}})
  await page.context().setOffline(true)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,1800))})
  await page.setContent('<style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>')
  await page.addScriptTag({content:app.outputFiles[0].text})
  for(const s of queue){
    const [png,lens]=await page.evaluate(args=>window.capture(...args),[s,key(s)])
    assert.deepEqual(errors,[])
    assert.ok(png.length>24000)
    await writeFile(resolve(dest,s.id+'.png'),Buffer.from(png,'base64'))
    await writeFile(resolve(dest,s.id+'.json'),JSON.stringify({s,lens,width,height}))
    console.log(s.id,s.name,key(s),Math.round(png.length*.75),new Date().toTimeString().slice(0,8))
  }
}finally{await browser.close()}
