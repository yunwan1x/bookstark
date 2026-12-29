// A software diagram is available even when a model, a texture or WebGL
// cannot be loaded. It shares the motion and optics, never a rendered frame.
import {cars,local,inverse,tyres,clamp,rad} from '../model/vehicle.js'
import {mirror,mirrors} from '../model/optics.js'
import {lensProjection,lensPick} from './lens-pick.js'
import {bayGrid} from '../model/bay-layout.js'
import {viewOf,shotFor} from './cameras.js'
import {background} from './stage.js'

const TAU=2*Math.PI
const toColor=color=>'#'+color.toString(16).padStart(6,'0')
function body(o){
  const c=cars[o.car]
  return {x:o.x,z:o.z,w:c?.width??o.w,l:c?c.wb+c.front+c.rear:o.l,h:o.h??(c?1.22:3.6),
    color:o.color??(o.kind==='stop'?0x3a3938:(o.id.startsWith('pillar')||o.kind==='pier')?0xe4ac50:0xa1a3a6),yaw:o.yaw||0,car:c,id:o.id,pier:o.kind==='pier'}
}
function stripe(x,z){
  const g=bayGrid
  if(z<0){z=g.oppositeZ-z;x-=g.oppositeX}
  if(z<0||z>g.depth)return false
  const dx=Math.abs(x-(Math.floor(x/g.pitch)+.5)*g.pitch)
  return dx<(z<g.line?.513:g.line/2)
}
// Trace a pinhole ray onto the convex mirror using the same eye, centre,
// curvature and aperture as the 3D camera. Cache it in car coordinates.
function rayMap(id,opt,g){
  const work=document.createElement('canvas'),ctx=work.getContext('2d')
  const w=work.width=480,h=work.height=270
  const film=ctx.createImageData(w,h)
  const {project,cast}=lensProjection(id,opt,g,w,h)
  const table=new Float32Array(w*h*6)
  const pixels=[]
  for(let j=0;j<w*h;j++){
    const hit=cast((j%w+.5)/w,(Math.floor(j/w)+.5)/h)
    if(!hit)continue
    hit.p.toArray(table,j*6);hit.ray.toArray(table,j*6+3)
    pixels.push(j)
  }
  return {work,ctx,film,table,pixels,project,cast}
}
function mirrorScreen(m,f,boxes,car,ground){
  const {work,ctx,film,table:t,pixels}=m
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw)
  const scene=boxes.map(b=>{
    const [x,,z]=inverse(f,[b.x,0,b.z])
    const a=b.yaw-f.yaw
    return {...b,x,z,c:Math.cos(a),s:Math.sin(a)}
  })
  scene.push({x:0,z:(car.rear-car.wb-car.front)/2,w:car.width-.04,l:car.rear+car.wb+car.front-.08,h:.995,c:1,s:0,color:0x245774})
  for(const j of pixels){
    const a=j*6,x=t[a],y=t[a+1],z=t[a+2],u=t[a+3],v=t[a+4],w=t[a+5]
    let end=v<0?-y/v:100,ink=0x49565d,light=1
    if(end<60){
      const i=x+end*u,k=z+end*w
      const px=f.x+i*c-k*s,pz=f.z+i*s+k*c
      ink=ground(px,pz)?0xf8f7e7:0x788a90
    }
    for(let l=0;l<scene.length;l++){
      const b=scene[l]
      const ex=(x-b.x)*b.c+(z-b.z)*b.s,ez=(z-b.z)*b.c-(x-b.x)*b.s
      const dx=1/(u*b.c+w*b.s||1e-8),dz=1/(w*b.c-u*b.s||1e-8)
      const x1=(-b.w/2-ex)*dx,x2=(b.w/2-ex)*dx
      const z1=(-b.l/2-ez)*dz,z2=(b.l/2-ez)*dz
      const y1=-y/(v||1e-8),y2=(b.h-y)/(v||1e-8)
      const start=Math.max(0,Math.min(x1,x2),Math.min(z1,z2),Math.min(y1,y2))
      if(start>=end||start>Math.min(Math.max(x1,x2),Math.max(z1,z2),Math.max(y1,y2)))continue
      light=start===Math.min(y1,y2)?1.18:start===Math.min(x1,x2)?.75:.97
      ink=b.color
      const high=y+v*start
      if(b.car&&high>.77&&high<1.19&&light!==1.18)ink=0x283f4a
      if(b.id?.startsWith('pillar')&&high<.84&&Math.floor((high+ex*.38)*7)%2===0)ink=0x232b31
      if(b.pier){
        const k=ex+(u*b.c+w*b.s)*start
        ink=0xcaccc7
        if(high<1.015&&Math.abs(k)>.156){
          const y=high-.159-(Math.abs(k)-.201)*.491
          ink=Math.abs(y-.177*clamp(Math.round(y/.177),0,4))<.042?0xf0b336:0x272622
        }
      }
      end=start
    }
    film.data[j*4]=light*(ink>>16)
    film.data[j*4+1]=light*((ink>>8)&255)
    film.data[j*4+2]=light*(ink&255)
    film.data[j*4+3]=255
  }
  ctx.putImageData(film,0,0)
  return work
}
function rounded(ctx,x,z,w,l,r,color,outline){
  ctx.beginPath()
  if(ctx.roundRect)ctx.roundRect(x-w/2,z-l/2,w,l,r)
  else ctx.rect(x-w/2,z-l/2,w,l)
  ctx.fillStyle=color;ctx.fill()
  if(outline){ctx.lineWidth=.018;ctx.strokeStyle=outline;ctx.stroke()}
}
function paintCar(ctx,x,z,yaw,car,color,focus=false,cutaway=false){
  const w=car.width,l=car.rear+car.front+car.wb
  ctx.save()
  ctx.translate(x,z);ctx.rotate(yaw)
  if(cutaway)ctx.globalAlpha=.3
  rounded(ctx,0,.055,w+.11,l+.11,.36,'#0c171c66')
  rounded(ctx,0,0,w,l,.29,color,focus?'#a4f9ec':'#b1c2ca7d')
  rounded(ctx,0,-.048,w*.902,l*.639,.247,'#101d26')
  rounded(ctx,0,.06,w*.81,l*.404,.17,color)
  rounded(ctx,0,.05,w*.767,l*.375,.14,focus?'#50abe2':'#ffffff16')
  for(const sign of [-1,1]){
    if(focus&&car.id==='b17'){
      const left=sign<0
      rounded(ctx,sign*(left?.96585:.97433),-2.039+(car.wb+car.front-car.rear)/2,left?.236:.244,.216,.055,color)
    }else rounded(ctx,sign*(w*.5+.058),-.18*l,.232,.145,.051,color)
    rounded(ctx,sign*w*.28,-l*.5+.089,.414,.09,.032,'#c7edff')
    rounded(ctx,sign*w*.303,l*.5-.089,.356,.083,.023,'#ef836c')
  }
  ctx.restore()
}
function roads(ctx,grid){
  ctx.fillStyle='#d3dfd9'
  for(let i=-9;i<=9;i++)for(const side of [1,-1]){
    const x=grid.pitch*(i+.5)+(side===1?0:grid.oppositeX)
    const z=side===1?0:grid.oppositeZ
    ctx.fillRect(x-grid.line/2,z,grid.line,side*grid.depth)
    ctx.fillRect(x-.513,z,1.026,side*grid.line)
  }
}
function plan(ctx,course,f,opt,boxes,span,cx,cz,w,h){
  const car=course.car
  ctx.save()
  ctx.translate(w/2,h/2);ctx.scale(h/span,h/span);ctx.translate(-cx,-cz)
  ctx.fillStyle='#29383f';ctx.fillRect(-48,-24,96,48)
  if(course.diagram?.ground)course.diagram.ground(ctx,f)
  else roads(ctx,bayGrid)
  for(const box of boxes){
    const {x,z,yaw,w,l,color,car}=box
    if(car)paintCar(ctx,x,z,yaw,car,toColor(color))
    else{
      ctx.save();ctx.translate(x,z);ctx.rotate(yaw)
      rounded(ctx,0,0,w,l,.027,toColor(color),'#bcc5be')
      if(box.id.startsWith('stop.'))for(const dx of [-.19,0,.19])rounded(ctx,dx,0,.117,.097,.014,'#e5b257')
      if(box.id.startsWith('pillar')||box.pier)for(const dz of [-.18,.06])rounded(ctx,0,dz,w,.116,.007,'#131e26')
      ctx.restore()
    }
  }
  const [x,,z]=local(f,0,(car.rear-car.wb-car.front)/2)
  paintCar(ctx,x,z,f.yaw,car,'#207eb2',true,opt.cutaway)
  if(opt.cutaway||opt.detail)for(const [j,[x,,z]] of tyres(f,car).entries()){
    ctx.save();ctx.translate(x,z);ctx.rotate(f.yaw+(f.front[j]||0))
    rounded(ctx,0,0,car.tire,car.radius*2,.021,'#0e1821','#9bd4e9')
    ctx.restore()
  }
  ctx.restore()
}
function steering(ctx,f,car,w,h,pure){
  ctx.save()
  ctx.translate(w*.29,h*.5)
  ctx.scale(h*.329,h*.329)
  ctx.rotate(f.wheel*rad)
  ctx.beginPath();ctx.arc(0,0,1,0,TAU);ctx.strokeStyle='#718188';ctx.lineWidth=.172;ctx.stroke()
  for(const a of [0,Math.PI/2,Math.PI]){
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a),Math.sin(a))
    ctx.strokeStyle='#68767b';ctx.lineWidth=.145;ctx.stroke()
  }
  ctx.beginPath();ctx.arc(0,0,.4,0,TAU);ctx.fillStyle='#384a54';ctx.fill()
  rounded(ctx,0,-1,.1,.18,.014,'#fff3aa')
  ctx.restore()
  ctx.save()
  ctx.translate(w*.732,h*(pure?.5:.426))
  ctx.scale(h*.237,h*.237)
  rounded(ctx,0,0,car.tf,.107,.034,'#677a81')
  for(const j of [0,1]){
    const x=(j-.5)*car.tf,angle=f.front[j]
    ctx.save();ctx.translate(x,0);ctx.rotate(angle)
    rounded(ctx,0,0,.244,.731,.059,'#92d9ca')
    rounded(ctx,0,-.293,.244,.073,.012,'#f9f6e7')
    ctx.restore()
    if(pure)continue
    ctx.save();ctx.scale(.001,.001)
    ctx.textAlign='center';ctx.fillStyle='#9fe2da';ctx.font='137px sans-serif'
    ctx.fillText((j?'右':'左')+'前轮 '+Math.abs(angle/rad).toFixed(1)+'°',x*1000,783)
    ctx.restore()
  }
  ctx.restore()
}
export function diagram(canvas,initial,config){
  const ctx=canvas.getContext('2d',{alpha:false})
  let course,opt,glass,rays
  function configure(next,options={}){
    course=next;opt=options
    glass=Object.fromEntries(mirrors.map(key=>[key,mirror(key,options)]))
    rays={}
  }
  configure(initial,config)
  function size(w,h,ratio){
    const x=Math.max(2,Math.round(w*ratio)),y=Math.max(2,Math.round(h*ratio))
    if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
  }
  function draw(f,requested,settings={},index=0,n=1){
    const mode=requested==='film'?shotFor(f):requested
    const h=canvas.height,w=canvas.width/n
    const key=mirrors.includes(mode)||mode==='wheel'?mode:'top'
    const shot=viewOf(f,key,opt)
    const scene=[...course.obstacles(f),...(course.surroundings?.(f)??background(course))].filter(o=>!o.ghost)
    const boxes=scene.map(body)
    const point=typeof course.goal.point==='function'?course.goal.point(f):course.goal.point
    const detail=settings.detail
    let mark=null,project=()=>({x:.5,y:.5}),canPick=()=>false
    ctx.save()
    ctx.translate(index*w,0)
    ctx.fillStyle='#172229';ctx.fillRect(0,0,w,h)
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
    if(key==='top'){
      let cx=n>1?settings.centerX:shot.at.x,cz=shot.at.z
      let span=Math.max(shot.orthographic,(n>1?settings.width||8.3:shot.fitWidth||17.7)*h/w)
      if(n>1&&!shot.preserveZ)cz=5.51-span/2
      if(settings.solo){
        const u=detail?detail.from.map((v,i)=>(v+detail.to[i])/2):local(f,0,(course.car.rear-course.car.wb-course.car.front)/2)
        cx=u[0];cz=u[2]
        span=detail?clamp(1.57*detail.d+1.8,1.8,13.7):7.86
      }
      plan(ctx,course,f,settings,boxes,span,cx,cz,w,h)
      project=v=>{
        const x=.5+(v[0]-cx)*h/(span*w),y=.5+(v[2]-cz)/span
        return {x,y,visible:x>=0&&x<=1&&y>=0&&y<=1}
      }
      mark=project(point)
      const [x,,z]=inverse(f,point)
      if(Math.abs(x)<course.car.width/2&&z>-course.car.wb-course.car.front&&z<course.car.rear&&!settings.cutaway)mark.visible=false
    }else if(key==='wheel')steering(ctx,f,course.car,w,h,settings.pure||settings.angleStrip)
    else{
      const g=glass[key],m=rays[key]??=rayMap(key,opt,g)
      const surface=mirrorScreen(m,f,boxes,course.car,course.diagram?.line??stripe)
      ctx.drawImage(surface,0,0,w,h)
      ;({mark,canPick}=lensPick(course,f,g,m))
    }
    ctx.restore()
    return {shot,project,mark,canPick,diagram:shot.glass?'镜面示意':key==='wheel'?'转向示意':'平面解析'}
  }
  return {canvas,draw,configure,size,lens:k=>glass[k],diagram:true,dispose(){rays={}},busy:()=>false,submitted(){}}
}
