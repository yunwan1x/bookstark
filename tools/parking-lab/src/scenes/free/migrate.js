import {survey520} from './legacy-survey.js'
const {abs,hypot,atan2}=Math
// Old saves stored a world pose, with no road or lane. Resolve the old
// elevation first so overlapping ramps don't turn into a motorway start.
export function from520(net,p){
  const {x,z,y,yaw}=p
  if(![x,z,y,yaw].every(Number.isFinite))return null
  if(x>=-25&&x<=130&&abs(z)<12&&y<=.5)return p
  for(const site of net.express.sites){
    if(site.toll){
      const q=site.local(p)
      if(abs(q.s)<(q.s*(site.entry?1:-1)>0?304:410)&&abs(q.l)<86)return p
    }else{
      const east=!site.refuge
      const s=east?x-1875:z+8155,l=east?z+10847.6:4947.6-x
      if(abs(s)<=425&&l>=-12&&l<=96&&abs(y)<1){
        return {...site.world(l,s),yaw:yaw+site.base.yaw-(east?Math.PI/2:Math.PI)}
      }
    }
  }
  let best=Infinity,match
  for(const [id,points] of Object.entries(survey520)){
    let distance=0
    for(let j=1;j<points.length;j++){
      const [a,b,c]=points[j-1],[u,v,w]=points[j],dx=u-a,dz=v-b,d=hypot(dx,dz)
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(d*d)))
      const h=c+t*(w-c),l=x-a-dx*t,r=z-b-dz*t
      const diff=l*l+r*r+36*(h-y)**2
      if(diff<best&&abs(y-h)<1.3&&hypot(l,r)<=net.get(id).width/2+4){
        best=diff
        match={id,s:distance+d*t,offset:(r*dx-l*dz)/d,rotation:yaw-atan2(dx,-dz)}
      }
      distance+=d
    }
    if(match?.id===id)match.length=distance
  }
  if(!match)return null
  const {id,s,length,rotation}=match,r=net.get(id)
  const anchored=['school','river','bridge','shops','hutong','old'].includes(id)
  const station=anchored?Math.min(s,r.length-5):id==='avenue'?r.length-length+s:r.length*s/length
  let offset=match.offset
  if(r.edge&&['alley','city'].includes(r.kind)&&abs(offset)>r.edge(station,Math.sign(offset))-1)
    offset=Math.sign(offset)*r.width*.25
  const q=r.pose(station,offset)
  return {...q,yaw:q.yaw+rotation}
}
