import {sheet,stroke,label} from './geom.js'

// Each board and lantern is rasterised once. Filtered mip levels integrate
// the individual emitters into a solid signal from the driver's seat.
const colours=[
  ['#ff261a','#ff7046','#bd0e05'],
  ['#ffb407','#ffe988','#b55c02'],
  ['#00f38a','#69ffca','#007e49'],
  ['#ebf5ff','#ffffff','#859bad']
]
function matrix(c,hue,pitch=6){
  // One miniature optical cup, including the reflector and its dark lip.
  const tile=sheet(pitch,pitch,(p,n)=>{
    const r=n*.5
    if(hue<0){
      p.fillStyle='#01050748';p.fillRect(0,0,n,n)
      stroke(p,.75,.75,n-1.5,n-1.5,r,'#77858b18','#05070855',.65)
      p.fillStyle='#c3dae018';p.fillRect(1.6,1.2,n*.39,.7)
    }else{
      const [base,hot,ring]=colours[hue]
      const g=p.createRadialGradient(r-.35,r-.39,.07,r,r,r*1.18)
      for(const [v,ink] of [[0,hot],[.44,base],[.66,base],[.82,ring],[1,ring+'5a']])g.addColorStop(v,ink)
      p.fillStyle=g;p.fillRect(0,0,n,n)
    }
  })
  return c.createPattern(tile,'repeat')
}
function rim(c,x,y,w,h){
  const metal=c.createLinearGradient(x,y,x+w*.26,y+h)
  for(const [v,ink] of [[0,'#707b81'],[.06,'#303a41'],[.54,'#141a1f'],[.96,'#30373a'],[1,'#556167']])metal.addColorStop(v,ink)
  stroke(c,x,y,w,h,8,metal,'#13191e',2)
  stroke(c,x+4,y+4,w-8,h-8,6,'#101519','#0a0f13',2)
}
function bolt(c,x,y){
  stroke(c,x-3,y-2,6,6,3,'#060b0c')
  stroke(c,x-2.3,y-2.3,4.6,4.6,2.3,'#555f63','#111a1f',.8)
  c.fillStyle='#1b2024';c.fillRect(x-1.45,y-.51,2.9,1.02)
  c.fillStyle='#889297';c.fillRect(x-1.2,y-1.95,2.4,.62)
}
function icon(c,row,i,ink){
  c.fillStyle=c.strokeStyle=ink
  c.lineWidth=16;c.lineCap=c.lineJoin='round'
  if(row===1){
    stroke(c,i?0:-16,-78,32,32,16,ink)
    c.stroke(new Path2D(i?'M-52 6L-34-26L4-33L-12 10L-55 58 M-12 10L18 26L34 65 M-1-7L42 12L56 1':'M-36 17V-22L-23-32H23L36-22V17 M-15 63V-27H15V63 M0-25V13'))
  }else if(row===2||row===3){
    c.save()
    c.lineWidth=18
    if(row===3)c.scale(-1,1)
    c.stroke(new Path2D('M-11-47L-61 0L-11 47M-58 0H61'))
    c.restore()
  }else{
    c.lineWidth=9
    for(const x of [-39,39]){
      c.beginPath();c.arc(x,21,23,0,Math.PI*2);c.stroke()
    }
    c.stroke(new Path2D('M-39 21L-15-16H24L0 21H-39M0 21L-22-33H-32H-14M39 21L16-43H32'))
  }
}
function lens(c,row,i,r,active,grids){
  const hue=row===1&&i===1?2:i,[ink,,edge]=colours[hue]
  const disc=(radius,fill,border,line)=>stroke(c,-radius,-radius,2*radius,2*radius,radius,fill,border,line)
  const ring=c.createLinearGradient(0,-r,0,r)
  for(const [v,col] of [[0,'#080b10'],[.37,'#13171b'],[.81,'#374147'],[1,'#596266']])ring.addColorStop(v,col)
  disc(r+9,ring,'#090c10',1.8)
  disc(r+5,'#090e11','#0c1116',2.5)
  // A symbol does not energise the circular perimeter of its lens.
  disc(r+2,active&&row===0?edge:'#263139')
  const glass=c.createRadialGradient(-12,-20,1,0,0,r)
  glass.addColorStop(0,'#29353b');glass.addColorStop(.72,'#151c22');glass.addColorStop(1,'#070a0d')
  disc(r,glass)
  disc(r,grids[0])
  if(active){
    c.shadowColor=ink;c.shadowBlur=row===0?12:7
    if(row===0){
      disc(r-1,edge)
      c.shadowBlur=0
      disc(r-1,grids[hue+1])
    }else{
      icon(c,row,i,edge)
      c.shadowBlur=0
      icon(c,row,i,grids[hue+1])
    }
  }
  // Recess under the cowl, a curved reflection of the sky and a thin
  // highlight on the bottom of the cover glass. Leave the glyphs clear.
  const shade=c.createRadialGradient(0,7,r*.61,0,2,r+3)
  shade.addColorStop(0,'#04090b00');shade.addColorStop(1,active?'#03050851':'#030609c2')
  disc(r,shade)
  c.save()
  c.beginPath();c.arc(0,0,r-3,0,Math.PI*2);c.clip()
  const sky=c.createLinearGradient(-r,0,r,0)
  sky.addColorStop(0,'#acc7dd00');sky.addColorStop(.38,active?'#b5e5ff09':'#acc7dd1a');sky.addColorStop(1,'#acc7dd03')
  c.fillStyle=sky
  const y=(i-1)*r*.09
  c.beginPath();c.moveTo(-r,y-r*.2);c.quadraticCurveTo(-r*.08,y-r*.78,r,y+r*.06)
  c.lineTo(r,y-r*.18);c.quadraticCurveTo(-r*.1,y-r*1.03,-r,y-r*.31);c.fill()
  c.strokeStyle='#bed0d642';c.lineWidth=1.3
  c.beginPath();c.arc(0,0,r-4,.29*Math.PI,.65*Math.PI);c.stroke()
  c.restore()
}

// Layout matches signals.js. Row 1 has two lenses and its third cell is
// the dark interval in the flashing pedestrian green. Keep the same atlas
// size, including the aspect correction for each physical face.
export function signalAtlas(){
  const w=240,h=560
  return sheet(w*3,h*5,c=>{
    const grids=[-1,0,1,2].map(hue=>matrix(c,hue))
    for(let row=0;row<5;row++)for(let phase=0;phase<3;phase++){
      const ped=row===1,H=ped?460:row===4?562:573,n=ped?2:3,r=ped?90:78
      c.save();c.translate(phase*w,row*h);c.scale(1,h/H)
      c.fillStyle='#161f26';c.fillRect(0,0,w,H)
      rim(c,1,1,w-2,H-2)
      for(let i=0;i<n;i++){
        const h1=H/n,y=(i+.5)*h1
        c.save();c.translate(w*.5,y)
        const shell=c.createLinearGradient(-111,-80,111,77)
        for(const [v,b] of [[0,'#313a40'],[.09,'#20292e'],[.5,'#131a20'],[.92,'#1b2329'],[1,'#293238']])shell.addColorStop(v,b)
        stroke(c,-112,-h1*.5+4,224,h1-8,7,shell,'#080c10',2)
        for(const side of [-1,1]){
          for(const dir of [-1,1])bolt(c,side*101,dir*(h1*.5-17))
          stroke(c,side*108-3,-23,6,46,2,'#303940','#0c1216',1.3)
          c.fillStyle='#505a5d';c.fillRect(side*108-2,-20,1,39)
        }
        lens(c,row,i,r,i===phase,grids)
        c.restore()
      }
      c.restore()
    }
  })
}
export function secondsAtlas(){
  return sheet(1100,172,c=>{
    const on=matrix(c,0,4),off=matrix(c,-1,4)
    const glyphs=[119,36,93,109,46,107,123,37,127,111,0]
    const cols=[[9,0,62,12],[0,9,12,57],[68,9,12,57],[9,68,62,12],[0,81,12,57],[68,81,12,57],[9,136,62,12]]
    c.fillStyle='#10161b';c.fillRect(0,0,1100,172)
    for(const [i,bits] of glyphs.entries()){
      c.save();c.translate(i*100+10,12)
      for(const [j,v] of cols.entries()){
        const lit=bits&(1<<j)
        if(lit){c.shadowColor='#ff1c1a';c.shadowBlur=5}
        stroke(c,...v,4,lit?'#ed160a':'#241d20')
        c.shadowBlur=0
        stroke(c,...v,4,lit?on:off)
      }
      c.restore()
    }
  })
}
export function digital(symbol){
  return sheet(256,256,(c,w,h)=>{
    rim(c,1,1,w-2,h-2)
    const hue=symbol==='x'?0:symbol==='down'?2:3
    const ink=colours[hue][0],on=matrix(c,hue)
    c.fillStyle=matrix(c,-1);c.fillRect(9,9,w-18,h-18)
    for(const x of [13,243])for(const y of [13,243])bolt(c,x,y)
    if(symbol==='right'){c.translate(w,0);c.scale(-1,1);symbol='left'}
    if(symbol==='down'){c.translate(0,h);c.scale(1,-1)}
    const path=new Path2D(symbol==='x'?'M51 51L205 205 M51 205L205 51':symbol==='left'?
      'M169 222V137Q169 114 139 114H105V151L37 99L105 42V80H150Q202 80 202 137V222Z':
      'M109 223V110H54L128 33L202 110H147V223Z')
    c.lineWidth=20;c.lineJoin='round';c.shadowColor=ink;c.shadowBlur=7
    for(const colour of [ink,on]){
      c.strokeStyle=c.fillStyle=colour
      if(symbol==='x')c.stroke(path);else c.fill(path)
      c.shadowBlur=0
    }
  })
}
export function messageBoard(title){
  return sheet(480,124,(c,w,h)=>{
    rim(c,1,1,w-2,h-2)
    c.fillStyle=matrix(c,-1,4);c.fillRect(7,7,w-14,h-14)
    for(const x of [12,w-12])for(const y of [12,h-12])bolt(c,x,y)
    c.shadowColor='#00ed88';c.shadowBlur=4
    label(c,title,240,61,99,'#13ce8a',431)
    c.shadowBlur=0
    label(c,title,240,61,99,matrix(c,2,4),431)
  })
}
