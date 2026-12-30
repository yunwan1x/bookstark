import {standbySupply} from '../sim/standby.js'
import * as T from 'three'
import {headingOf} from '../sim/guidance.js'
import {rad} from '../sim/regions.js'
import {mesh} from './primitives.js'
import {rounded} from './interior-materials.js'
import {attach,mat,line,label,pad} from './deck-parts.js'

// Compact attitude and magnetic heading repeaters use the same attitude
// and magnetic reference as the live primary displays.
export function standby(root,wide,bind){
  const ink='#e7f1ff',orange='#ffba49'
  const draws=[0,1].map(i=>{
    const dial=attach(root,wide?700:i?1100:1096,wide?437+59*i:631+107*i,wide?12:70)
    const size=wide?45:86
    bind?.(dial,0,0,0,size,size,i?'screen:compass':'screen:attitude',i?'备用航向仪':'备用姿态仪')
    mesh(dial,rounded(size,size,5,2.4),mat(0x292729,.54,.19),0,0,-2.6)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const c=canvas.getContext('2d')
    c.scale(2,2)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const surface=new T.MeshBasicMaterial({map,toneMapped:false})
    mesh(dial,new T.PlaneGeometry(size*.93,size*.93),surface)
    const reset=()=>{
      c.fillStyle='#161617';c.fillRect(0,0,128,128)
      for(const x of [6,122])for(const y of [6,122]){
        c.beginPath();c.arc(x,y,3,0,6.29);c.fillStyle='#645b50';c.fill()
        line(c,x-1.7,y+1.7,x+1.7,y-1.7,'#211e18',1.2)
      }
      c.save()
      c.translate(64,64)
      c.beginPath();c.roundRect(-52,-52,104,104,12);c.clip()
      c.fillStyle='#070a0f';c.fillRect(-56,-56,112,112)
    }
    let previous
    return (a,light)=>{
      const hdg=headingOf(a)
      const source=standbySupply(a)
      const battery=source==='BAT'
      surface.color.setScalar(source==='OFF'?0:battery?.82:(.35+.65*light)*a.system.instruments.dimStandby)
      if(source==='OFF')return
      const minutes=battery?Math.ceil(a.system.instruments.standby.seconds/60):0
      const pose=i?Math.round(hdg*4):Math.round(a.pitch*700)+','+Math.round(a.bank*600)
      const stamp=pose+':'+minutes
      if(stamp===previous)return
      previous=stamp
      reset()
      if(i){
        c.save()
        c.rotate(-hdg*rad)
        for(let d=0;d<360;d+=5){
          line(c,0,-49,0,d%30?-45:-40,ink,d%30?1.3:2)
          if(d%30===0)label(c,({0:'N',90:'E',180:'S',270:'W'})[d]||d/10,0,-33,10.2,ink)
          c.rotate(5*rad)
        }
        c.restore()
        c.fillStyle='#0b161e';c.fillRect(-21,-11,42,22)
        label(c,pad(Math.round(hdg)%360),0,1,18,ink,'center','monospace')
        line(c,0,-52,0,-38,orange,3.4)
      }else{
        c.save()
        c.rotate(-a.bank)
        c.translate(0,a.pitch/rad*1.54)
        c.fillStyle='#276da6';c.fillRect(-100,-240,200,240)
        c.fillStyle='#8c502d';c.fillRect(-100,0,200,240)
        for(let k=-6;k<=6;k++){
          const len=k===0?115:k%2?8:16,y=k*7.7
          line(c,-len,y,len,y,ink,k?1.1:2.1)
        }
        c.restore()
        for(const sign of [-1,1]){
          line(c,sign*9,0,sign*36,0,orange,3.8)
          line(c,sign*9,0,sign*9,5,orange,3.8)
        }
        line(c,-2,0,2,0,orange,3.8)
        for(let k=-3;k<=3;k++){
          c.save();c.rotate(k*10*rad)
          line(c,0,-49,0,k%3?-45:-41,ink,2.2)
          c.restore()
        }
      }
      if(battery){
        c.fillStyle='#111317';c.fillRect(-28,33,56,16)
        label(c,'BAT '+minutes+'m',0,41,11,minutes<=5?'#ff6443':orange,'center','monospace')
      }
      c.restore()
      map.needsUpdate=true
    }
  })
  return (a,light)=>draws.forEach(draw=>draw(a,light))
}
