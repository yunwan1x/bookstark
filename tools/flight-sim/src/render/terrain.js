import * as T from 'three'
import {terrainPatches} from './terrain-patches.js'
import { projection,chartRegion } from '../sim/regions.js'
import { clamp } from '../sim/aero.js'
import {cleanHeights,removeSpecks,terrainFaces} from './height-grid.js'
import coastHK from '../../assets/chart-hk.bin'
import coastJP from '../../assets/chart-tokyo.bin'
import hk from '../../assets/hk.bin'
import tokyo from '../../assets/tokyo.bin'

export function canvas(w,h) {
  const el = document.createElement('canvas')
  el.width=w
  el.height=h
  return el
}

function rasterReader(r,bin) {
  const data = new DataView(bin.buffer,bin.byteOffset,bin.length)
  let cursor=0
  return async function layer(scale,skip=false) {
    const width=r.cols/scale, height=r.rows/scale
    const atlas=skip?null:canvas(width*256,height*256)
    const ctx=atlas?.getContext('2d')
    const tiles=[]
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
      const length=data.getUint32(cursor,true)
      cursor+=4
      const part=bin.subarray(cursor,cursor+length)
      cursor+=length
      if(skip)continue
      tiles.push(createImageBitmap(new Blob([part]), {colorSpaceConversion:'none'}).then(tile=>{
        ctx.drawImage(tile,x*256,y*256)
        tile.close()
      }))
    }
    await Promise.all(tiles)
    return atlas
  }
}

const bytes=data=>typeof data==='function'?data():data

export async function readTiles(r,chart=false) {
  const layer=rasterReader(r,await bytes(r.id==='hk'?hk:tokyo))
  if(chart){
    // Both charts skip the elevation grid. Planning needs only the local
    // photo, while track playback also covers the surrounding coastline.
    await layer(r.demScale,true)
    if(chart==='plan')return {photo:await layer(1)}
    const wide=rasterReader(chartRegion(r),await bytes(r.id==='hk'?coastHK:coastJP))
    const [photo,overview]=await Promise.all([layer(1),wide(1)])
    return {photo,overview}
  }
  const dem=await layer(r.demScale)
  const {width,height}=dem
  const pixels=dem.getContext('2d').getImageData(0,0,width,height).data
  const grid=new Float32Array(width*height)
  for (let i=0;i<grid.length;i++) grid[i]=pixels[4*i]*256+pixels[4*i+1]+pixels[4*i+2]/256-32768
  cleanHeights(grid,width,height,r.id==='tokyo')
  return {grid,width,height,photo:await layer(1)}
}

// Low-lying reclaimed land and water are difficult to distinguish in the coarse
// height data. Use the matching image and the neighbouring cells to resolve small holes.
function coastline(grid,width,height,photo){
  const ctx=canvas(width,height).getContext('2d')
  ctx.drawImage(photo,0,0,width,height)
  const rgba=ctx.getImageData(0,0,width,height).data
  const land=new Uint8Array(grid.length)
  for(let i=0;i<grid.length;i++){
    const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2]
    const blue=g>r*1.13 && b>r*1.13 && r<125
    land[i]=+(grid[i]>8||(!blue&&grid[i]>=.55))
  }
  const clean=land.slice()
  for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
    const k=j*width+i
    if(grid[k]>15)continue
    let n=0
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)n+=land[k+a+b*width]
    // A signed transition keeps the water crossing between samples. Reject
    // small detached flecks of reclaimed ground without eroding taller islands.
    if(n<5&&grid[k]<8)clean[k]=0
  }
  land.set(clean)
  removeSpecks(land,grid,width,height)
  for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
    const k=j*width+i
    if(grid[k]>15)continue
    const n=4*land[k]+2*(land[k-1]+land[k+1]+land[k-width]+land[k+width])
      +land[k-width-1]+land[k-width+1]+land[k+width-1]+land[k+width+1]
    const shore=(n-7.6)*.86
    grid[k]=n>=12?Math.max(4.4,grid[k]):grid[k]>8?grid[k]:shore
  }
}

export async function geography(region) {
  const {grid,width,height,photo}=await readTiles(region)
  if(region.id==='hk')coastline(grid,width,height,photo)
  const proj=projection(region)
  function at(u,v) {
    const x=clamp(u*width-.5,0,width-1.001), y=clamp(v*height-.5,0,height-1.001)
    const ix=Math.floor(x), iy=Math.floor(y)
    const d=iy*width+ix, k=x-ix, l=y-iy
    return Math.max(region.id==='hk'?-7:0, (grid[d]*(1-k)+grid[d+1]*k)*(1-l) + (grid[d+width]*(1-k)+grid[d+width+1]*k)*l)
  }
  function surface(x,s) {
    const [u,v]=proj.uv(x,s)
    if (u<0||v<0||u>1||v>1) return -region.elevation
    // Airport and level runway are a separate mesh over the DEM.
    const lateral=x*(region.id==='hk'?-1:1)
    const ramp=clamp(Math.max(lateral-1030,-lateral-280,-s-220,s-region.length-220)/290,0,1)
    // Fade the limits of the regional DEM into the open sea with an irregular coastline.
    const edge=Math.min(u,v,1-u,1-v)
    const mix=clamp((edge-.029+.019*Math.sin(x*.0015)*Math.cos(s*.003))/.085,0,1)
    const h=((at(u,v)+45)*mix*mix*(3-2*mix)-45-region.elevation)*ramp-.35
    // The DEM resolves neither the inlet nor the vertical face of the reclaimed
    // apron at 34L. Lower the coarse mesh under the separate quay and lights.
    if(region.id==='tokyo'){
      const inlet=Math.min(x+1060-.29*s,1760-x-.31*s,850-s,5100+s)
      const water=clamp(inlet/310,0,1)
      return h+(-region.elevation-5-h)*water
    }
    return h
  }
  const resolution=region.id==='hk'?.69:.625
  const cols=Math.round(width*resolution),rows=Math.round(height*resolution)
  const pos=[],uv=[],colors=[]
  function sample(u,v){
    const {x,s}=proj.local(u,v)
    const h=surface(x,s)
    const water=region.id==='hk'?0:clamp((1.2-h-region.elevation)/1.6,0,1)
    pos.push(x,h-1.8*water,-s)
    // Sample surrounding ridges once, not per frame. Darken enclosed
    // valleys while keeping exposed crests in the light.
    const ix=clamp(Math.floor(u*width),5,width-6),iy=clamp(Math.floor(v*height),5,height-6)
    const k=iy*width+ix,dx=5,dy=5*width
    const bend=4*grid[k]-grid[k+dx]-grid[k-dx]-grid[k+dy]-grid[k-dy]
    const occlusion=clamp(bend*.00086,-.28,.16)*clamp(h*.012,0,1)
    const shade=.96+occlusion+.079*Math.sin(.0012*x+.91*Math.sin(s*.002))*Math.cos(.0014*s)
    colors.push(shade*1.05,shade*1.045,shade*1.015)
    uv.push(u,1-v)
    return pos.length/3-1
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    // Concentrate samples around the harbour and coastal districts.
    const u=i/cols+.078*(1-Math.cos(2*Math.PI*i/cols))
    const v=j/rows+.064*Math.sin(2*Math.PI*j/rows+.4)-.064*Math.sin(.4)
    sample(u,v)
  }
  const faces=terrainFaces(cols,rows,i=>pos[3*i+1]>-region.elevation,
    (a,b)=>sample((uv[2*a]+uv[2*b])/2,1-(uv[2*a+1]+uv[2*b+1])/2))
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const image=new T.CanvasTexture(photo)
  image.colorSpace=T.SRGBColorSpace
  image.anisotropy=4
  const ground=new T.Mesh(geo,new T.MeshLambertMaterial({map:image,vertexColors:true}))
  ground.receiveShadow=true
  function floor(x,s){
    if(region.id==='tokyo'&&x>=-256&&x<=972&&s>=-138&&s<=region.length+90)return -.35
    return Math.max(-region.elevation,surface(x,s))
  }
  ground.userData.landHeight=floor
  return {ground,surface:floor,proj,photo}
}

// Shoreline generation needs the complete index in its original order.
// Split only after the shore and the shared material have been set up.
export function partitionGround(ground){
  const {geometry:geo,material}=ground
  // Shade the DEM after the opaque airport, but before the ocean.
  ground.renderOrder=.5
  for(const {indices,min,max} of terrainPatches(geo.attributes.position.array,geo.index.array)){
    const piece=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(geo.attributes))piece.setAttribute(name,attribute)
    piece.setIndex(indices)
    piece.boundingBox=new T.Box3(new T.Vector3(...min),new T.Vector3(...max))
    piece.boundingSphere=piece.boundingBox.getBoundingSphere(new T.Sphere())
    if(ground.geometry===geo)ground.geometry=piece
    else{
      const patch=new T.Mesh(piece,material)
      patch.renderOrder=ground.renderOrder
      patch.receiveShadow=true
      ground.add(patch)
    }
  }
}
