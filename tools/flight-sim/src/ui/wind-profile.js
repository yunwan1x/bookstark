import {knots} from '../sim/aero.js'
import {windProfile} from '../sim/wind.js'

// Fixed wind scale for all heights. Arrows point towards the air motion.
export function drawWindProfile(canvas,region,read){
  const layer={head:read('wind')/knots,cross:read('crosswind')/knots,
    delta:read('shear')/knots,crossDelta:read('crossShear')/knots}
  const rows=windProfile({region,windLayer:layer})
  const c=canvas.getContext('2d')
  c.setTransform(2,0,0,2,0,0)
  c.clearRect(0,0,300,107)
  c.font='12px sans-serif'
  c.fillStyle='#b9d1df'
  c.textAlign='left'
  c.fillText('跑道 '+region.runway+' ↑   风向（磁）/ kt',9,16)
  c.fillText('箭头指向下风',211,16)
  rows.forEach(({height,to,label,speed,head},i)=>{
    const x=50+100*i
    c.save()
    c.translate(x,50)
    c.textAlign='center'
    c.strokeStyle='#567080'
    c.beginPath()
    c.arc(0,0,22,0,2*Math.PI)
    c.moveTo(0,-23);c.lineTo(0,23)
    c.moveTo(-23,0);c.lineTo(23,0);c.stroke()
    c.fillStyle='#dceaf1'
    c.fillText(height?height+' m':'地面',0,39)
    c.fillStyle=head<0?'#ffc754':'#7be4ec'
    c.fillText(label,0,54)
    if(speed){
      c.rotate(to)
      const r=Math.min(21,8+.4*speed)
      c.beginPath()
      c.moveTo(0,-r);c.lineTo(5,-r+8);c.lineTo(1.4,-r+7)
      c.lineTo(1.4,r);c.lineTo(-1.4,r);c.lineTo(-1.4,-r+7);c.lineTo(-5,-r+8)
      c.fill()
    }
    c.restore()
  })
  canvas.setAttribute('aria-label',rows.map(r=>r.height+' 米 '+r.label).join('，'))
}
