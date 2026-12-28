// Recompose the two round gauges and the warm daylight theme at the
// physical screens. Display only simulation state. Range, fuel and battery
// are deliberately absent since this trainer has no powertrain model.
import {litSignals,LEFT,RIGHT} from './turn-indicators.js'
import {blocked,drivingPace} from './drive-status.js'
function label(c,str,x,y,px,color='#203644',weight=500){
  c.font=weight+' '+px+'px Arial,"Noto Sans CJK SC",sans-serif'
  c.fillStyle=color;c.textAlign='center';c.fillText(str,x,y)
}
function rect(c,x,y,w,h,r,col){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill()
}
function wash(c,x,y,w,h,top,bottom){
  const a=c.createLinearGradient(x,y,x,y+h)
  a.addColorStop(0,top);a.addColorStop(1,bottom);c.fillStyle=a;c.fillRect(x,y,w,h)
}
const color='#155454',muted='#244357',ink='#071c29'

function gearLabel(gear){
  return gear==='P'?'驻车':gear==='N'?'空挡':null
}

// A wheel-side estimate, not engine or battery telemetry. Use the 1890 kg
// curb mass and nominal dry-road Crr, CdA and air density. A negative value
// is retarding work at the tyres. It does not imply battery regeneration.
export function dmiRoadPower(s){
  const v=Math.abs(s.v)
  if(!v)return 0
  const effort=s.highway?.ego?.driveAcceleration??s.driveAcceleration
  if(!Number.isFinite(effort))return null
  const rolling=.0105*9.80665*1890
  const aero=.5*1.225*.60*v*v
  return Math.round(v*(1890*effort+rolling+aero)/1000)||0
}

// Paint the opaque face once at the panel's native size. The arcs that
// move with speed and power stay behind their tick marks on every draw.
function dialArc(c,x,r,tone,width,end=2.21*Math.PI){
  c.beginPath();c.arc(x,169,r,.79*Math.PI,end)
  c.lineWidth=width;c.strokeStyle=tone;c.stroke()
}
export function dmiFace(c){
  wash(c,0,0,900,338,'#bfd4de','#dee4e4')
  const halo=c.createRadialGradient(448,318,12,448,306,411)
  halo.addColorStop(0,'#92c7d451');halo.addColorStop(1,'#ffe7cf18')
  c.fillStyle=halo;c.fillRect(0,0,900,338)
  for(const x of [160,740]){
    dialArc(c,x,107,'#b9d1d53d',24)
    dialArc(c,x,120,'#fffdf4',2.6)
    dialArc(c,x,102,'#a3c9cc',1.6)
  }
}
export function dmiCluster(c,s,speed,info,face){
  if(face)c.drawImage(face,0,0)
  else dmiFace(c)
  const power=dmiRoadPower(s)
  for(const x of [160,740]){
    if(x<450&&power)dialArc(c,x,113,power<0?'#198a78':'#447eaf',7,Math.PI*(.79+1.42*Math.min(1,Math.abs(power)/150)))
    if(x>450)dialArc(c,x,113,'#3b9fa4',7,Math.PI*(.79+1.42*Math.min(1,+speed/180)))
    for(let j=0;j<=30;j++){
      const a=Math.PI*(.79+1.42*j/30),dx=Math.cos(a),dy=Math.sin(a)
      c.beginPath()
      c.moveTo(x+dx*116,169+dy*116)
      const end=j%5?113:108
      c.lineTo(x+dx*end,169+dy*end)
      c.strokeStyle=j%5?'#a1bcca':'#6a999f';c.lineWidth=1.6;c.stroke()
    }
  }
  label(c,power===null?'—':String(power),160,193,power<-99?72:91,power<0?'#006553':ink,600)
  label(c,'kW · 估算',160,238,31,muted,600)
  label(c,speed,740,193,speed.length>3?87:95,ink,600)
  label(c,'km/h',740,238,33,muted,600)
  label(c,s.gear,450,67,67,ink,700)
  label(c,'DM-i',326,48,31,color,700)
  label(c,s.hold?'HOLD':'READY',582,48,29,color,700)
  const cruising=s.highway?.mode==='manual'?null:s.highway
  const turn=Math.round(s.wheel||0)
  // Live indicator arrows stay on the appropriate side of the centre stack.
  for(const sign of [-1,1])if(litSignals(s)&(sign<0?LEFT:RIGHT)){
    c.save();c.translate(450+sign*221,36);c.scale(sign,1)
    c.fillStyle='#008452'
    c.beginPath();c.moveTo(-23,-8);c.lineTo(-2,-8);c.lineTo(-2,-19);c.lineTo(26,0)
    c.lineTo(-2,19);c.lineTo(-2,8);c.lineTo(-23,8);c.fill();c.restore()
  }
  // A car outline between faint lane guides, with the brake lamps tied
  // to the same state as the exterior. It is not a range or radar cue.
  c.save();c.translate(450,153);c.scale(.885,.89)
  for(const j of [-1,1]){
    c.beginPath();c.moveTo(j*109,71);c.lineTo(j*66,-59)
    c.lineWidth=4;c.strokeStyle='#c2d7d7';c.stroke()
  }
  rect(c,-31,-59,62,121,14,'#7f9aa7')
  rect(c,-28,-57,56,117,12,'#f5faf8')
  rect(c,-22,-36,44,71,8,'#314958')
  rect(c,-19,-18,38,32,5,'#b0c7cd')
  for(const sign of [-1,1]){
    rect(c,sign*27-8,-27,16,6,3,'#466476')
    rect(c,sign*17-9,49,18,7,3,s.braking?'#de4839':'#b4908a')
  }
  c.restore()
  label(c,info,450,265,34,info.includes('cm')&&s.gap<.4?'#9d381d':ink,600)
  c.fillStyle='#bdcece';c.fillRect(35,279,830,1.7)
  label(c,s.highway?.city?'限速 '+s.highway.target+' km/h':cruising?'巡航 '+cruising.target+' km/h':(turn>0?'右转 ':turn<0?'左转 ':'方向盘 ')+Math.abs(turn)+'°',165,317,35,ink,700)
  const mode=gearLabel(s.gear)??(s.braking?'制动':cruising?'巡航':s.highway?'手动':blocked(s)?'受阻':s.gear==='R'?'倒车':'行车')
  label(c,mode,778,316,32,mode==='制动'?'#932313':muted,600)
}
export function dmiStatus(c,s,speed){
  const dark=!!s.highway,text=dark?'#eff9fa':ink,active=dark?'#88ede4':color
  wash(c,0,0,360,330,dark?'#122938':'#faf2e7',dark?'#0a171d':'#daeaf2')
  rect(c,28,24,304,279,32,dark?'#20465980':'#ffffffa6')
  for(const [i,g] of [...'PRND'].entries()){
    const x=78+i*68
    if(g===s.gear)rect(c,x-26,43,52,55,13,dark?'#214f5c':'#a3d7d9')
    label(c,g,x,83,38,g===s.gear?active:dark?'#90a8b2':muted,g===s.gear?700:500)
  }
  label(c,speed,144,202,speed.length>4?72:92,text,600)
  label(c,'km/h',275,195,29,text)
  const status=gearLabel(s.gear)??(s.highway?.city?'限速  '+s.highway.target:s.highway?.mode==='manual'?'手动驾驶':s.highway?'巡航设定  '+s.highway.target:s.braking?'制动':s.hold?'驻车保持':blocked(s)?'受阻':s.gear==='R'?'倒车':drivingPace(s))
  label(c,status,180,272,34,active)
}
// The physical strip below the camera is shallower than its texture.
// Allow for that in the wheel outline and keep the speed easy to read.
function steeringIcon(c,fg){
  c.save();c.translate(164,53);c.scale(1,1.45)
  c.strokeStyle=fg;c.lineWidth=5;c.lineCap='round'
  c.beginPath();c.arc(0,0,19,0,Math.PI*2);c.stroke()
  c.beginPath();c.moveTo(-17,-3);c.lineTo(0,3);c.lineTo(17,-3)
  c.moveTo(0,3);c.lineTo(0,18);c.stroke()
  c.restore()
}
export function dmiBands(rows){
  const last=[null,null]
  return (s,cfg)=>{
    const hw=s.highway,dark=!!hw
    const angle=Math.round(s.wheel||0)
    const distance=hw?(hw.ego.s/1000).toFixed(1):''
    // At full lock a spoke can hide the dial. The standby page already
    // shows speed, so repeat it only alongside the parking camera feed.
    const camera=!!cfg.camera&&!hw
    const speed=camera?(Math.abs(s.v??0)*3.6).toFixed(1):''
    const status=gearLabel(s.gear)??(hw?.city?'限速  '+hw.target+' km/h':hw?.mode==='manual'?hw.status:hw?'巡航设定  '+hw.target+' km/h':s.braking?'制动':s.hold?'驻车保持':blocked(s)?'受阻':s.gas?'加速':'滑行')
    // These are independent CanvasTextures: steering/speed only change
    // the bottom strip; trip distance only changes the upper strip.
    const top=hw?'h/'+hw.mode+'/'+distance+'/'+(hw.guidance||''):'p/'+camera+'/'+!!s.hold
    const bottom=[dark,camera,s.gear,angle,speed,status].join('/')
    for(const [i,{ctx:c,map}] of rows.entries()){
      const key=i?bottom:top
      if(key===last[i]||!c.roundRect)continue
      last[i]=key
      const fg=dark?'#deedf1':ink,accent=dark?'#87d8cc':'#106863'
      wash(c,0,0,864,105,dark?'#14222a':i?'#d8e4f0':'#eceee5',dark?'#0b161e':i?'#e9eaf1':'#e5eff0')
      c.fillStyle=dark?'#284150':'#b4cdd1';c.fillRect(14,i?0:103,836,2)
      if(!i){
        label(c,'海豹 DM-i',124,43,32,fg,600)
        label(c,'收音机',124,81,28,accent,600)
        label(c,hw?hw.guidance||(hw.mode==='manual'?'手动驾驶':hw.mode==='assist'?'辅助巡航':'自动巡航'):cfg.camera?'俯视    |    后方':'驾驶状态',450,68,hw?.guidance?35:40,hw?.guidance?accent:fg,600)
        label(c,hw?(hw.city?'已行 ':'')+distance+' km':s.hold?'AUTO HOLD':'READY',742,67,hw?.city?30:34,accent,700)
      }else{
        rect(c,32,22,81,61,22,dark?'#1e404d':'#b3dadd')
        label(c,s.gear,72,68,43,accent,600)
        const turn=(angle>0?'右 ':angle<0?'左 ':'')+Math.abs(angle)+'°'
        if(camera){
          steeringIcon(c,fg)
          label(c,turn,273,71,45,fg,700)
          label(c,speed+' km/h',501,73,51,color,700)
        }else label(c,'方向盘   '+turn,311,71,43,fg,700)
        label(c,status,camera?746:680,71,41,fg,600)
      }
      map.needsUpdate=true
    }
  }
}
