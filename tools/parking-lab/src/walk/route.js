import {distance} from './space.js'

function clear(space,a,b){
  const steps=Math.ceil(distance(a,b)/.15)
  for(let i=1;i<=steps;i++){
    const t=i/steps
    if(!space.open(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false
  }
  return true
}

// Search only on an explicit request. The service promenade is wider
// and longer than a parking aisle, so use a coarser bounded grid there.
export function routeBack(space,start,door,tour=false){
  if(clear(space,start,door))return [door]
  const span=distance(start,door)
  if(!tour&&span>21)return null
  const step=tour?.563:.365,limit=tour?span+26:36,queue=[],seen=new Map()
  function offer(i,j,g,prev){
    const key=i*1024+j
    if(seen.has(key)&&seen.get(key).g<=g)return
    const p={i,j,x:start.x+i*step,z:start.z+j*step,g,prev}
    const h=distance(p,door)
    if(g+h>limit||prev&&!clear(space,prev,p))return
    p.score=g+h*1.17
    seen.set(key,p)
    let left=0,right=queue.length
    while(left<right){
      const mid=(left+right)>>1
      if(queue[mid].score>p.score)left=mid+1
      else right=mid
    }
    queue.splice(left,0,p)
  }
  offer(0,0,0,null)
  for(let n=0;queue.length&&n<(tour?4200:1250);n++){
    const p=queue.pop()
    if(p!==seen.get(p.i*1024+p.j))continue
    if(distance(p,door)<2&&clear(space,p,door)){
      const path=[door]
      for(let q=p;q.prev;q=q.prev)if(!clear(space,q.prev,path[0]))path.unshift(q)
      return path
    }
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(i||j)offer(p.i+i,p.j+j,p.g+step*Math.hypot(i,j),p)
    }
  }
  return null
}
