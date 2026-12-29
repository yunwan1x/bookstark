import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import {tool} from './dirs.mjs'
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.glb':'model/gltf-binary','.avif':'image/avif','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm','.m4a':'audio/mp4','.ogg':'audio/ogg','.mp3':'audio/mpeg'}
http.createServer((req,res)=>{
  let url
  try{url=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}
  catch{res.writeHead(400).end();return}
  const root=tool
  if(url==='/')url='/dist/'
  let file=path.resolve(root,'.'+(url.endsWith('/')?url+'index.html':url))
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.realpathSync(file).startsWith(fs.realpathSync(root)+path.sep)||!fs.statSync(file).isFile()){res.writeHead(404).end(); return}
  const {size}=fs.statSync(file)
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start=range?Number(range[1]):0,end=range?.[2]?Math.min(size-1,Number(range[2])):size-1
  if(end<start){res.writeHead(416).end();return}
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream')
  res.setHeader('Accept-Ranges','bytes')
  res.setHeader('Content-Length',end-start+1)
  res.setHeader('Cache-Control','no-store')
  if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
  res.writeHead(range?206:200)
  const stream=fs.createReadStream(file,{start,end})
  res.on('close',()=>stream.destroy())
  stream.pipe(res)
}).listen(Number(process.env.PORT||4196),'127.0.0.1',()=>console.log('Classroom http://127.0.0.1:4196'))
