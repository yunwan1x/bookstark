import {regions,rad} from '../sim/regions.js'
import {inverse,direct} from '../sim/globe.js'
import {approachFix} from '../sim/route.js'
import {tileXY} from '../render/geo-source.js'
import {openTiles} from '../render/geo-tiles.js'

const start=regions.hk,end=regions.tokyo
const leg=inverse(start.lat,start.lon,approachFix.lat,approachFix.lon)
const total=inverse(start.lat,start.lon,end.lat,end.lon).distance
const plan=Array.from({length:97},(_,i)=>direct(start.lat,start.lon,leg.bearing,leg.distance*i/96))
plan.push(end)
const amber='#ffbe45',cyan='#72dcff',ink='#081e31ed'
// Choose the world copy next to the previous point so a crossing of 180°
// neither expands the fitted bounds nor draws a line across the whole map.
const anchor=tileXY(0,(start.lon+end.lon)/2,0)[0]
function xy({lat,lon},ref=anchor){
  const [x,y]=tileXY(lat,lon,0)
  return [x+Math.round(ref-x),y]
}
const recorded=([,lon,lat],ref)=>xy({lat:lat/1e6,lon:lon/1e6},ref)
const planned=plan.map(p=>xy(p))
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))

export async function routeTiles(){
  const atlas=await openTiles(false)
  return {images:[...atlas.tiles].sort((a,b)=>a.z-b.z),dispose:()=>atlas.dispose()}
}
function line(c,vertices,color,width){
  c.strokeStyle=color;c.lineWidth=width
  c.beginPath()
  for(const v of vertices)c.lineTo(...v)
  c.stroke()
}
function box(c,x,y,w,h){
  c.fillStyle=ink;c.beginPath();c.roundRect(x,y,w,h,5);c.fill()
}

// Fit a north-up Mercator chart to the planned route or the actual log.
// Zoom toward the live aircraft while keeping a manual drag in map units.
export function routeMap(c,w,h,tiles,{flight,pts,zoom=1,manual}){
  const live=flight?.route?.lat!=null?flight.route:null
  let ref=anchor
  const track=pts?.map(p=>{
    const point=recorded(p,ref)
    ref=point[0]
    return point
  })
  const bounds=track||[xy(start),xy(end),...(live?[xy(live)]:[])]
  const x=bounds.map(p=>p[0]),y=bounds.map(p=>p[1])
  const left=Math.min(...x),right=Math.max(...x),top=Math.min(...y),bottom=Math.max(...y)
  // Preserve the first zoom step on the compact planning chart. Leave room
  // for the north rail, 6px airport rings, distance title and attribution.
  // Only the automatic framing changes. Dragging and wheel zoom still pin
  // the selected geographical point and live flights follow the aircraft.
  const compact=!live&&!pts&&!manual&&(w<540||h<240)
  const span=Math.max(w*.55,w-(pts?140:190))
  const fitWidth=compact?Math.min(span,Math.max(1,w-84)/1.6):span
  const fitHeight=Math.max(h*.55,h-124)
  const usable=compact?Math.min(fitHeight,Math.max(1,h-(h>=240&&w<320?134:44))/1.6):fitHeight
  const fit=manual?.fit??Math.min(fitWidth/Math.max(.003,right-left),usable/Math.max(.002,bottom-top))
  const scale=Math.max(1,zoom*fit),mid=[(left+right)/2,(top+bottom)/2]
  const focus=live?xy(live,manual?.centre[0]):mid
  const centre=manual?.centre||mid.map((d,i)=>focus[i]+(d-focus[i])/zoom)
  if(compact){
    const size=fit*Math.min(zoom,1.6)
    const dx=(w-size*(right-left))/2,dy=(h-size*(bottom-top))/2
    centre[0]+=Math.max(0,70-dx)/scale
    const minTop=h>=240&&w<320?104:12
    centre[1]-=clamp(0,minTop-dy,dy-30)/scale
  }
  const u=w/2-scale*centre[0],v=h/2-scale*centre[1]
  const pixel=([x,y])=>[x*scale+u,y*scale+v]
  c.fillStyle='#183d54';c.fillRect(0,0,w,h)
  c.imageSmoothingQuality='high';c.lineJoin=c.lineCap='round'
  for(const {image,x,y,z} of tiles?.images||[]){
    const size=scale/2**z,px=x*size+u,py=y*size+v
    if(py>=h||py+size<=0)continue
    for(let i=Math.floor((-px-size)/scale)+1;px+i*scale<w;i++)
      c.drawImage(image,px+i*scale,py,size+.5,size+.5)
  }
  c.fillStyle='#081a3048';c.fillRect(0,0,w,h)
  const interval=[.25,.5,1,2,5,10,15,30].find(n=>n*scale/360>=90)||30
  c.font='11px monospace';c.fillStyle='#d2e5eeaa';c.textAlign='left'
  for(let d=-180;d<180;d+=interval){
    const [x,y]=pixel(xy({lat:d,lon:d},centre[0]))
    if(x>=0&&x<w){
      line(c,[[x,0],[x,h]],'#daedff28',1)
      if(x>4&&x<w-(pts?380:260))c.fillText(Math.abs(d)+'°'+(d<0?'W':'E'),x+4,h-10)
    }
    if(Math.abs(d)<85&&y>=0&&y<h){
      line(c,[[0,y],[w,y]],'#daedff28',1)
      if(w>380&&y>60&&y<h-26)c.fillText(Math.abs(d)+'°'+(d<0?'S':'N'),6,y-5)
    }
  }
  const small=w<540||h<240
  if(!pts){
    const wrap=Math.round(centre[0]-anchor)
    const path=planned.map(([x,y])=>pixel([x+wrap,y]))
    line(c,path,'#00172ed4',6)
    line(c,path,cyan,2.8)
    if(live&&!live.joined){
      // Show the bearing to the approach fix alongside the planned track
      // once the two differ visibly at this zoom.
      const [px,py]=pixel(focus)
      const offCourse=path.slice(1).every(([x,y],i)=>{
        const dx=path[i][0]-x,dy=path[i][1]-y
        const t=clamp(((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy),0,1)
        return Math.hypot(px-x-t*dx,py-y-t*dy)>10
      })
      if(offCourse){
        const {distance,bearing}=inverse(live.lat,live.lon,approachFix.lat,approachFix.lon)
        const intercept=Array.from({length:65},(_,i)=>pixel(xy(direct(live.lat,live.lon,bearing,distance*i/64),focus[0])))
        // A go-around initially commands runway heading, not the fix.
        if(live.course==null||Math.cos((live.course-bearing)*rad)>.999){
          c.setLineDash([6,5]);line(c,intercept,amber,2);c.setLineDash([])
        }
      }
    }else if(!live){
      const [x,y]=path[48],[u,v]=path[49]
      c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x))
      line(c,[[-7,-5],[4,0],[-7,5]],ink,7)
      line(c,[[-7,-5],[4,0],[-7,5]],'white',3)
      c.restore()
    }
    const [x,y]=path.at(-2)
    if(scale>35000){
      c.strokeStyle=cyan;c.lineWidth=2;c.strokeRect(x-3,y-3,6,6)
    }
  }
  if(!pts&&(!live||h>170&&w>310)){
    const label=(live?'距羽田  ':'大圆距离  ')+Math.round((live?.remaining??total)/1852)+' NM'
    c.font='bold 13px sans-serif'
    box(c,14,16,c.measureText(label).width+24,32)
    c.fillStyle='white';c.fillText(label,26,37)
  }
  c.textAlign='center'
  for(const airport of [start,end]){
    const [x,y]=pixel(xy(airport,centre[0])),origin=airport===start
    if(x<0||y<0||x>w||y>h)continue
    const width=small?56:114
    const cy=clamp(y+(origin||y>(compact?101:54)?-34:34),18,h-32)
    const space=pts||cy>160?6:h<170?48:65
    const cx=clamp(x+(origin?-1:1)*(small?0:19),width/2+6,w-width/2-space)
    c.fillStyle=ink;c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fill()
    c.strokeStyle=cyan;c.lineWidth=2;c.stroke()
    box(c,cx-width/2,cy-14,width,28)
    c.fillStyle='white';c.font='bold 13px sans-serif'
    c.fillText(airport.airport+(small?'':origin?'  香港国际':'  东京羽田'),cx,cy+5)
  }
  if(live){
    const [x,y]=pixel(focus)
    c.save();c.translate(x,y);c.rotate((flight.region.bearing-90)*rad+flight.yaw)
    c.fillStyle=ink;c.beginPath();c.arc(0,0,18,0,Math.PI*2);c.fill()
    c.font='bold 30px sans-serif';c.fillStyle=amber;c.fillText('✈︎',0,10);c.restore()
  }
  if(live&&!pts){
    c.font='10px sans-serif';c.textAlign='right';c.fillStyle='#e1eef5'
    c.fillText(small?'© EOX · Copernicus 2016':'EOxCloudless © EOX · Copernicus 2016',w-8,h-8)
  }
  function position(p){
    const i=pts.findLastIndex(sample=>sample[0]<=p[0])
    return pixel(recorded(p,track[Math.max(0,i)][0]))
  }
  return {scale,fit,centre,route:track?.map(pixel),position,rotation:p=>(p[9]-90)*rad}
}
