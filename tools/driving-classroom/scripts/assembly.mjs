// Combine separately approved camera takes. Every selected frame comes
// from one rendered PNG. No retiming, image reprojection or optical flow.
import {isDeepStrictEqual} from 'node:util'
import path from 'node:path'
import {existsSync,readFileSync,linkSync,mkdirSync,statSync} from 'node:fs'
import {production,write} from './dirs.mjs'
import {fingerprint} from './integrity.mjs'
const [course,take,lo,hi,...inserts]=process.argv.slice(2)
const valid=s=>s&&/^[a-z][a-z0-9-]+$/.test(s)
if(!valid(course)||!valid(take)||+hi<+lo||!Number.isInteger(+hi)||!Number.isInteger(+lo)||+lo<0)
  throw Error('assembly.mjs course primary-take first last [take:first:last:key]')
const records={},sources={}
function load(id){
  if(!valid(id))throw Error('Invalid take')
  if(!records[id]){
    sources[id]=fingerprint(id)
    const item=JSON.parse(readFileSync(path.join(production,id,'frames.json')))
    if(item.course!==course)throw Error('Different course '+id)
    const base=records[course]
    if(base){
      for(const k of ['fps','car','events','glass','frames'])if(!isDeepStrictEqual(base[k],item[k]))throw Error('Different '+k+' in '+id)
      if(base.goal.id!==item.goal.id||!isDeepStrictEqual(base.goal.point,item.goal.point))throw Error('Different reflection target')
    }
    records[id]=item
  }
  return records[id]
}
const ref=load(course)
load(take)
const edits=inserts.map(s=>{
  const [src,a,b,key]=s.split(':')
  const rows=load(src).frames.slice(+a,+b+1)
  if(!Number.isInteger(+a)||!Number.isInteger(+b)||+b<+a||rows.length!==+b-+a+1||!rows.every(f=>f.shot===key))throw Error('Insert does not match the shot '+s)
  return {src,a:+a,b:+b,key}
})
const folder=path.join(production,take,'assembled-'+lo+'-'+hi)
const links=[],ranges=[]
for(let i=+lo;i<=+hi;i++){
  const xs=edits.filter(n=>n.a<=i&&n.b>=i)
  if(xs.length>1||!ref.frames[i])throw Error('Invalid splice at '+i)
  const src=xs[0]?.src||take,shot=ref.frames[i].shot
  if(ranges.at(-1)?.src===src&&ranges.at(-1)?.shot===shot)ranges.at(-1).end=i
  else ranges.push({src,shot,start:i,end:i})
  const name='film-'+String(i).padStart(4,'0')+'.png',file=path.join(production,src,'final',name)
  const dest=path.join(folder,name)
  if(!existsSync(file)||statSync(file).size<5000)throw Error('Missing original '+file)
  if(existsSync(dest)){
    if(statSync(dest).ino!==statSync(file).ino)throw Error('Refusing to replace a different frame: '+dest)
  }else links.push([file,dest])
}
mkdirSync(folder,{recursive:true})
for(const [src,dst] of links)linkSync(src,dst)
write(path.join(folder,'takes.json'),JSON.stringify({course,sources,ranges},null,2))
console.log(folder,links.length,'linked',ranges)
