import {line,label,plate} from './deck-parts.js'

// The value, including sign, is still selected by the same flight controls.
// Illuminate individual phosphor segments inside a recessed anti-glare lens.
const patterns=[0x3f,6,0x5b,0x4f,0x66,0x6d,0x7d,7,0x7f,0x6f]
const strokes=[[0,0,1,0],[1,0,1,1],[1,1,1,2],[0,2,1,2],[0,1,0,2],[0,0,0,1],[0,1,1,1]]

function segments(c,value,x,y,maxWidth){
  const m=Math.min(6.35,(maxWidth-7)/(value.length*1.32)),pitch=m*1.39
  c.save()
  c.translate(x-pitch*(value.length-1)/2-m/2,y-m)
  c.transform(1,0,-.048,1,.3,0)
  for(const d of value){
    const mask=d==='-'||d==='+'?64:patterns[+d]
    for(const [i,[x1,y1,x2,y2]] of strokes.entries()){
      const on=mask&(1<<i)
      c.shadowColor='#ffae518c';c.shadowBlur=on?4:0
      line(c,x1*m+(x2-x1)*.48,y1*m+(y2-y1)*.48,x2*m-(x2-x1)*.48,y2*m-(y2-y1)*.48,
        on?'#ffcca1':'#3833398f',1.27)
    }
    if(d==='+')line(c,m*.5,m*.5,m*.5,m*1.5,'#ffcca1',1.27)
    c.translate(pitch,0)
  }
  c.restore()
}

export function fcuReadout(c,key,name,x,width,value,power){
  const l=x-width*.5
  c.save()
  label(c,key==='speed'?'SPD':name,x,6.75,7.15,'#f2f0e7')
  const t=11.6,h=19.2
  plate(c,l-1.5,t-1,width+3,h+2,false,2.3)
  const film=c.createLinearGradient(x,t,x,t+h)
  film.addColorStop(0,'#070e1c')
  film.addColorStop(.18,'#162139')
  film.addColorStop(.52,'#141c31')
  film.addColorStop(1,'#0e1627')
  c.fillStyle=film
  c.fillRect(l,t,width,h)
  if(power){
    // Very faint warm bleed under the brighter segmented numerals.
    label(c,value,x,21,13.6,'#ffbd671e','center','monospace')
    segments(c,value,x,21,width)
  }
  line(c,l+1,12,l+width-1,12,'#b6dfff4d',.77)
  line(c,l+1,30.6,l+width-1,30.6,'#06070bae',.7)
  const y=51,r=17.2
  const rim=c.createRadialGradient(x-4,y-5,5,x,y,r)
  for(const [t,color] of [[0,'#455666'],[.7,'#1c2530'],[.82,'#151e27'],[.87,'#97a9ab'],[.95,'#313e4b'],[1,'#27303d']])rim.addColorStop(t,color)
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=rim;c.fill()
  for(let i=-7;i<=7;i++){
    const v=i*.353,u=Math.sin(v),a=-Math.cos(v)
    line(c,x+u*16.2,y+a*16.2,x+u*(i%3?17.9:19.2),y+a*(i%3?17.9:19.2),'#e5e8dfbc',i%3?.6:.9)
  }
  for(const s of [-1,1]){
    const u=x+s*17.5
    line(c,u-1.55,68,u+1.55,68,'#e6e8e5',.67)
    if(s===1)line(c,u,66.45,u,69.55,'#e6e8e5',.67)
  }
  c.restore()
}

export function fcuJoints(c){
  // Lock fasteners sit between the electronics modules, clear of the legends.
  for(const x of [41,82.5,143,183,228,267,342,419]){
    line(c,x,2.7,x,71.3,'#111924b8',.84)
    line(c,x+.85,3,x+.85,71,'#d8eee354',.52)
    for(const y of [6.4,67.6]){
      const screw=c.createRadialGradient(x-.5,y-.65,.12,x,y,1.82)
      for(const [t,color] of [[0,'#bbc6c6'],[.52,'#748088'],[.82,'#202936'],[1,'#0b111a']])screw.addColorStop(t,color)
      c.beginPath();c.arc(x,y,1.82,0,Math.PI*2);c.fillStyle=screw;c.fill()
      const angle=Math.sin(x*y)*Math.PI,dx=Math.cos(angle),dy=Math.sin(angle)
      line(c,x-dx,y-dy,x+dx,y+dy,'#141b22',.55)
    }
  }
}
