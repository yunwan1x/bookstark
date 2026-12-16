import {existsSync,readFileSync as read,writeFileSync as write} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {packMesh,expandMesh} from './mesh-packet.mjs'
const sharp=createRequire(import.meta.url)('sharp')
const vendor=resolve('../../static/vendor/three/0.185.1')
const js=execFileSync(process.env.ESBUILD||'esbuild',['main.js','--bundle','--minify','--charset=utf8','--format=iife','--define:import.meta.url=undefined','--alias:three='+vendor+'/three.module.min.js'],{maxBuffer:5000000}).toString()
let html = read('template.html','utf8').replace('/*CSS*/',()=>read('style.css','utf8')+read('marks.css','utf8')+read('blind.css','utf8')+read('fleet.css','utf8')+read('measure.css','utf8')+read('sensor.css','utf8')+read('minimal.css','utf8')+read('seat-direct.css','utf8')+read('quick-steer.css','utf8')+read('free-look.css','utf8')+read('outdoor-ui.css','utf8')+read('highway.css','utf8')).replace('/*JS*/',()=>js.replaceAll('</script','<\\/script'))
// Always encode from the source PNG. Keep the full resolution of the baked
// garage textures and the full alpha channel of the steering wheel cutout.
const embedded=await Promise.all([
  ['wheel','wheel.png','webp'],['asphalt','outdoor-asphalt.png','webp'],
  ['floor','floor.png','avif'],['concrete','concrete.png','avif'],['wall','wall.png','avif']
].map(async ([token,file,format])=>{
  const source=sharp(file)
  const meta=await source.metadata()
  const encoded=format==='avif'
    ?source.avif({quality:89,effort:5,chromaSubsampling:'4:2:0'})
    :source.webp({quality:token==='wheel'?95:86,alphaQuality:100,smartSubsample:true,effort:5})
  const {data,info}=await encoded.toBuffer({resolveWithObject:true})
  if(info.width!==meta.width||info.height!==meta.height||info.channels!==meta.channels)
    throw new Error('Unexpected texture geometry: '+token)
  return [token,'data:image/'+format+';base64,'+data.toString('base64')]
}))
for(const [token,url] of embedded)html=html.replace('@'+token,url)
// Optional genuine ImageGen orthographic urban building facade slots (auto-embedded when PNGs exist on disk)
let extraImgs='<img hidden id="skyTex" src="data:image/webp;base64,'+read('highway-sky.webp').toString('base64')+'" alt="">'
// Keep full-resolution optical surfaces and encode fine-grained materials in
// AVIF so the entire scene remains available inside the offline HTML file.
for(const name of ['forest','thicket','hill','hillside','verge','lane','pier','zinc','driver','grille','cargo','aluminium','interior','cooler','lamps','ridge','copse','cut','hamlet','paddy','sprays','homestead','strata','chassis']){
  const format=existsSync('highway-'+name+'.avif')?'avif':'webp'
  const data=read('highway-'+name+'.'+format)
  extraImgs+='<img hidden data-highway="'+name+'" src="data:image/'+format+';base64,'+data.toString('base64')+'" alt="">'
}
for(const name of ['resin','basement','inlays','courtyard','paving','estates','fixtures','alloys','sportwheel','dmiwheel','dmioptics','courtfloor','courtlight','optics','alley','groundcover']){
  extraImgs+='<img hidden data-practice="'+name+'" src="data:image/avif;base64,'+read('parking-'+name+'.avif').toString('base64')+'" alt="">'
}
for (let i=1;i<=4;i++) {
  const f=`outdoor-facade-${i}.png`
  if (!existsSync(f)) continue
  const {data}=await sharp(f).webp({quality:85,smartSubsample:true,effort:5}).toBuffer({resolveWithObject:true})
  extraImgs+=`<img hidden id="facade${i}Tex" src="data:image/webp;base64,${data.toString('base64')}" alt="">`
}
html=html.replace('<!--scene-images-->',extraImgs)
for(const id of ['su7','golf','b17']){
  const raw=read('mods/'+id+'.bin'),packet=packMesh(raw)
  if(!raw.equals(Buffer.from(expandMesh(packet))))throw new Error(id+' 车模校验失败')
  html=html.replace('</head>','<script type="application/octet-stream" id="'+id+'Body">'+Buffer.from(packet).toString('base64')+'</script></head>')
}
write(process.env.QA_BUILD||'停车练习室.html',html+'\n<!--\n'+read(vendor+'/LICENSE','utf8')+'-->\n')
