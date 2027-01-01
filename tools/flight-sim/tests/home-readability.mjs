// Estimate local separation of the final two 0s from the hangar windows
// on the original, unmodified home-browser.mjs images. This is an image
// regression metric, not a WCAG evaluation or an isolated text render.
import {PNG} from 'playwright-core/lib/utilsBundle'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const linear=Array.from({length:256},(_,i)=>{
  const v=i/255
  return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
})
const q=(a,p)=>a[Math.floor(p*(a.length-1))]
function measure(image,[left,top,right,bottom],center){
  const {data,width}=image
  const values=[]
  // The interval is inside the corresponding digit's advance, and
  // includes the open counter, its strokes and their anti-aliased edges.
  for(let y=Math.ceil(top+(bottom-top)*.18);y<bottom-(bottom-top)*.18;y++)
    for(let x=Math.ceil(left+(right-left)*(center-.058));x<left+(right-left)*(center+.058);x++){
      const i=(width*y+x)*4
      values.push(.2126*linear[data[i]]+.7152*linear[data[i+1]]+.0722*linear[data[i+2]])
    }
  values.sort((a,b)=>a-b)
  assert.ok(values.length>70)
  return (q(values,.94)+.05)/(q(values,.25)+.05)
}

for(const dir of process.argv.slice(2)){
  const {homes}=JSON.parse(await readFile(join(dir,'home.json'),'utf8'))
  const frames=homes.filter(s=>s.picture.default380&&s.name.startsWith('airbus-'))
  const results=[]
  for(const frame of frames){
    const {name,viewport,entries}=frame
    const image=PNG.sync.read(await readFile(join(dir,name+'.png')))
    assert.deepEqual([image.width,image.height],viewport,name)
    const [box]=entries.find(e=>e.id==='typeName').lines
    const values=[.81,.94].map(c=>measure(image,box,c))
    console.log(name,...values.map(v=>v.toFixed(2)))
    results.push(...values)
  }
  console.log(dir,frames.length,Math.min(...results))
  assert.ok(results.length>=14)
  if(process.env.CHECK_HOME_TITLE==='1')assert.ok(Math.min(...results)>=4.5)
}
