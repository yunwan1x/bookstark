import {clamp,knots} from '../sim/aero.js'
import {pad,bayLine,remoteBays} from '../sim/remote-stands.js'
import {apronX,apronStart,apronEnd,standLine,countLinks,lane,linkAt,noseArmFor,nosePosition,routePoint,sideOf,stands} from '../sim/taxiways.js'
const manualScale=a=>[0,100,200,400,800,1600][a.system?.instruments?.range]

// This local chart uses the same metre coordinates as the ground controller.
// Keep the nose wheel at the fixed crosshair, including during pushback.
export function surfaceFrame(a){
  const [x,s]=nosePosition(a),cos=Math.cos(a.yaw),sin=Math.sin(a.yaw)
  const towing=!!a.ground.tug
  const roll=clamp((Math.hypot(a.vx,a.vs)*knots-25)/20,0,1)
  const scale=manualScale(a)?36/manualScale(a):towing?.42:.345-.14*roll*roll*(3-2*roll)
  const y=towing?-70:-25
  const point=(u,v)=>[scale*((u-x)*cos-(v-s)*sin),y-scale*((u-x)*sin+(v-s)*cos)]
  return {x,s,y,scale,point}
}

const white='#f4f8fd',ink='#060d16',sand='#fbd77c',cyan='#79daf9',routeColor='#ff6cfa'
export function drawSurface(c,a,text){
  const noseArm=noseArmFor(a)
  const r=a.region,g=a.ground,side=sideOf(r),n=countLinks(r),t=g.tug
  const {x,s,y,scale,point}=surfaceFrame(a)
  c.save()
  c.beginPath();c.rect(-101,-124,202,145);c.clip()
  c.fillStyle='#091823';c.fillRect(-103,-125,206,147)
  c.save()
  c.translate(0,y);c.scale(scale,scale);c.rotate(-a.yaw);c.translate(-x,s)
  function slab(left,low,w,h,color){
    c.fillStyle=color;c.fillRect(left,-low-h,w,h)
  }
  function path(pts,color,width){
    c.strokeStyle=color;c.lineWidth=width/scale
    c.beginPath()
    for(let i=0;i<pts.length;i++)c.lineTo(pts[i][0],-pts[i][1])
    c.stroke()
  }
  const airbus=a.model==='a380'
  const apron=airbus?'#344343':'#293746',pavement=airbus?'#49585d':'#394c5d',axis='#d3ae65'
  slab(side*154,apronStart,side*254,apronEnd-apronStart,apron)
  for(const sign of [-1,1]){
    slab(sign*99,45,sign*34,r.length-90,pavement)
    for(let i=0;i<n;i++){
      const v=linkAt(r,i,sign),end=sign===side?lane:116
      slab(0,v-16,sign*end,32,pavement)
      slab(0,v-1,sign*end,2,axis)
      if(scale>.12){
        // Short holding-position marks at each runway connector.
        for(const d of [0,5])slab(sign*(r.width/2+23+d),v-13,sign*2.4,26,sand)
      }
    }
    slab(sign*115,77,sign*2,r.length-154,axis)
  }
  slab(-side*pad.inner,pad.start,-side*(pad.outer-pad.inner),pad.end-pad.start,apron)
  for(const bay of remoteBays)path(bayLine(-side,bay),axis,Math.max(.6,2*scale))
  slab(side*154,59,side*39,r.length-118,pavement)
  slab(side*(lane-1),77,side*2,r.length-154,axis)
  for(const stand of stands){
    path(standLine(side,stand,a),axis,Math.max(.6,2*scale))
    slab(side*(apronX+noseArm),stand.s-10,side*3,20,sand)
  }
  slab(-r.width/2,0,r.width,r.length,'#6c8091')
  slab(2-r.width/2,0,r.width-4,r.length,'#172433')
  for(let v=r.threshold+16;v<r.length;v+=60)slab(-1.8,v,3.6,28,'#dae4eb')
  for(const v of [r.threshold,r.length-4])slab(-r.width/2,v,r.width,4,white)
  if(scale>.12){
    for(const side of [-1,1]){
      for(const x of [6,12,18,24]){
        slab(side*x,r.threshold+9,side*3,22,white)
        slab(side*x,r.length-31,side*3,22,white)
      }
      for(const d of [155,300,455])slab(side*13,r.threshold+d,side*(d===300?9:5),d===300?43:18,'#bee0e7')
    }
  }

  const guided=g.guide&&g.route&&!g.rejected
  if(t){
    const left=(t.total-t.travel)/t.step,pts=[[x,s]]
    for(let i=Math.floor(left);i>=0;i-=16)pts.push([t.side*t.path[i][0],t.path[i][1]])
    pts.push([t.side*t.path[0][0],t.path[0][1]])
    c.setLineDash([5/scale,3/scale]);path(pts,cyan,2.5)
  }else if(guided){
    const hit=routePoint(g.route,x,s)
    path([[hit.px,hit.ps],...g.route.slice(hit.i)],routeColor,2.8)
  }
  c.restore()

  // Upright labels are placed in screen space, away from the aircraft and
  // the two bottom readouts. Prioritise the current destination and exit.
  const boxes=[[0,y+9,14,20],[-75,12,27,10],[66,12,36,10]]
  const badge=(caption,[u,v],color,offset=0)=>{
    const w=caption.length*4.2+2
    v+=offset
    // At rollout scale, keep the adjacent pair of exit names outside the wings.
    if((caption[0]==='A'||caption[0]==='B')&&Math.abs(u)>=10&&Math.abs(u)<w+15&&Math.abs(v-y-9)<28)
      u=Math.sign(u)*(w+15)
    if(Math.abs(u)>100-w||v>13||v< -116||boxes.some(([bx,by,bw,bh])=>Math.abs(bx-u)<w+bw&&Math.abs(by-v)<bh+8))return
    boxes.push([u,v,w,8])
    c.fillStyle=ink;c.fillRect(u-w,v-7,w*2,14)
    text(caption,u,v+4.5,13,color)
  }
  for(const t of a.taxiTraffic||[]){
    if(t.h>3||t.phase==='departed')continue
    const [u,v]=point(t.x+23*Math.sin(t.turn),t.s+23*Math.cos(t.turn))
    if(Math.abs(u)>100||v>15||v< -122)continue
    const color=t.id===a.taxiConflict?'#ffac35':cyan
    c.save();c.translate(u,v);c.rotate(Math.PI+t.turn-a.yaw)
    c.beginPath();c.moveTo(0,-6);c.lineTo(4,4);c.lineTo(0,2);c.lineTo(-4,4);c.closePath()
    c.fillStyle=color;c.fill()
    if(t.speed>.1){
      c.fillRect(-.65,-6-Math.min(23,t.speed*scale*6),1.3,Math.min(23,t.speed*scale*6))
    }
    c.restore()
    badge(t.id,[u,v],color,v< -102?14:-13)
  }
  const label=stand=>badge(stand.id,point(side*(apronX+noseArm),stand.s),cyan,-10)
  for(const bay of remoteBays)badge(bay.id,point(-side*197,bay.s),cyan,-10)
  if(stands[g.stand])label(stands[g.stand])
  for(const stand of stands)if(stand!==stands[g.stand])label(stand)
  for(const sign of [side,-side])for(let i=0;i<n;i++)
    badge((sign===side?'A':'B')+(i+1),point(sign*80,linkAt(r,i,sign)),sand,-11)
  badge(r.runway,point(0,r.threshold+42),white)
  // Keep the symbol legible on the runway centreline.
  c.translate(0,y);c.lineJoin='round'
  c.beginPath()
  for(const [dx,dy] of [[0,-3],[2,0],[2,7],[13,13],[13,15],[2,12],[1,19],[5,22],[5,23],[0,22],[-5,23],[-5,22],[-1,19],[-2,12],[-13,15],[-13,13],[-2,7],[-2,0]])c.lineTo(dx,dy)
  c.closePath();c.strokeStyle=ink;c.lineWidth=2.5;c.stroke();c.fillStyle=white;c.fill()
  c.restore()

  c.fillStyle=ink;c.fillRect(-100,3,48,18)
  const bar=(manualScale(a)||100)*scale
  c.fillStyle=cyan;c.fillRect(-96,18,bar,1.5)
  for(const m of [0,.5,1])c.fillRect(-96+bar*m,16.5,1.2,3.2)
  text((manualScale(a)||100)+' M',-96,15,11,cyan,'left')
  const along=Math.cos(a.yaw)
  const remaining=Math.max(0,Math.round(along<0?s:r.length-s))+' M'
  const value=t?'TOW':guided?(g.afterLanding?'P'+(g.stand+1):r.runway):
    g.taxi||Math.abs(along)<.7||Math.abs(x)>r.width/2?'TAXI':remaining
  c.fillStyle=ink;c.fillRect(40,3,61,18)
  text(value,97,16,13,guided?routeColor:cyan,'right')
}
