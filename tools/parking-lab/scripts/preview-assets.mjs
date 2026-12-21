import {createHash,randomUUID} from 'node:crypto'
import {linkSync,lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'

const marker='<!-- parking-lab shared preview v3 -->'
const stat=path=>lstatSync(path,{throwIfNoEntry:false})

// Only publish complete files. Parallel previews can share an immutable asset,
// but a stale or damaged asset must never silently become the new baseline.
function atomic(path,data,commit){
  const temp=path+'.'+randomUUID()+'.tmp'
  writeFileSync(temp,data,{flag:'wx'})
  try{commit(temp,path)}
  finally{if(stat(temp))unlinkSync(temp)}
}

export function openPreview(args,dir=process.env.PARKING_PREVIEW_DIR||'.parking-preview-v3'){
  const [slot='current']=args
  if(args.length>1||!['previous','current'].includes(slot))
    throw Error('用法：node build.mjs --preview [previous|current]')
  const root=resolve(dir)
  if(basename(root)!=='.parking-preview-v3')throw Error('预览目录名须为 .parking-preview-v3')
  for(const path of [root,join(root,'assets')]){
    if(!stat(path)){
      if(realpathSync(resolve(path,'..'))!==resolve(path,'..'))throw Error('禁止预览目录链接')
      try{mkdirSync(path)}catch(e){if(e.code!=='EEXIST')throw e}
    }
    if(!stat(path).isDirectory()||realpathSync(path)!==path)throw Error('禁止预览目录链接')
  }
  const assets=new Map()
  function asset(format,data,metadata={}){
    const role=metadata.role||{webp:'texture',avif:'texture',bin:'vehicle-mesh',mp3:'city-coach',css:'stylesheet'}[format]
    if(!role)throw Error('预览资源角色缺失')

    if(!['webp','avif','bin','mp3','css','mjs'].includes(format))throw Error('异常预览资源类型')
    const digest=createHash('sha256').update(data).digest()
    const url='assets/'+digest.toString('hex')+'.'+format
    const path=join(root,url)
    if(!stat(path)){
      try{atomic(path,data,linkSync)}catch(e){if(e.code!=='EEXIST')throw e}
    }
    if(!stat(path).isFile()||!readFileSync(path).equals(data))throw Error('预览资源损坏：'+url)
    assets.set(url,{...metadata,path:url,bytes:data.length,role,sha256:digest.toString('hex')})
    return {url,integrity:'sha256-'+digest.toString('base64')}
  }
  function publish(html){
    const path=join(root,slot+'.html')
    const existing=stat(path)
    if(existing&&(!existing.isFile()||!readFileSync(path,'utf8').endsWith(marker)))
      throw Error('拒绝覆盖非预览文件：'+path)
    // BookStark's sandbox can have an opaque origin even on the same host.
    // Request bundled textures with CORS before decoding so canvas readback
    // and WebGL uploads remain available. The stylesheet also uses SRI.
    const content=html.replace(/<(img|link)\b[^>]*>/gi,tag=>{
      if(/\scrossorigin\b/i.test(tag))return tag
      const image=/^<img\b/i.test(tag)&&/\ssrc="assets\//.test(tag)
      const style=/\srel="stylesheet"/.test(tag)&&/\shref="assets\//.test(tag)
      return image||style?tag.replace(/^<\w+/,name=>name+' crossorigin="anonymous"'):tag
    })+marker
    const manifest=join(root,slot+'.manifest.json')
    // The companion inventory is separate from runtime; consumers verify the
    // entry SHA before using it, including if another build interrupted us.
    const entry={path:'index.html',bytes:Buffer.byteLength(content),sha256:createHash('sha256').update(content).digest('hex')}
    const data=JSON.stringify({schema:1,entry,preview_entry:slot+'.html',three_version:'0.185.1',assets:[...assets.values()].sort((a,b)=>a.path.localeCompare(b.path))},null,2)+'\n'
    const oldManifest=stat(manifest)
    if(oldManifest&&!oldManifest.isFile())throw Error('拒绝覆盖非预览清单：'+manifest)
    atomic(path,content,existing?renameSync:linkSync)
    atomic(manifest,data,oldManifest?renameSync:linkSync)
    console.log(path)
  }
  return {asset,publish}
}
