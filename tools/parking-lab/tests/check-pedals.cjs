// Browser layout regression. Pass a built HTML as the first argument to
// exercise its styles, or run from the source directory during development.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {chromium}=require('playwright')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const release=process.argv[2]&&fs.readFileSync(process.argv[2],'utf8')
function builtStyles(html){
  const inline=html.match(/<style>([\s\S]*?)<\/style>/)
  if(inline)return inline[1]
  const link=html.match(/<link\b[^>]*\bid="parkingPreviewStyle"[^>]*>/)?.[0]
  const digest=link?.match(/\bhref="assets\/([a-f0-9]{64})\.css"/)?.[1]
  if(!digest)throw Error('Missing parking styles in '+process.argv[2])
  const file=path.join(path.dirname(process.argv[2]),'assets',digest+'.css')
  const data=fs.readFileSync(file)
  if(crypto.createHash('sha256').update(data).digest('hex')!==digest)throw Error('Unexpected stylesheet content')
  return data.toString('utf8')
}
const css=release?builtStyles(release):
  Array.from(read('build.mjs').matchAll(/read\('([^']+\.css)'/g),m=>read(m[1])).join('')
const markup=release||read('template.html')
const drive=markup.match(/<footer id="drive">[\s\S]*?<\/footer>/)[0]
const panel=markup.match(/<section id="quickSteer"[\s\S]*?<\/section>/)[0]
const layout='<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><main id="app">'+panel+drive+'</main>'
const report={sha256:crypto.createHash('sha256').update(release||layout).digest('hex'),checks:0,sizes:[],errors:[]}
const screens=[[320,568],[360,740],[375,812],[390,844],[414,896],[600,1024],[768,1024],[480,480],
  [480,400],[560,520],[568,320],[600,500],[633,320],[640,360],[641,360],[667,375],[720,400],
  [800,480],[812,375],[820,620],[830,395],[831,395],[844,390],[896,414],[916,468],[960,800],
  [1024,768],[1180,820],[1280,720],[1366,768],[1440,900],[1600,900],[1920,1080],[2560,1440]]
async function test(){
  const b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--no-sandbox','--disable-gpu']})
  try{
    const p=await b.newPage({locale:'zh-CN'})
    await p.setContent(layout)
    for(const [width,height] of screens){
      await p.setViewportSize({width,height})
      const rows=await p.evaluate(()=>{
        const app=document.querySelector('#app'),q=s=>document.querySelector(s)
        const box=el=>{
          const {x,y,width:w,height:h}=el.getBoundingClientRect()
          return [x,y,w,h]
        }
        function rects(){
          return ['brake','gas'].map(key=>box(q('#pedals [data-action='+key+']')))
        }
        const overlap=(a,b)=>Math.min(a[0]+a[2],b[0]+b[2])>Math.max(a[0],b[0])&&
          Math.min(a[1]+a[3],b[1]+b[3])>Math.max(a[1],b[1])
        const results=[]
        for(const dmi of [false,true]){
          let reference
          for(const mode of ['front','look','look-mini','mirror','camera','outside']){
            const mini=!['front','look'].includes(mode)
            app.classList.toggle('mini',mini)
            app.classList.toggle('dmiCabin',dmi)
            app.classList.toggle('out',mode==='outside')
            q('#miniWheel').hidden=!mini
            q('#angle').textContent='右540°'
            q('#centerWheel').hidden=false
            q('#sideSpeed').textContent='3.7 km/h'
            q('#sideSpeed').hidden=mode==='front'||mode==='outside'
            for(const steering of [false,true]){
              q('#quickSteer').hidden=!steering
              const bounds=rects(),errors=[]
              reference??=bounds
              if(JSON.stringify(bounds)!==JSON.stringify(reference))errors.push('pedal moved')
              for(const button of document.querySelectorAll('#gears button')){
                const [x,y,w,h]=box(button)
                if(!button.contains(document.elementFromPoint(x+w/2,y+h/2)))errors.push('covered gear '+button.textContent)
                if(button.scrollWidth>w+1||button.scrollHeight>h+1)errors.push('clipped gear '+button.textContent)
              }
              for(const [i,action] of ['brake','gas'].entries()){
                const el=q('#pedals [data-action='+action+']')
                const [x,y,w,h]=bounds[i]
                if(w<44||h<44||x<0||y<0||x+w>innerWidth+.1||y+h>innerHeight+.1)errors.push('unsafe bounds '+action)
                const [ox,oy,ow,oh]=reference[i]
                if(!el.contains(document.elementFromPoint(ox+ow/2,oy+oh/2)))errors.push('lost original '+action)
                for(const selector of ['#quickSteer','#gears','#miniWheel','#wheelValue']){
                  const other=q(selector)
                  if(other.offsetWidth&&overlap(bounds[i],box(other)))errors.push(action+' overlaps '+selector)
                }
              }
              results.push({dmi,mode,steering,bounds,errors})
            }
          }
        }
        return results
      })
      report.checks+=rows.length
      report.sizes.push({width,height,other:rows[0].bounds,dmi:rows[rows.length/2].bounds})
      for(const r of rows)if(r.errors.length)report.errors.push({width,height,...r})
    }
  }finally{await b.close()}
  if(process.env.PEDAL_REPORT)fs.writeFileSync(process.env.PEDAL_REPORT,JSON.stringify(report,null,2)+'\n')
  const failures=new Set(report.errors.map(e=>[e.width,e.height,e.dmi,...e.errors].join(' ')))
  console.log('sizes',screens.length,'checks',report.checks,'failed',report.errors.length)
  if(failures.size){console.error([...failures].join('\n'));process.exitCode=1}
  else console.log('PASS fixed pedal locations including brake and throttle hit tests')
}
test().catch(e=>{console.error(e);process.exitCode=1})
