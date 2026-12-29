import {PNG} from 'pngjs'
import assert from 'node:assert/strict'
import {reviews} from '../scripts/dirs.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const fields=[[463,474,164,177],[617,625,164,175],[430,444,164,177]]
const values={}
for(const dir of process.argv.slice(2)){
  const data=[]
  for(const i of [493,494,495]){
    const im=PNG.sync.read(readFileSync(reviews+'/'+dir+'/front-0'+i+'.png'))
    assert.equal(im.width,1440);assert.equal(im.height,960)
    const bands=fields.map(([x1,x2,y1,y2])=>{
      let bright=0,max=0,sum=0
      for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++){
        const red=im.data[(y*im.width+x)*4]
        if(red>=70)bright++
        max=Math.max(max,red);sum+=red
      }
      return {bright,max,mean:sum/((x2-x1+1)*(y2-y1+1))}
    })
    data.push({i,bands})
  }
  console.log(dir,data.map(d=>d.bands.map(b=>b.bright)))
  values[dir]=data
}
if(process.env.REPORT)writeFileSync(reviews+'/'+process.env.REPORT+'/column-flicker.json',JSON.stringify({fields,values},null,2))
if(process.env.STRICT)for(const [key,row] of Object.entries(values).slice(1)){
  for(const frame of row)for(const b of frame.bands)assert.equal(b.bright,0,key+' '+frame.i)
}
