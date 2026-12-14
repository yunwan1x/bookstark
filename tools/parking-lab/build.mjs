import {existsSync,readFileSync as read,writeFileSync as write} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
const sharp=createRequire(import.meta.url)('sharp')
const vendor=resolve('../../static/vendor/three/0.185.1')
const js=execFileSync(process.env.ESBUILD||'esbuild',['main.js','--bundle','--minify','--format=iife','--alias:three='+vendor+'/three.module.min.js'],{maxBuffer:5000000}).toString()
let html = read('template.html','utf8').replace('/*CSS*/',()=>read('style.css','utf8')+read('marks.css','utf8')+read('blind.css','utf8')+read('fleet.css','utf8')+read('measure.css','utf8')+read('sensor.css','utf8')+read('minimal.css','utf8')+read('seat-direct.css','utf8')+read('quick-steer.css','utf8')+read('free-look.css','utf8')+read('outdoor-ui.css','utf8')).replace('/*JS*/',()=>js.replaceAll('</script','<\\/script'))
// Always encode from the source PNG. Keep the full resolution of the baked
// garage textures and the full alpha channel of the steering wheel cutout.
for (const [token, file] of [
  ['wheel','wheel.png'],['floor','floor.png'],['concrete','concrete.png'],['wall','wall.png'],
  ['brick','outdoor-brick.png'],['asphalt','outdoor-asphalt.png'],['leather','cabin-leather.png'],
  ['handSkin','hand-skin.png'],['sleeveKnit','sleeve-knit.png'],
]) {
  const source=sharp(file)
  const meta=await source.metadata()
  const {data,info}=await source.webp({
    quality:token==='wheel'||token==='floor'||token==='concrete'||token==='wall'?95:86,
    alphaQuality:100,smartSubsample:true,effort:5
  }).toBuffer({resolveWithObject:true})
  if(info.width!==meta.width||info.height!==meta.height||info.channels!==meta.channels)
    throw new Error('Unexpected texture geometry: '+token)
  html=html.replace('@'+token,'data:image/webp;base64,'+data.toString('base64'))
}
// Optional genuine ImageGen orthographic urban building facade slots (auto-embedded when PNGs exist on disk)
let extraImgs=''
for (let i=1;i<=4;i++) {
  const f=`outdoor-facade-${i}.png`
  if (!existsSync(f)) continue
  const {data}=await sharp(f).webp({quality:85,smartSubsample:true,effort:5}).toBuffer({resolveWithObject:true})
  extraImgs+=`<img hidden id="facade${i}Tex" src="data:image/webp;base64,${data.toString('base64')}" alt="">`
}
if (extraImgs) html=html.replace('<img hidden id="leatherTex"',extraImgs+'<img hidden id="leatherTex"')
for (const id of ['su7','golf','b17']) html=html.replace('</head>','<script type="application/octet-stream" id="'+id+'Body">'+read('mods/'+id+'.bin').toString('base64')+'</script></head>')
write(process.env.QA_BUILD||'停车练习室.html',html+'\n<!--\n'+read(vendor+'/LICENSE','utf8')+'-->\n')
