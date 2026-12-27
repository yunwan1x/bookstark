import {riverX,riverWidth,tunnels} from './valley.js'
import {atJunction} from './districts.js'

const ink='#18383f',white='#fffef9',font='"Microsoft YaHei",system-ui,sans-serif'
const tone=r=>r.kind==='alley'?'#c76222':r.kind==='highway'||r.kind==='service'||r.kind==='toll'?'#087a61':r.district?'#578bb1':'#2769ba'
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const atlasCache=new WeakMap(),guideCache=new WeakMap()
const identity=p=>p
// Only the overview enlarges the urban blocks. All three views use the same
// surveyed vertices for roads, forks, water, vehicle and navigation lines.
export function guidePoint({x,z}){
  const mid=clamp((-z-2120)/910,0,1),north=clamp((-z-3030)/1370,0,1)
  const city=2100+(x+165)*(x< -165?1.35:2.85)
  const foot=x<1200?5750+(x-1200)*.81:x<2600?5750+(x-1200)*2.38:9082+(x-2600)*.58
  const ridge=5790+x*.801
  const h=z>=-1620?z*1.75:z>=-4400?-2835+(z+1620)*.68:z-325.4
  return {x:mid<1?city+(foot-city)*mid:foot+(ridge-foot)*north,z:h}
}
// Cache in survey metres. Panning, zooming and route changes never need a
// second, hand-drawn set of road bends or a new projection of vehicle poses.
function survey(net,project){
  const cache=project===identity?atlasCache:guideCache
  if(cache.has(net))return cache.get(net)
  const add=(path,x,z,move=false)=>{
    const p=project({x,z})
    path[move?'moveTo':'lineTo'](p.x,p.z)
  }
  const roads=[],plots=new Path2D(),blocks=new Path2D(),greens=new Path2D(),halls=new Path2D()
  const rect=(path,p,w,h)=>{
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
    for(const [i,u,v] of [[0,-w,-h],[1,w,-h],[2,w,h],[3,-w,h]]){
      add(path,p.x+u*c+v*s,p.z+u*s-v*c,!i)
    }
    path.closePath()
  }
  for(const r of net.roads){
    const path=new Path2D()
    for(const p of r.points)add(path,p.x,p.z)
    roads.push({r,path})
    if(!r.stretches||!['city','alley'].includes(r.kind)||r.id==='yard')continue
    // Place shaded blocks along each real frontage. Leave cross streets,
    // bridges and loading aprons open, even on the neighbourhood view.
    const rural=r.district==='rural',park=r.district==='park'||r.lot
    const narrow=r.kind==='alley',step=rural?57:narrow?13:23
    for(let s=28;s<r.length-22;s+=step){
      if(atJunction(r,s,step/2+4)||r.channel&&Math.abs(s-r.channel)<91||
        r.id==='bridge'&&(Math.abs(s-334)<155||Math.abs(s-788)<155))continue
      for(const side of [-1,1]){
        const edge=r.edge(s,side),grain=Math.sin(s*1.56+side*5+r.length)*.5+.5
        const space=park||rural||grain<.09
        const depth=(rural?34:narrow?6:11)*(1+grain*.46)
        rect(space?greens:blocks,r.pose(s,side*(edge+depth+5)),depth,step*(.36+.11*grain))
        if(rural||park||narrow||grain<.24)continue
        const p=r.pose(s,side*(edge+51))
        const other=net.nearest(p.x,p.z)
        if(other&&other.dist<32||Math.abs(p.x-riverX(p.z))<87)continue
        rect(plots,p,19+grain*4,step*.48)
      }
    }
    if(r.lot)for(const slot of net.bays)if(slot.road===r)rect(halls,slot,1.2,2.6)
  }
  for(const site of net.express.sites){
    if(site.toll)rect(halls,site.world(0,0),46,12)
    else if(!site.refuge){
      rect(halls,site.world(67,10),10,40)
      rect(halls,site.world(58,90),13,19)
      rect(halls,site.world(45,-39),7,23)
    }
  }
  if(net.pumps)rect(halls,net.pumps.world(57,92),12,14)
  rect(halls,net.get('garage').pose(23),11,23)
  const river=new Path2D()
  const width=z=>riverWidth(z)*(project===identity?1:1.6+1.4*clamp((-z-2170)/750,0,1))
  for(let j=-8800;j<=2600;j+=20)add(river,riverX(j)-width(j),j)
  for(let j=2600;j>=-8800;j-=20)add(river,riverX(j)+width(j),j)
  river.closePath()
  const contours=[]
  // Use fixed metre coordinates for the terrain so it stays still when zooming.
  for(const [x,z,w,d] of [[-1100,-5560,2840,831],[4620,-5500,2210,842],[-700,-3570,1320,375],
    [315,-7820,3510,748],[5010,-7780,2360,740],[7690,-2280,2780,1080],[-3620,-2470,2580,913],
    [-1290,-185,854,471],[3830,-674,775,580],[1480,-1220,399,249]]){
    for(let i=0;i<5;i++){
      const ring=new Path2D()
      for(let j=0;j<120;j++){
        const a=j*Math.PI/60
        const k=(1-i*.16)*(1+.07*Math.cos(3*a+x)+.064*Math.sin(7*a+.16*i)+.031*Math.sin(12*a+z))
        add(ring,x+w*(k*Math.cos(a)+.032*i),z+d*(k*Math.sin(a)+.12*Math.sin(3*a+i*.2)))
      }
      ring.closePath();contours.push(ring)
    }
  }
  const plan={roads,plots,blocks,greens,halls,river,contours}
  cache.set(net,plan)
  return plan
}
const fit=mode=>mode==='guide'?{x:6060,z:-3540,span:12760}:mode==='world'?{x:1990,z:-3340,span:12380}:{x:730,z:-937,span:4560}
const labels={base:'B2 · 026',shops:'老街车位',pickup:'滨河街',bus:'明珠路站',residence:'榆林新苑',arcade:'槐树胡同',mews:'槐树里',quay:'河西路',mallLot:'商场停车场'}
const cityOrder='base bridge school shops yard bus pickup alley south qing bin mallLot campus depot arcade quay parkLot residence outer forecourt gate mews homesLot mall'.split(' ')
const fullOrder='base service highway emergency qing far bin bridge outer'.split(' ')

export function routeAtlas(canvas,select){
  const c=canvas.getContext('2d'),pointers=new Map()
  let frame,view=fit('guide'),pins=[],drag=false,request=0
  function paint(){
    if(!frame)return
    const {net,pose,path,goal,stations}=frame
    const width=canvas.clientWidth||830,height=canvas.clientHeight||535
    const ratio=Math.min(2,Math.max(1.5,window.devicePixelRatio||1))
    const w=Math.round(width*ratio),h=Math.round(height*ratio)
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    c.setTransform(w/width,0,0,h/height,0,0)
    const guide=frame.mode==='guide',project=guide?guidePoint:identity
    const k=pixels(width,height),plan=survey(net,project)
    const x=p=>width/2+(project(p).x-view.x)*k,z=p=>height/2+(project(p).z-view.z)*k
    const broad=view.span>6800,small=width<530
    c.fillStyle=guide?'#f3f5ee':'#f0f1ea';c.fillRect(0,0,width,height)
    c.save();c.translate(width/2-view.x*k,height/2-view.z*k);c.scale(k,k)
    c.lineCap=c.lineJoin='round'
    const fill=(p,color)=>{c.fillStyle=color;c.fill(p)}
    const stroke=(p,color,w)=>{c.strokeStyle=color;c.lineWidth=w/k;c.stroke(p)}
    const ridge=new Path2D()
    ridge.moveTo(-18000,-19000)
    for(let i=-18000;i<=18000;i+=92)ridge.lineTo(i,(guide?-3480:-2050)+141*Math.cos(i/510)+75*Math.sin(i/160))
    ridge.lineTo(18000,-19000);ridge.closePath()
    fill(ridge,'#d7e8d2')
    for(const shape of plan.contours){
      fill(shape,'#97c79829');stroke(shape,'#86b78e60',.92)
    }
    if(guide){
      for(let j=-7090;j<-3680;j+=328)for(let i=0;i<12800;i+=390){
        const u=i+j%193,v=j+102*Math.sin(i/322)
        c.beginPath()
        for(const d of [0,45]){
          c.moveTo(u-32,v+d);c.lineTo(u,v-51+d);c.lineTo(u+32,v+d)
        }
        c.lineWidth=1.35/k;c.strokeStyle='#86b99b69';c.stroke()
      }
    }
    c.fillStyle='#dcebd4'
    for(const [a,b,w,h] of [[1860,-1520,370,866],[-1194,-1340,903,238]]){
      const p=project({x:a,z:b}),q=project({x:a+w,z:b+h})
      c.beginPath();c.roundRect(p.x,p.z,q.x-p.x,q.z-p.z,75);c.fill()
    }
    if(!broad||guide){
      for(const {r,path:p} of plan.roads){
        if(!r.stretches||!['alley','city'].includes(r.kind))continue
        const green=['park','rural','fuel'].includes(r.district)
        stroke(p,green?'#d8e8ce':'#e4e5db',k*(r.kind==='alley'?74:121)*(guide?2.55:1))
      }
      fill(plan.plots,'#d5d9d2')
    }
    fill(plan.greens,'#badab3');fill(plan.blocks,'#c5cfca');fill(plan.halls,'#90a8a6')
    stroke(plan.river,'#b7d9ae',Math.max(8,29*k));fill(plan.river,'#9cd6e3')
    const widthFor=r=>Math.max((r.district?3:r.kind==='alley'?4.4:r.kind==='highway'?6.5:5.3)*(small?.73:1),k*r.width)
    for(const {r,path:p} of plan.roads)stroke(p,white,widthFor(r)+3.5)
    for(const {r,path:p} of plan.roads){
      const col=tone(r)
      stroke(p,path?.length?col+'92':col,widthFor(r))
    }
    const line=(r,a,b)=>{
      const p=new Path2D(),v=project(r.pose(a)),u=project(r.pose(b))
      p.moveTo(v.x,v.z)
      for(const f of r.points)if(f.s>a&&f.s<b){const q=project(f);p.lineTo(q.x,q.z)}
      p.lineTo(u.x,u.z)
      return p
    }
    for(const [id,a,b] of tunnels){
      c.setLineDash([4/k,5/k]);stroke(line(net.get(id),a,b),white,2.5);c.setLineDash([])
    }
    if(path){
      for(const {road:r,a,b} of path)stroke(line(r,Math.min(a,b),Math.max(a,b)),white,widthFor(r)+3.8)
      for(const {road:r,a,b} of path)stroke(line(r,Math.min(a,b),Math.max(a,b)),tone(r),widthFor(r)+1.2)
    }
    const heading=p=>{
      if(!guide)return p.yaw
      const a=project(p),b=project({x:p.x+Math.sin(p.yaw),z:p.z-Math.cos(p.yaw)})
      return Math.atan2(b.x-a.x,a.z-b.z)
    }
    const arrow=(p,direction)=>{
      const a=project(p)
      c.save();c.translate(a.x,a.z);c.rotate(heading(p)+(direction<0?Math.PI:0))
      c.beginPath();c.moveTo(-2.2/k,2.9/k);c.lineTo(0,-2/k);c.lineTo(2.2/k,2.9/k)
      c.lineWidth=1.35/k;c.strokeStyle=white;c.stroke();c.restore()
    }
    for(const e of path||[])for(let d=47/k;d<e.length-23/k;d+=105/k)arrow(e.road.pose(e.a+e.sign*d),e.sign)
    if(!path)for(const {r} of plan.roads)if(r.oneWay)for(let d=34/k;d<r.length-15/k;d+=92/k)arrow(r.pose(d),1)
    c.restore()
    const label=(text,x,y,color,size,weight=600,halo=true)=>{
      c.font=weight+' '+size+'px '+font;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round'
      if(halo){c.lineWidth=3.5;c.strokeStyle='#fffffaf5';c.strokeText(text,x,y)}
      c.fillStyle=color;c.fillText(text,x,y)
    }
    const occupied=[[0,0,46,62],[0,height-45,120,height]]
    const collides=([l,t,r,b])=>l<2||r>width-2||t<2||b>height-2||occupied.some(([a,v,u,w])=>l<u&&r>a&&t<w&&b>v)
    function dot(a,b,r,col){c.beginPath();c.arc(a,b,r,0,2*Math.PI);c.fillStyle=col;c.fill()}
    // Keep the blue position arrow and exit names visible among clustered stops.
    occupied.push([x(pose)-10,z(pose)-12,x(pose)+10,z(pose)+12])
    const order=new Set([goal?.key,...stations.map(p=>p.key),...(guide?[...fullOrder,...cityOrder]:broad?fullOrder:cityOrder),...(view.span<2400?net.places.map(p=>p.key):[])])
    pins=[]
    for(const key of order){
      const p=goal?.key===key?goal:stations.find(o=>o.key===key)||net.places.find(o=>o.key===key)
      if(!p)continue
      const a=x(p),b=z(p)
      if(a<3||b<3||a>width-3||b>height-3)continue
      const name=labels[key]||p.label,size=small?11:13
      c.font='650 '+size+'px '+font
      const len=c.measureText(name).width+7
      const d=len/2+10
      const shifts=key==='base'?[[-d,0],[d,0],[0,18],[0,-18]]:[[0,-18],[d,0],[-d,0],[0,18],[d,-17],[-d,-17],[d,17],[-d,17]]
      const pin={p,a,b}
      pins.push(pin)
      const col=p===goal?'#d44316':tone(net.get(p.roadId))
      dot(a,b,p===goal?8:5,white);dot(a,b,p===goal?6:3,col)
      for(const [dx,dy] of shifts){
        const u=a+dx,v=b+dy,box=[u-len/2,v-10,u+len/2,v+10]
        if(collides(box))continue
        occupied.push(box)
        if(dx&&dy){c.strokeStyle=ink;c.lineWidth=1;c.beginPath();c.moveTo(a,b);c.lineTo(a+Math.sign(dx)*12,v);c.stroke()}
        label(name,u,v,goal===p?col:ink,size,650)
        pin.box=box;break
      }
    }
    const shields=broad?[[4500,-6655,'G3'],[-2800,-4560,'G3'],[2700,-4080,'G40']]:[]
    for(const [a,b,text] of shields){
      const u=x({x:a,z:b}),v=z({x:a,z:b}),w=text.length*4+7,box=[u-w-1,v-11,u+w+1,v+11]
      if(collides(box))continue
      occupied.push(box)
      c.beginPath();c.roundRect(u-w,v-10,2*w,20,5);c.fillStyle='#00624f';c.fill()
      c.lineWidth=1.6;c.strokeStyle=white;c.stroke()
      label(text,u,v+1,'white',12,730,false)
    }
    for(const [a,b,text] of broad?[[4860,-3990,'滨河出口'],[4350,-2800,'返程匝道'],[-1100,-5520,'北 岭 山 地'],[4330,-5760,'北岭隧道'],[-1020,-3590,'青岚谷地'],[3400,-1180,'滨河片区'],[1040,-1190,'长青商圈'],[-167,-1930,'长青大道']]:
      [[590,-1710,'长青大道'],[-896,-1210,'西郊产业园'],[1490,-1265,'滨河公园'],[1350,-511,'老 城'],[185,-245,'榆林新苑'],[640,-1290,'长青商圈']]){
      const u=x({x:a,z:b}),v=z({x:a,z:b}),w=text.length*7+6,box=[u-w,v-11,u+w,v+11]
      if(!collides(box)){occupied.push(box);label(text,u,v,'#55796b',small?11:14,500)}
    }
    c.save();c.translate(x(pose),z(pose));c.rotate(heading(pose))
    c.beginPath();c.moveTo(0,-13);c.lineTo(9,10);c.lineTo(0,6);c.lineTo(-9,10);c.closePath()
    c.strokeStyle=white;c.lineWidth=4;c.stroke();c.fillStyle='#142e57';c.fill();c.restore()
    label('北',25,18,ink,12)
    c.beginPath();c.moveTo(25,27);c.lineTo(18,46);c.lineTo(25,42);c.lineTo(32,46);c.closePath();c.fillStyle=ink;c.fill()
    if(guide){
      label('导览图 · 非等比例',66,height-23,'#536e67',12,550)
      return
    }
    const metre=[10,20,50,100,200,500,1000,2000,5000].find(v=>v*k>=40)||5000
    c.fillStyle=ink;c.fillRect(16,height-15,metre*k,2)
    label(metre>=1000?metre/1000+' 公里':metre+' 米',16+metre*k/2,height-25,ink,11)
  }
  const pixels=(w=canvas.clientWidth,h=canvas.clientHeight)=>Math.min(w/view.span,h/(view.span*.65))
  const redraw=()=>{if(!request)request=requestAnimationFrame(()=>{request=0;paint()})}
  const point=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  function zoom(factor,u=canvas.clientWidth/2,v=canvas.clientHeight/2){
    if(!frame||!canvas.clientWidth||!canvas.clientHeight)return
    if(u!==canvas.clientWidth/2||v!==canvas.clientHeight/2)view.follow=false
    const before=pixels()
    view.span=clamp(view.span/factor,155,15600)
    const delta=1/before-1/pixels()
    view.x+=(u-canvas.clientWidth/2)*delta;view.z+=(v-canvas.clientHeight/2)*delta
    redraw()
  }
  canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.25:.8,...point(e))}
  canvas.onpointerdown=e=>{
    if(!frame||e.button!==0||pointers.size>=2)return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,point(e));drag=pointers.size>1
  }
  canvas.onpointermove=e=>{
    const a=pointers.get(e.pointerId)
    if(!a)return
    const b=point(e),dx=b[0]-a[0],dy=b[1]-a[1]
    if(!drag&&Math.hypot(dx,dy)<4)return
    drag=true
    view.follow=false
    const other=[...pointers.values()].find(p=>p!==a)
    if(other){
      const distance=p=>Math.max(1,Math.hypot(other[0]-p[0],other[1]-p[1]))
      zoom(distance(b)/distance(a),(other[0]+a[0])/2,(other[1]+a[1])/2)
    }
    // Zoom anchors the old midpoint. One moving finger shifts the
    // midpoint by half its travel, measured at the new map scale.
    const scale=pixels()*(other?2:1)
    view.x=clamp(view.x-dx/scale,-3500,frame.mode==='guide'?12400:7640)
    view.z=clamp(view.z-dy/scale,-7550,250)
    pointers.set(e.pointerId,b)
    redraw()
  }
  canvas.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||drag)return
    const [x,y]=point(e)
    let pin,nearest=9
    for(const candidate of pins){
      const d=Math.hypot(candidate.a-x,candidate.b-y)
      if(d<nearest){pin=candidate;nearest=d}
    }
    pin??=pins.find(({box})=>box&&x>=box[0]&&y>=box[1]&&x<=box[2]&&y<=box[3])
    if(pin)select(pin.p,true)
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
  new ResizeObserver(()=>{if(frame&&canvas.clientWidth)redraw()}).observe(canvas)
  return {zoom,locate(){view={x:frame.pose.x,z:frame.pose.z,span:935,follow:true};redraw()},
    hide(){
      for(const id of pointers.keys())if(canvas.hasPointerCapture?.(id)!==false)canvas.releasePointerCapture(id)
      pointers.clear();drag=false
      if(request)cancelAnimationFrame(request)
      request=0;frame=null;pins=[]
    },
    show(net,pose,path,goal,mode,reset,stations=[]){
      if(!frame&&!reset&&mode==='world'&&view.follow){
        view.x=pose.x;view.z=pose.z
      }else if(reset||!frame||frame.mode!==mode||frame.net!==net)view=fit(mode)
      frame={net,pose,path,goal,mode,stations}
      if(canvas.clientWidth)paint()
    }}
}
