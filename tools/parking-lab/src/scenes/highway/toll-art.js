import {label,stroke} from '../city/geom.js'

const green='#48ff98',red='#ff4034',amber='#ffd349',dark='#0c1619',blue='#124f9a'
const live=['ETC 专用','人工缴费','人工缴费','车道关闭','计重收费','超宽车道']
// Reuse the exit/advance panels and their existing atlas. Every channel
// number is painted into the same canvas as the other approach signs.
export function tollArt(c,site){
  const entry=site?.entry
  function tile(n,draw){
    c.save();c.translate((n+2)%4*512,((n+2)>>2)*256)
    c.beginPath();c.rect(0,0,512,256);c.clip()
    c.clearRect(0,0,512,256)
    draw()
    c.restore()
  }
  const fill=(color,x=0,y=0,w=512,h=256)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const line=(color,w,...p)=>{
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.stroke()
  }
  const arrow=(x,y,off,s=1)=>{
    c.save();c.translate(x,y);c.scale(s,s)
    const color=off?red:green
    c.shadowColor=color;c.shadowBlur=14
    if(off){
      line(color,24,-66,-66,66,66)
      line(color,24,-66,66,66,-66)
    }else{
      line(color,25,-76,-9,0,64,76,-9)
      line(color,25,0,-81,0,58)
    }
    c.restore()
  }
  for(let n=0;n<2;n++)tile(2+n,()=>{
    fill(dark);c.scale(2,1);arrow(128,128,!n,1.13)
  })
  live.forEach((name,i)=>tile(4+i,()=>{
    const off=i===3,color=off?red:i===0?amber:green
    fill(dark)
    label(c,String(i+5).padStart(2,'0'),62,122,101,'#f1f6eb',81,800)
    fill('#80938a',118,52,3,152)
    // The wide physical display compresses the horizontal axis here.
    c.save();c.shadowColor=color;c.shadowBlur=9
    label(c,entry&&(i===1||i===2)?'人工取卡':name,310,122,142,color,345,800)
    c.restore()
    for(let i=0;i<510;i+=7)fill('#09141e32',i,0,1,256)
    for(let i=0;i<256;i+=7)fill('#09141e49',0,i,512,1)
  }))
  const limit=(speed,bg)=>{
    fill(bg)
    c.save();c.scale(2,1)
    c.fillStyle='#fff';c.strokeStyle='#d8211e';c.lineWidth=23
    c.beginPath();c.arc(128,128,106,0,Math.PI*2);c.fill();c.stroke()
    label(c,speed,128,123,133,'#12181c',150,800)
    c.restore()
  }
  tile(10,()=>limit('20','#ffbd13'))
  tile(11,()=>limit('5','#ffbd13'))
  if(site)tile(12,()=>{
    fill('#0d523a');stroke(c,8,8,496,240,12,null,'#fff',6)
    label(c,entry?'北岭高速 ↑':'进城 ↑',256,74,94,'#fff',447)
    label(c,entry?'G3 · 北岭方向':'双桥路 · 滨河街',256,178,63,'#fff',449)
  })
  tile(13,()=>{
    fill('#ffbd13')
    for(const i of [-1,1]){
      line(dark,23,256+i*45,19,256+i*126,108)
      line(dark,23,256+i*51,108,256+i*126,108,256+i*126,41)
    }
    label(c,'保持车距',256,187,96,dark,458,900)
  })
  tile(14,()=>{
    fill('#ffb511')
    for(let i=-256;i<700;i+=123)line('#1d2020',45,i+171,-5,i,263)
  })
  tile(15,()=>{
    fill('#ffb718')
    for(const i of [-1,1])for(let j=0;j<3;j++){
      line('#151919',58,256+i*(129*j-9),-9,256+i*(205+129*j),275)
    }
  })
  tile(16,()=>{
    fill('#041313');label(c,entry?'请停车取卡':'请停车缴费',256,68,81,green,472)
    label(c,entry?'一车一卡':'扫码  /  刷卡',256,177,65,amber,466)
  })
  tile(17,()=>{
    fill(blue);stroke(c,8,8,496,240,17,null,'#fff',6)
    label(c,entry?'人工取卡':'人工缴费',256,77,94,'#fff',445)
    label(c,'请提前减速',256,183,68,'#fff',440)
  })
  for(const [n,text] of ['ETC','人工','货车'].entries())tile(19+n,()=>{
    label(c,text,256,114,215,n===0?'#efb737':'#e4e2d5',490,900)
  })
  tile(22,()=>{
    fill(blue);stroke(c,7,7,498,242,12,null,'#fff',6)
    label(c,'货车靠右',256,78,98,'#fff',478)
    label(c,'计重收费 →',256,179,73,'#fff',475)
  })
  tile(23,()=>{
    fill('#ad261e');stroke(c,8,8,496,240,14,null,'#fff',6)
    label(c,'车道关闭',256,118,116,'#fff',462)
  })
  tile(24,()=>{
    fill(blue);label(c,'↓ ETC专用',256,120,125,'#fff',455)
  })
  tile(25,()=>{
    fill('#0d523a');stroke(c,8,8,496,240,13,null,'#fff',6)
    label(c,'小客车 ↑',256,74,90,'#fff',432)
    label(c,'ETC  /  人工',256,176,72,'#fff',446)
  })
  tile(26,()=>{
    fill(blue);label(c,'←  客车   货车  →',256,121,99,'#fff',478)
  })
  tile(27,()=>{
    fill('#0c1722')
    for(let i=0;i<18;i++)for(let j=0;j<5;j++){
      fill('#eff3df',14+27*i,17+j*46,21,36)
    }
  })
  tile(28,()=>{
    fill('#f0e5cc');label(c,site?.name??'青岚收费站',256,66,92,'#253c61',457)
    label(c,site?entry?'G 3':'G 4 0':'G 2 0 5',256,178,81,'#9a261e',420)
  })
}
