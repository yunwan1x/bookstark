import {places} from '../sim/places.js'
import {wrapped,mercatorOrigin} from './earth-grid.js'

// A bounded moving window in Mercator space. Outside it the shader samples
// the equirectangular surface directly, including both polar caps.
export function mapWindow(fix,range){
  const p=mercatorOrigin(fix.lat,fix.lon)
  const radius=2**Math.ceil(Math.log2(Math.max(1800,range*1.52)))
  return {...p,radius}
}
export function patchPosition(center,fix){
  const p=mercatorOrigin(fix.lat,fix.lon)
  const scale=center.scale/(2*center.radius)
  return {x:.5+wrapped(p.u-center.u)*scale,y:.5+(center.v-p.v)*scale,scale:scale/p.scale}
}

// Fade only exposed edges. Never fade a join between adjacent tiles.
const masks=new WeakMap()
function feather(image,edges,col=0,row=0,size=image.width,height=size){
  let slots=masks.get(image)
  if(!slots)masks.set(image,slots=new Map())
  const key=edges+':'+col+':'+row
  if(slots.has(key))return slots.get(key)
  const sheet=document.createElement('canvas')
  const w=sheet.width=Math.min(1536,size),h=sheet.height=Math.round(w*height/size)
  const g=sheet.getContext('2d')
  g.drawImage(image,col,row,size,height,0,0,w,h)
  g.globalCompositeOperation='destination-in'
  for(const [bit,x,y,dx,dy] of [[1,0,0,w,0],[2,w,0,-w,0],[4,0,0,0,h],[8,0,h,0,-h]]){
    if(!(edges&bit))continue
    const gradient=g.createLinearGradient(x,y,x+.15*dx,y+.15*dy)
    gradient.addColorStop(0,'transparent')
    gradient.addColorStop(1,'white')
    g.fillStyle=gradient
    g.fillRect(0,0,w,h)
  }
  if(size===image.width)slots.clear()
  slots.set(key,sheet)
  return sheet
}
const cityMaps=places.map(({lat,lon})=>mercatorOrigin(lat,lon))
// Estimate horizontal ground resolution at the focus for the HUD. It is
// useful to keep zoom available for alignment even after detail runs out.
export function imageResolution(fix,tiles,field){
  const p=mercatorOrigin(fix.lat,fix.lon)
  let best=40030174/4096
  if(Math.abs(fix.lat)>=85)return best
  const covers=(u,v,w,h=w)=>Math.abs(wrapped(p.u-u))<w/2&&Math.abs(p.v-v)<h/2
  if(covers(418/512,223/512,4/512))best=p.scale/(512*256)
  for(const city of cityMaps){
    if(covers(city.u,city.v,1/1024))best=p.scale/(1024*512)
    if(covers(city.u,city.v,1/4096))best=p.scale/(4096*512)
  }
  if(field?.photo){
    const {col,row,cols,rows,zoom}=field.region,n=2**zoom
    if(covers((col+cols*.5)/n,(row+rows*.5)/n,cols/n,rows/n))best=Math.min(best,p.scale*cols/(n*field.photo.width))
  }
  for(const {x,y,z} of tiles){
    const n=2**z
    if(z>2&&covers((x+.5)/n,(y+.5)/n,1/n))best=Math.min(best,p.scale/(256*n))
  }
  return best
}

export function drawPatch(canvas,tiles,center,maps,field){
  const ctx=canvas.getContext('2d'),size=canvas.width
  const px=size*center.scale/(2*center.radius)
  ctx.clearRect(0,0,size,size)
  ctx.imageSmoothingQuality='high'
  const draw=(x,y,w,supply,h=w)=>{
    const dx=wrapped(x-center.u)*px+(size-w)/2
    const dy=(y-center.v)*px+(size-h)/2
    if(dx>=size||dy>=size||dx+w<=0||dy+h<=0)return
    const image=supply()
    const left=Math.max(0,dx),top=Math.max(0,dy),width=Math.min(size,dx+w)-left,height=Math.min(size,dy+h)-top
    const sx=image.width/w,sy=image.height/h
    ctx.drawImage(image,(left-dx)*sx,(top-dy)*sy,width*sx,height*sy,left-.5,top-.5,width+1,height+1)
  }
  const sorted=[...tiles].filter(t=>t.z>2).sort((a,b)=>a.z-b.z)
  const keys=new Set(sorted.map(t=>t.key))
  const paint=({x,y,z,image})=>{
    const n=2**z
    draw((x+.5)/n,(y+.5)/n,px/n,()=>{
      const edge=(i,j,k)=>keys.has(z+'/'+((i+n)%n)+'/'+j)?0:k
      const mask=edge(x-1,y,1)|edge(x+1,y,2)|edge(x,y-1,4)|edge(x,y+1,8)
      return mask?feather(image,mask):image
    })
  }
  for(const t of sorted)if(t.z<9)paint(t)
  draw(418/512,223/512,px/128,()=>feather(maps.delta,15))
  for(const t of sorted)if(t.z>=9&&t.z<=11)paint(t)
  for(const [i,p] of cityMaps.entries())draw(p.u,p.v,px/1024,()=>feather(maps.city,15,(i%3)*512,Math.floor(i/3)*512,512))
  if(field?.photo){
    const {col,row,cols,rows,zoom}=field.region,n=2**zoom
    draw((col+cols*.5)/n,(row+rows*.5)/n,px*cols/n,()=>feather(field.photo,15,0,0,field.photo.width,field.photo.height),px*rows/n)
  }
  for(const t of sorted)if(t.z===12)paint(t)
  for(const [i,p] of cityMaps.entries())draw(p.u,p.v,px/4096,()=>feather(maps.centre,15,(i%3)*512,Math.floor(i/3)*512,512))
  for(const t of sorted)if(t.z>=13)paint(t)
}

// Estimate local slope in metres with centred differences. DEM snapshots
// belong to the camera, never to the aircraft's collision sampler.
export function shadeRelief(canvas,tiles,center){
  const n=canvas.width,ctx=canvas.getContext('2d'),image=ctx.createImageData(n,n)
  const step=2*center.radius/n,d=step/center.scale
  const h=new Float32Array((n+2)*(n+2)),stride=n+2
  const source=tiles.snapshot()
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    h[j*stride+i]=source.sampleUV(center.u+(i-.5-n/2)*d,center.v+(j-.5-n/2)*d)
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(j+1)*stride+i+1
    const shade=128+100*Math.tanh((h[k+1]-h[k-1]+h[k+stride]-h[k-stride])/step)
    image.data[4*(j*n+i)+1]=shade
    image.data[4*(j*n+i)+3]=255
  }
  ctx.putImageData(image,0,0)
}
