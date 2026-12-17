// Draw in CSS pixels after the actual scene camera has been updated.
// Labels are displaced for readability. Only the coloured anchor dots
// correspond to XYZ values used by the measurement model.
import {metric} from './measure-math.js'
import {colors} from './measure-ui.js'
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h))
export const distanceText=d=>d>=.99995?d.toFixed(2)+' m':d>0&&d<.00995?(d<.0005?'<1 mm':Math.round(d*1000)+' mm'):Number((d*100).toFixed(1))+' cm'
export const escapeText=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function overlay({layer,project,own,covered,selected,rows,draft,hover,mode,plan}){
 const W=layer.clientWidth,H=layer.clientHeight
 if(!W||!H)return
 const compact=W<600||H<470
 const badge=compact?24:32,fs=compact?13:17,r=compact?4.5:6
 let lines='',handles='',tags=''
 const occupied=[],endpoints=[],labels=[]
 function mark(p,color,handle=''){
   if(!p.visible)return
   endpoints.push(p)
   handles+=`<circle cx="${p.x}" cy="${p.y}" r="${r+2}" fill="#16232c" stroke="${color}" stroke-width="1.5"/><circle cx="${p.x}" cy="${p.y}" r="${r-1}" fill="${color}" stroke="#fff" stroke-width="1"/>${handle?`<circle data-handle="${handle}" cx="${p.x}" cy="${p.y}" r="12" fill="transparent"/>`:''}`
 }
 function line(a,b,color,dash=false){
   if(!a||!b||a.behind||b.behind)return
   lines+=`<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${color}" stroke-width="${dash?1.5:2.6}" ${dash?'stroke-dasharray="5 5"':''} />`
 }
 function label(...entry){labels.push(entry)}
 function placeLabel(x,y,text,color,id,anchor){
   const w=Math.min(W-10,Math.ceil(text.replace(/[^\x00-\xff]/g,'XX').length*fs*.58)+22)
   x=clamp(x,w/2+5,W-w/2-5)
   const low=compact?60:82,high=H-(compact?101:144)
   y=clamp(y,low,high)
   let position=null
   for(const shift of [0,-1,1,-2,2]){
     const cx=clamp(x+shift*(w*.65+12),w/2+5,W-w/2-5)
     for(const n of [0,-1,1,-2,2,-3,3,-4,4]){
       const cy=y+n*(badge+5)
       if(cy<low||cy>high)continue
       if(cx+w/2>W-(compact?48:68)&&Math.abs(cy-H/2)<(compact?74:90))continue
       if(occupied.some(o=>Math.abs(o.x-cx)<(o.w+w)/2+4&&Math.abs(o.y-cy)<badge+4))continue
       if(endpoints.some(o=>Math.abs(o.x-cx)<w/2+11&&Math.abs(o.y-cy)<badge/2+11))continue
       const cost=Math.hypot(cx-x,cy-y)
       if(!position||cost<position.cost)position={cx,cy,cost}
       break
     }
     if(position?.cost===0)break
   }
   // Dense groups remain listed in the sidebar. Never cover a handle.
   if(!position)return
   x=position.cx;y=position.cy
   if(anchor&&Math.hypot(anchor.x-x,anchor.y-y)>badge+8)line(anchor,{x,y},color,true)
   occupied.push({x,y,w})
   tags+=`<g transform="translate(${x} ${y})" ${id?`data-reading="${id}"`:'pointer-events="none"'}><rect x="${-w/2}" y="${-badge/2}" width="${w}" height="${badge}" stroke="${color}" fill="#101a20" fill-opacity=".95" rx="9"/><text fill="${color}" font-size="${fs}" font-weight="700" text-anchor="middle" y="${fs*.34}">${escapeText(text)}</text></g>`
 }
 const work=rows.filter(row=>!row.hidden&&row.id!==selected)
 const chosen=rows.find(row=>row.id===selected&&!row.hidden)
 if(chosen)work.push(chosen)
 if(draft.length)work.push({points:hover?[...draft,hover]:draft,mode,color:colors[mode]})
 for(const row of work){
   const {color,id,points}=row
   const ps=points.map(project)
   const pickable=id&&id===selected&&!draft.length&&row.mode!=='gap'&&!row.fixed
   const a=ps[0],b=ps.at(-1)
   if(!a||ps.some(p=>!p))continue
   const vertical=row.mode==='height'&&!plan
   for(let i=0;i<ps.length;i++){
     if(vertical&&i===1)continue
     const v=ps[i]
     mark(v,color,pickable&&(row.mode!=='height'||i===0)?String(i):'')
     if(i>0)line(ps[i-1],v,color,!id)
     if(row.mode==='gap'&&points[i].y>.03&&!plan)line(v,project({...points[i],y:0}),'#effffc',true)
   }
   if(ps.length<2||!ps.some(p=>p.visible))continue
   const middle=Math.floor(ps.length/2)
   const u=ps[middle-1],v=ps[middle]
   const mid=(u.visible&&v.visible)?{x:(u.x+v.x)/2,y:(u.y+v.y)/2}:ps.find(p=>p.visible)
   const dist=metric(points).distance
   let x=mid.x,y=mid.y-(row.mode==='gap'?badge+14:badge*.9)
   if(row.mode==='height'){
     if(row.fixed&&!plan){
       const bounds=own.filter(p=>p.kind==='corner').map(project).filter(p=>p.visible)
       const span=bounds.map(p=>p.x)
       x=clamp(a.x>W*.65?Math.max(a.x,...span)+28:Math.min(a.x,...span)-28,48,W-48)
     }else x+=(a.x>W/2?1:-1)*Math.min(108,W*.17)
     y=mid.y
     if(!plan){
       const top={x,y:a.y},floor={x,y:b.y}
       line(a,top,color,true);line(b,floor,color,true);line(top,floor,color);mark({...top,visible:a.visible},color);mark({...floor,visible:b.visible},color)
     }
   }
   label(x,y,(plan&&row.mode==='height'?'↑ ':'')+(covered(row)?'？':distanceText(dist)),color,id,vertical?null:mid)
 }
 if(hover){
   const p=project(hover)
   if(p?.visible){
     handles+=`<circle cx="${p.x}" cy="${p.y}" r="9" fill="none" stroke="#fff" stroke-width="2"/><circle cx="${p.x}" cy="${p.y}" r="3" fill="${colors[mode]}"/>`
     if(hover.kind||mode==='height')label(p.x,p.y+32,mode==='height'?covered(null)?'？':distanceText(hover.y):hover.label,colors[mode])
   }
 }
 for(const item of labels.reverse())placeLabel(...item)
 layer.innerHTML=`<g fill="none" class="mStrokes">${lines}</g>${tags}${handles}`
}
