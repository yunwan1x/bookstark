import {atAxis,auxiliary,blend,join} from './highway-junction.js'
import {crown} from './highway-scenery-land.js'
import {sequence} from './highway-scenery-materials.js'

// Use the same swept road envelopes to cut slopes, exclude tall canopies,
// and site the piers under the upper decks. Distances are in local metres.
export function siteSurvey(design){
  const mountain=design.id==='mountain',stack=design.id==='stack'
  const path=[]
  for(let d=0;d<join;d+=5)path.push(atAxis(d,'loop',auxiliary,design))
  const fly=atAxis(0,'flyover')
  const cs=Math.cos(fly.yaw),sn=Math.sin(fly.yaw)
  function clearance(x,s,except){
    let free=except==='main'?Infinity:Math.abs(x+7.125)-18.5
    if(except!=='west')free=Math.min(free,Math.abs(s-design.bridge-7.125*design.dir)-18.5)
    if(stack&&except!=='flyover')free=Math.min(free,Math.abs(x*cs-(s+fly.z)*sn+7.125)-17.5)
    if(except!=='loop'&&s> -115&&s<design.bridge+225&&Math.abs(x)<680){
      let r2=Infinity
      for(const p of path){
        const dx=p.x-x,dz=p.z+s
        r2=Math.min(r2,dx*dx+dz*dz)
      }
      free=Math.min(free,Math.sqrt(r2)-4)
    }
    return free
  }
  function elevation(x,s,space){
    const ridge=Math.sin(x*.024+s*.017)+.6*Math.sin(s*.037-x*.046)+.35*Math.cos(x*.067+s*.046)
    const height=mountain?98+ridge*23:stack?15+ridge*6:36+ridge*14
    const run=Math.max(0,space-10)
    if(!mountain)return height*blend(run/190)-.49
    // Between converging cuts the ridge dies down to a wooded saddle.
    // Outside the valley, interrupt the rock face with drainage benches.
    const toe=blend(run/38)
    const channel=blend((s-42)/140)*blend((design.bridge+30-s)/100)*blend((x+22)/46)*blend((244-x)/106)
    const rise=run*(.69+.26*toe+.09*ridge)*(1-.65*channel)
    const floor=height*Math.tanh(rise/height)
    const bench=1.03*Math.sin(floor*.74)*blend(floor/7)*blend((52-floor)/12)
    return floor+bench-.49
  }
  function terrain({land,foliage},start,end){
    const random=sequence(55891+start)
    // Sample more densely in the cutting. A shared vertex grid also
    // smooths adjacent triangles on the wooded ridges.
    const xs=[]
    for(let x=-1500;x<=1500;x+=mountain&&Math.abs(x)<260?5:Math.abs(x)<460?10:20)xs.push(x)
    const cols=xs.length,step=mountain?5:10
    for(let s=start;s<=end;s+=step){
      for(let j=0;j<cols;j++){
        const x=xs[j],space=clearance(x,s)
        const y=elevation(x,s,space)
        const rock=mountain?blend((y-1)/8)*blend((50-y)/17)*(.71+.24*Math.sin(s*.143+x*.13)):0
        const shade=.77+.09*Math.sin(x*.057+s*.082)+.14*blend((space-2)/10)
        const i=land.vertex([x,y,-s],[shade*.98,shade,shade*.91],x/7.5,s/7.5)
        land.exposure.push(rock,y,2)
        if(j&&s>start)land.face(i-cols-1,i-cols,i,i-1)
      }
    }
    for(let i=0;i<(end-start)*8;i++){
      const s=start+random()*(end-start),x=(2*random()-1)*(i%4?335:805)
      const free=clearance(x,s)
      if(free<2)continue
      // Root each tree on the actual triangle, including steep shelf
      // transitions where the analytic height may be several metres off.
      let col=0
      while(xs[col+1]<x)col++
      const row=Math.floor((s-start)/step)
      const u=(x-xs[col])/(xs[col+1]-xs[col]),v=(s-start)/step-row
      const base=3*(row*cols+col)+1,k=base+cols*3
      const y=land.xyz[base]*(1-Math.max(u,v))+land.xyz[k+3]*Math.min(u,v)
        +land.xyz[u>v?base+3:k]*Math.abs(u-v)
      if(mountain&&y>1&&y<41&&random()>(Math.cos(y*.74)<-.38?.76:.19))continue
      const size=Math.min(free-.4,(mountain&&y>1&&y<41?2.1:3.5)+random()*8.2)
      const tint=.64+random()*.49
      const p=[x,y+.31*size,-s];p.base=y
      crown(foliage,p,size*.63,size,Math.floor(random()*6),random()*Math.PI,[tint*.92,tint,tint*.87],2)
      if(i%3===0&&free>8&&y<2){
        const q=[x+2,y+.94,-s+2];q.base=y
        crown(foliage,q,2.9,2.8,i%2?6:10,random()*Math.PI,[.73,.85,.63],2)
      }
    }
  }
  // Stagger the shrubs on the level shoulder. Keep sightlines across
  // the merge and the area at the foot of the guide signs clear.
  function verge({foliage},start,end){
    const random=sequence(39141+start)
    for(let d=start;d<end;d+=2.4){
      for(const side of [-1,1]){
        const x=(side<0?-25.4:12.4)+side*random()*5
        if(clearance(x,d)<.8||random()<.23)continue
        const size=.58+random()*1.64
        const p=[x,.32*size-.29,-d];p.base=-.49
        crown(foliage,p,size*.97,size,random()>.45?6:10,random()*Math.PI,[.86,.91,.78],2)
      }
    }
  }
  return {terrain,verge,clearance}
}
