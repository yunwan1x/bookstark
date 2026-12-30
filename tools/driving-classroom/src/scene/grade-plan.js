import {eyeAt} from '../model/optics.js'
import {grazingSlope} from '../model/cowl.js'

// Diagram fallback for a pitched car. Reflections enter in vehicle space.
// The barrier, apron and concrete wall belong to the world, not the car.
export function rampMirror({edge,crest,indicator},f){
  const a=Math.cos(f.pitch),b=Math.sin(f.pitch)
  const [,py,pz]=indicator
  return (x,y,z,u,v,w,out)=>{
    const sy=f.y+a*y-b*z,sz=f.z+b*y+a*z
    const dy=a*v-b*w,dz=b*v+a*w
    const d=((u<0?-edge:edge)-x)/u
    let limit=48,color=0x53616b
    if(d>0&&d<limit){
      const h=sy+d*dy,k=sz+d*dz
      const rise=h-crest.height(k)
      if(k>=-6&&h<=Math.max(1.026,crest.height(k)+1.08)){
        limit=d;color=rise>.613&&rise<.765?0x526866:rise<.15?0x777472:0x9aa1a3
        if(u>0&&Math.abs(k-pz)<.344&&Math.abs(h-py)<.162){
          const dist=k-pz+.282-.147*(1-Math.abs(h-py)/.159)
          color=(dist>=0&&dist<.154||dist>=.316&&dist<.47)?0xffcc28:0x202527
        }
      }
    }
    const floor=crest.height
    if(sy+limit*dy<=floor(sz+limit*dz)){
      let lo=0,hi=limit
      for(let n=0;n<12;n++){
        const t=(lo+hi)/2
        if(sy+t*dy<=floor(sz+t*dz))hi=t
        else lo=t
      }
      limit=hi
      const px=Math.abs(x+hi*u),k=sz+hi*dz
      color=px>edge-.254&&px<edge-.175?0xe4b63c:k>0?0x6a7278:0x868d91
    }
    out.limit=limit
    out.color=color
  }
}

export function profile(ctx,f,record,opt,width,height){
  const {car:c,diagram:{crest}}=record
  const s=Math.min(height/4.38,width/8.25),base=f.z-1.21
  const project=p=>{
    const x=.5+(p[2]-base)*s/width,y=.61-(p[1]-f.y)*s/height
    return {x,y,visible:x>=0&&x<=1&&y>=0&&y<=1}
  }
  ctx.save()
  ctx.translate(width/2-s*base,height*.61+s*f.y)
  ctx.scale(s,-s)
  ctx.fillStyle='#344248';ctx.fillRect(-60,-32,120,64)
  ctx.beginPath()
  for(let j=-200;j<=280;j++)ctx.lineTo(j*.125,crest.height(j*.125))
  ctx.lineTo(35,-32);ctx.lineTo(-25,-32);ctx.closePath()
  ctx.fillStyle='#1b252b';ctx.fill()
  ctx.lineWidth=.039;ctx.strokeStyle='#d6cdb6';ctx.stroke()
  ctx.save()
  ctx.translate(f.z,f.y);ctx.rotate(-f.pitch)
  ctx.fillStyle='#366e90';ctx.strokeStyle='#7cbbd8';ctx.lineWidth=.02
  ctx.beginPath()
  const front=-c.wb-c.front
  ctx.moveTo(front,.22);ctx.lineTo(front,.61)
  ctx.quadraticCurveTo(-3.4,.916,-2.507,.996)
  ctx.lineTo(-1.766,1.455);ctx.lineTo(-.376,1.46)
  ctx.lineTo(.38,1.015);ctx.lineTo(c.rear,.926)
  ctx.lineTo(c.rear,.277);ctx.lineTo(.141,.137);ctx.closePath();ctx.fill();ctx.stroke()
  ctx.fillStyle='#182932'
  ctx.beginPath();ctx.moveTo(-2.362,1.008);ctx.lineTo(-1.748,1.387);ctx.lineTo(-.407,1.393)
  ctx.lineTo(.26,1.008);ctx.fill()
  for(const z of [-c.wb,0]){
    for(const [r,color] of [[c.radius,'#0c1014'],[.19,'#a5b0b9'],[.087,'#394249']]){
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(z,c.radius,r,0,Math.PI*2);ctx.fill()
    }
  }
  const eye=eyeAt(opt).toArray()
  ctx.fillStyle='#ffd277';ctx.beginPath();ctx.arc(eye[2],eye[1],.04,0,Math.PI*2);ctx.fill()
  ctx.strokeStyle='#ffd277';ctx.lineWidth=.016;ctx.setLineDash([.069,.042]);ctx.beginPath()
  ctx.moveTo(eye[2],eye[1]);ctx.lineTo(eye[2]-10,eye[1]-grazingSlope(eye)*10);ctx.stroke()
  ctx.restore()
  ctx.restore()
  return project
}
