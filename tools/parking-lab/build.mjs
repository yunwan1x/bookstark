import {existsSync,readFileSync as read,writeFileSync as write} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {packMesh,expandMesh} from './src/vehicles/mesh-packet.mjs'
import {carRadioPresets,radioLicense} from './scripts/radio-presets.mjs'
const preview=process.argv[2]==='--preview'
  ? (await import('./scripts/preview-assets.mjs')).openPreview(process.argv.slice(3))
  : null
const image=(format,data)=>preview ? preview.asset(format,data).url : 'data:image/'+format+';base64,'+data.toString('base64')
const sharp=createRequire(import.meta.url)('sharp')
const vendor=resolve('../../static/vendor/three/0.185.1')
const esbuild=(entry,opts)=>execFileSync(process.env.ESBUILD||'esbuild',[entry,'--bundle','--minify','--charset=utf8',...opts],{maxBuffer:5000000})
const three=vendor+'/three.module.min.js'
const license=read(vendor+'/LICENSE','utf8')
const css=read('styles/style.css','utf8')+read('styles/marks.css','utf8')+read('styles/blind.css','utf8')+read('styles/fleet.css','utf8')+read('styles/measure.css','utf8')+read('styles/sensor.css','utf8')+read('styles/minimal.css','utf8')+read('styles/seat-direct.css','utf8')+read('styles/quick-steer.css','utf8')+read('styles/free-look.css','utf8')+read('styles/outdoor-ui.css','utf8')+read('styles/highway.css','utf8')+read('styles/cockpit-controls.css','utf8')+read('styles/cockpit-media.css','utf8')+read('styles/collision-warning.css','utf8')+read('styles/game.css','utf8')+read('styles/city.css','utf8')+read('styles/walk.css','utf8')+read('styles/driver.css','utf8')+read('styles/journey.css','utf8')
const presetJson=JSON.stringify(carRadioPresets()).replaceAll('<','\\u003c')
let html=read('template.html','utf8').replace('<!--seal-radio-->','<script type="application/json" id="sealRadioStations">'+presetJson+'</script>')
if(preview){
  // Same Three.js source as the fully bundled release, but one sharable
  // module per engine build, independent of parking application changes.
  const engine=preview.asset('mjs',Buffer.concat([esbuild(three,['--format=esm']),Buffer.from('\n/*\n'+license+'*/\n')]),{role:'engine',imports:[]})
  const {exportPreviewChunks}=await import('./scripts/preview-chunks.mjs')
  const app=exportPreviewChunks(preview,engine)
  const style=preview.asset('css',Buffer.from(css))
  html=html.replace('<style>/*CSS*/</style>',`<link id="parkingPreviewStyle" rel="stylesheet" href="${style.url}" integrity="${style.integrity}">`)
  // A classic inline script after the stylesheet observes CSS load/failure.
  // Explicit dynamic import gives a visible error even if app/engine is absent.
  html=html.replace('/*JS*/',()=>`(async()=>{try{
    if(location.protocol==='file:')throw Error('请通过本地 HTTP 服务打开预览')
    if(!document.getElementById('parkingPreviewStyle').sheet)throw Error('预览样式未加载')
    const app=await import('./${app.url}').catch(e=>{throw Error('停车程序或 Three.js 引擎未加载：'+e.message)})
    await app.launchPreview()
  }catch(e){document.getElementById('loading').textContent='加载失败 · '+e.message;console.error(e)}})()`)
}else{
  const js=esbuild('src/main.js',['--format=iife','--define:import.meta.url=undefined','--alias:three='+three]).toString()
  html=html.replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js.replaceAll('</script','<\\/script'))
}
// Always encode from the source PNG. Keep the full resolution of the baked
// garage textures and the full alpha channel of the steering wheel cutout.
const embedded=await Promise.all([
  ['wheel','assets/textures/wheel.png','webp'],['asphalt','assets/textures/outdoor-asphalt.png','webp'],
  ['floor','assets/textures/floor.png','avif'],['concrete','assets/textures/concrete.png','avif'],['wall','assets/textures/wall.png','avif']
].map(async ([token,file,format])=>{
  const source=sharp(file)
  const meta=await source.metadata()
  const encoded=format==='avif'
    ?source.avif({quality:89,effort:5,chromaSubsampling:'4:2:0'})
    :source.webp({quality:token==='wheel'?95:86,alphaQuality:100,smartSubsample:true,effort:5})
  const {data,info}=await encoded.toBuffer({resolveWithObject:true})
  if(info.width!==meta.width||info.height!==meta.height||info.channels!==meta.channels)
    throw new Error('Unexpected texture geometry: '+token)
  return [token,image(format,data)]
}))
for(const [token,url] of embedded)html=html.replace('@'+token,url)
// Optional genuine ImageGen orthographic urban building facade slots (auto-embedded when PNGs exist on disk)
let extraImgs='<img hidden id="skyTex" src="'+image('webp',read('assets/textures/highway-sky.webp'))+'" alt="">'
// Keep full-resolution optical surfaces and encode fine-grained materials in
// AVIF so the entire scene remains available inside the offline HTML file.
for(const name of ['forest','thicket','hill','hillside','lane','driver','grille','cargo','aluminium','interior','cooler','lamps','ridge','copse','hamlet','paddy','sprays','homestead','strata','chassis','coachwork','stakework','teak','limestone','marble']){
  const format=existsSync('assets/textures/highway-'+name+'.avif')?'avif':'webp'
  const data=read('assets/textures/highway-'+name+'.'+format)
  extraImgs+='<img hidden data-highway="'+name+'" src="'+image(format,data)+'" alt="">'
}
// The street scene still uses highway-lane. Only the expressway uses the
// metre-scaled aggregate and the paired linear surface controls.
for(const name of ['lane','pier','zinc','cut','verge']){
  const slot=name==='lane'?'motorway':name
  for(const suffix of ['','-surface']){
    const data=read('assets/textures/expressway-'+name+suffix+'.webp')
    extraImgs+='<img hidden data-highway="'+slot+(suffix?'Surface':'')+'" src="'+image('webp',data)+'" alt="">'
  }
}
for(const name of ['resin','basement','inlays','courtyard','paving','estates','fixtures','alloys','sportwheel','dmiwheel','dmioptics','courtfloor','courtlight','optics','alley','groundcover']){
  extraImgs+='<img hidden data-practice="'+name+'" src="'+image('avif',read('assets/textures/parking-'+name+'.avif'))+'" alt="">'
}
for(const name of ['signs','shop','blocks','towers','kit','transit','repair','wear','gutter','upholstery','polymer']){
  const data=read('assets/textures/city-'+name+'.webp')
  extraImgs+='<img hidden data-city="'+name+'" src="'+image('webp',data)+'" alt="">'
}
// City scenes and rest stops decode just the requested model packets.
// Web builds fetch the same immutable GLBs using subresource integrity.
for(const key of ['mei','kenji','casual','elder','hiker','worker','pupil','girl','resident','mother','visitor','guard','builder','beagle','crowd','riders',
  'scooter','drain','cover','bollard','cone','bin','barrier',
  'vending','bench','hydrant','apples','table','chair','cart','flowers',
  'chalkboard','bakes','cup','geranium','basketbike','paystation']){
  const data=read('assets/city/'+key+'.glb')
  const ref=preview?.asset('bin',data,{role:'city-model'})
  const source=ref?' data-city-src="'+ref.url+'" data-integrity="'+ref.integrity+'"':''
  extraImgs+='<script type="application/octet-stream" data-city-model="'+key+'"'+source+'>'+(ref?'':data.toString('base64'))+'</script>'
}
// Driver packets are separate from the city roster. A garage visit does
// not fetch the city, and entering the city does not load either driver.
for(const key of ['jacket','knit']){
  const data=read('assets/drivers/'+key+'.glb')
  const ref=preview?.asset('bin',data,{role:'driver-model'})
  const source=ref?' data-city-src="'+ref.url+'" data-integrity="'+ref.integrity+'"':''
  extraImgs+='<script type="application/octet-stream" data-driver-model="'+key+'"'+source+'>'+(ref?'':data.toString('base64'))+'</script>'
}
if(!preview)extraImgs+='<!--\n'+read('packaging/ATTRIBUTION.md','utf8').replaceAll('-->','-- >')+'\n-->'
for (let i=1;i<=4;i++) {
  const f=`assets/textures/outdoor-facade-${i}.png`
  if (!existsSync(f)) continue
  const {data}=await sharp(f).webp({quality:85,smartSubsample:true,effort:5}).toBuffer({resolveWithObject:true})
  extraImgs+=`<img hidden id="facade${i}Tex" src="${image('webp',data)}" alt="">`
}
// Keep the voice bank inert until the player starts a city lesson. Both
// distribution formats have the same cue sheet and audio bytes.
const voice=read('assets/audio/city-coach.mp3')
const cues=JSON.parse(read('assets/audio/city-coach.json','utf8'))
const bank=preview?.asset('mp3',voice)
const cueAttrs=bank?' data-audio="'+bank.url+'" data-integrity="'+bank.integrity+'"':''
extraImgs+='<script id="coachCues" type="application/json"'+cueAttrs+'>'+JSON.stringify(cues).replaceAll('<','\\u003c')+'</script>'
if(!preview)extraImgs+='<script id="coachRecording" type="application/octet-stream">'+voice.toString('base64')+'</script>'
html=html.replace('<!--scene-images-->',()=>extraImgs)
for(const id of ['su7','golf','b17']){
  const raw=read('mods/'+id+'.bin'),packet=packMesh(raw)
  if(!raw.equals(Buffer.from(expandMesh(packet))))throw new Error(id+' 车模校验失败')
  if(preview){
    const {url,integrity}=preview.asset('bin',packet)
    html=html.replace('</head>',`<script type="application/octet-stream" data-car="${id}" data-mesh="${url}" data-integrity="${integrity}"></script></head>`)
  }else{
    html=html.replace('</head>','<script type="application/octet-stream" id="'+id+'Body">'+Buffer.from(packet).toString('base64')+'</script></head>')
  }
}
if(preview)preview.publish(html)
else write(process.env.QA_BUILD||'停车练习室.html',html+'\n<!--\n'+license+'\n'+radioLicense()+'-->\n')
