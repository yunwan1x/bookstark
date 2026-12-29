// Corresponding 1440 × 960 screenshots and a portrait hint at 390 × 844.
// The threshold regions come from the original independent observations.
import {PNG} from 'pngjs'
import fs from 'node:fs'
import {reviews} from '../scripts/dirs.mjs'
import assert from 'node:assert/strict'
const base=reviews+'/13/independent/recheck/'
const read=file=>PNG.sync.read(fs.readFileSync(file+'.png'))
function points(image,rect,predicate){
  const [x0,y0,x1,y1]=rect,out=[]
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const k=(y*image.width+x)*4,d=image.data
    if(predicate(d[k],d[k+1],d[k+2]))out.push(y*4096+x)
  }
  return out
}
const white=(r,g,b)=>Math.min(r,g,b)>=165&&Math.max(r,g,b)-Math.min(r,g,b)<=29
function edge(image){
  // The thin plastic seam has a small glint at x809 (row 335).
  // Count the end of the last contiguous run of five bright pixels,
  // excluding isolated specular glints in the dark housing.
  return [290,305,320,335,350,365].map(y=>{
    const row=points(image,[715,y,813,y],(r,g,b)=>r>65&&g>62&&b>58)
    return row.findLast((x,j)=>j>=4&&x===row[j-4]+4)%4096
  })
}
function overlap(a,b,rect){
  const orig=points(a,rect,white),cur=new Set(points(b,rect,white))
  let best=0,delta
  for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++){
    const n=orig.filter(k=>cur.has(k+4096*j+i)).length
    if(n>best){best=n;delta=[i,j]}
  }
  return {count:cur.size,overlap:best/(orig.length+cur.size-best),delta}
}
for(const tag of process.argv.slice(2)){
  const dir=reviews+'/'+tag+'/'
  const a=read(dir+'right-159'),b=read(dir+'right-192'),c=read(dir+'right-264')
  assert.equal(a.width,1440)
  const ref=read(base+'back-192'),target=read(base+'back-264')
  const narrow=read(dir+'hint-390')
  const before=edge(ref),current=edge(b)
  const output={referenceEdge:before,renderedEdge:current,delta:current.map((x,j)=>x-before[j]),
    leakedWhite:points(a,[751,401,785,446],white).length,
    farInHint:points(narrow,[205,105,227,118],white).length,
    far:overlap(target,c,[553,215,672,262]),
    near:overlap(target,c,[640,295,722,365])}
  fs.writeFileSync(dir+'opening.json',JSON.stringify(output,null,2))
  console.log(tag,JSON.stringify(output))
  if(process.env.STRICT){
    assert.ok(output.leakedWhite===0&&output.farInHint>=32)
    assert.ok(output.delta.every(v=>Math.abs(v)<=3))
    for(const line of [output.far,output.near])assert.ok(line.delta.every(v=>Math.abs(v)<=2))
  }
}
