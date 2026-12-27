import {earthRadius as R} from '../sim/globe.js'
import {rad} from '../sim/regions.js'
import {tileXY} from './geo-source.js'

export const wrapped=x=>x-Math.round(x)
export function mercatorOrigin(lat,lon){
  const [u,v]=tileXY(lat,lon,0)
  return {lat,lon,u,v,scale:2*Math.PI*R*Math.max(.05,Math.cos(lat*rad))}
}

// The local airport mesh and the water overlay sit above the recessed
// globe. Collision queries use the higher of those surfaces and this one.
export function terrainBed(height,distance){
  const t=Math.min(1,Math.max(0,(distance-9000)/6000))
  return (height+65)*t*t*(3-2*t)-65
}
export function canUpdateTerrain(flight,previous,incoming){
  const {lat,lon}=flight.route
  const distance=Math.hypot(flight.x,flight.s-flight.region.threshold)
  if(distance<9000)return true
  const peak=Math.max(previous.sample(lat,lon),incoming.sample(lat,lon))
  return flight.h+flight.region.elevation>Math.max(0,terrainBed(peak,distance))+350
}

// Nonuniform sampling concentrates detail beneath the aircraft. Work on a
// sphere in double precision before sending local east, up and south to WebGL.
export function earthGrid(center,radius,near,n,source,airport,reuse){
  const count=(n+1)**2
  const fresh=!reuse||reuse.height.length!==count
  const grid=fresh?{positions:new Float32Array(count*3),height:new Float32Array(count),
    uv:new Float32Array(count*2),indices:new Uint16Array(n*n*6)}:reuse
  const {positions,height,uv,indices}=grid
  const c=Math.cos(center.lat*rad),s=Math.sin(center.lat*rad)
  const offset=i=>{
    const t=i*2/n-1
    return t*(near+(radius-near)*t*t)
  }
  const cols=Array.from({length:n+1},(_,i)=>{
    const x=offset(i),d=x/center.scale
    return {x,u:center.u+d,sin:Math.sin(d*2*Math.PI),cos:Math.cos(d*2*Math.PI),lon:360*wrapped(center.lon/360+d)}
  })
  for(let j=0,index=0;j<=n;j++){
    const z=offset(j)
    const v=center.v+z/center.scale
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*v)))/rad
    const cy=Math.cos(lat*rad),sy=Math.sin(lat*rad)
    for(let i=0;i<=n;i++){
      const col=cols[i],k=j*(n+1)+i
      let h=source.sampleUV?source.sampleUV(col.u,v):source.sample(lat,col.lon)
      if(airport){
        const dx=col.x-airport.x,dz=z-airport.z
        if(Math.abs(dx)<15000&&Math.abs(dz)<15000)h=terrainBed(h,Math.hypot(dx,dz))
      }
      const r=R+h
      positions[k*3]=r*cy*col.sin
      positions[k*3+1]=r*(s*sy+c*cy*col.cos)-R
      positions[k*3+2]=r*(s*cy*col.cos-c*sy)
      uv[k*2]=col.x
      uv[k*2+1]=-z
      height[k]=h
      if(fresh&&i<n&&j<n){
        const b=k+n+1
        indices[index++]=k;indices[index++]=b;indices[index++]=k+1
        indices[index++]=b;indices[index++]=b+1;indices[index++]=k+1
      }
    }
  }
  return grid
}

// Draw parents first so an incomplete child set never leaves black gaps.
export function paintTiles(canvas,tiles,center,radius){
  const ctx=canvas.getContext('2d',{alpha:false}),size=canvas.width
  const px=size*center.scale/(2*radius)
  ctx.fillStyle='#173753'
  ctx.fillRect(0,0,size,size)
  for(const {x,y,z,image} of [...tiles].sort((a,b)=>a.z-b.z)){
    const n=2**z,w=px/n,dy=(y/n-center.v)*px+size/2
    if(dy>=size||dy+w<=0)continue
    const dx=wrapped((x+.5)/n-center.u)*px+(size-w)/2
    if(dx>=size||dx+w<=0)continue
    ctx.drawImage(image,dx-.3,dy-.3,w+.6,w+.6)
  }
}
