import {label,offset,rand,sheet,tex} from '../city/geom.js'

// Two eight-metre lighting bays in a single repeat. The lower third is the
// glazed dado and cable tray, the rest follows the twelve vault facets.
// Bake the lamp spill and dirt once, including the oblique views in mirrors.
export function liningMap(concrete){
  return tex(sheet(1024,768,c=>{
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
    const fade=(y,h,a,b)=>{
      const g=c.createLinearGradient(0,y,0,y+h)
      g.addColorStop(0,a);g.addColorStop(1,b)
      rect(0,y,1024,h,g)
    }
    rect(0,0,1024,768,'#474b4c')
    rect(0,549,1024,160,'#b0b1aa')
    rect(0,708,1024,60,'#545b5a')
    if(concrete){
      c.globalAlpha=.32
      for(let i=0;i<2;i++)c.drawImage(concrete,512*i,0,512,512)
      c.globalAlpha=.2
      for(let i=0;i<4;i++)c.drawImage(concrete,256*i,512,256,256)
      c.globalAlpha=1
    }
    // The joints run in the road frame even on the sloping arc.
    for(let x=0;x<1024;x+=32){
      rect(x,549,1,160,'#25313c43')
      if(x%256===0){
        rect(x,0,2,768,'#141a2059')
        rect(x+2,0,1,768,'#ede7cc26')
      }
      for(let i=0;i<10;i++){
        const y=549+16*i
        rect(x,y,32,1,'#2c33394a')
        rect(x+1,y+1,31,1,'#fffce432')
        rect(x+1,y+1,31,15,rand(i,x)>.5?'#1416190a':'#fffffa0d')
      }
    }
    for(let i=0;i<84;i++){
      const x=rand(i,1)*1024,w=rand(i,3)*6+1
      rect(x,512,w,40+rand(i,4)*63,'#2d342a15')
      rect(x,706,w,9+rand(i,6)*38,'#30271821')
    }
    fade(515,72,'#151b20ad','#141a1e00')
    fade(677,65,'#10182000','#111d24a3')
    fade(0,225,'#28313300','#1215198a')
    fade(225,287,'#1215198a','#28313300')
    for(const y of [86,426]){
      rect(0,y-14,1024,28,'#141b2088')
      rect(0,y+8,1024,4,'#e0e4e129')
    }
    // Use neighbours outside the texture to keep spill continuous at U=0.
    for(let x=-384;x<1500;x+=512)for(const y of [80,432,543]){
      const g=c.createRadialGradient(x,y,0,x,y,216)
      g.addColorStop(0,y===543?'#fff6d77e':'#ffefcf47')
      g.addColorStop(.52,'#ffefcf29');g.addColorStop(1,'#ffefcf00')
      rect(x-216,y-216,432,432,g)
    }
    // Mipmap the painted courses with the wall, preventing subpixel
    // striping on the approach and in the rear-view mirror. Each route
    // samples its own half of the lower strip, one full lamp bay wide.
    c.globalCompositeOperation='multiply'
    for(const x of [0,512]){
      const paint=x?'#508eb3':'#42a389'
      rect(x,692,512,18,paint)
      rect(x,686,512,3,paint)
    }
    c.globalCompositeOperation='source-over'
    for(const x of [0,512])rect(x,549,2,167,'#34363773')
  }),true)
}

// The two unused cells of the motorway sign sheet. The cabinet is a glazed
// door, with a reel and two extinguishers behind its mullion. The chevron
// uses the entire remaining cell and can be mirrored on a left-hand curve.
export function tunnelArt(c){
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  c.save();c.translate(1024,1536)
  rect(0,0,192,256,'#ab261d')
  rect(8,30,176,212,'#511e18')
  rect(11,34,170,205,'#2a3433')
  label(c,'消 火 栓',96,16,18,'#fff5e3',150,700)
  for(let i=0;i<6;i++){
    c.strokeStyle=i%2?'#a8341d':'#f97555';c.lineWidth=5
    c.beginPath();c.arc(96,96,55-i*6,0,Math.PI*2);c.stroke()
  }
  rect(91,74,10,41,'#efc175')
  for(const x of [57,134]){
    rect(x-3,160,6,12,'#bcac84')
    rect(x-4,158,22,4,'#131a1c')
    rect(x-16,171,32,61,'#e44626')
    rect(x-16,182,32,23,'#f3ddba')
    rect(x-12,173,4,57,'#ffffdd44')
  }
  rect(3,35,173,67,'#c6dada20')
  rect(7,149,176,8,'#bf3c31')
  for(const y of [62,178])rect(5,y,6,28,'#b9bfc0')
  rect(171,106,6,37,'#dbd5c7')
  // A perpendicular, double-sided locator uses a white hose pictogram.
  rect(202,0,106,128,'#cd3025')
  c.fillStyle='#fff5db';c.fillRect(218,16,74,6);c.fillRect(218,20,6,85)
  c.beginPath();c.arc(260,61,26,0,Math.PI*2);c.lineWidth=7;c.strokeStyle='#fff5db';c.stroke()
  rect(282,62,7,31,'#fff5db');rect(279,91,13,15,'#fff5db')
  c.translate(512,0)
  rect(0,0,512,256,'#eef3e8')
  rect(8,7,496,242,'#075944')
  for(const x of [72,273]){
    c.beginPath()
    for(const [u,y] of [[0,20],[78,20],[178,128],[78,236],[0,236],[100,128]])c.lineTo(x+u,y)
    c.closePath();c.fillStyle='#faf9e9';c.fill()
  }
  c.restore()
}

const face=[1027/2048,3/1792,1213/2048,3/1792,1213/2048,253/1792,1027/2048,253/1792]
const icon=[1228/2048,130/1792,1330/2048,130/1792,1330/2048,254/1792,1228/2048,254/1792]
export function cabinet(b,p,k){
  const at=(x,y,d)=>offset(p,k*x,y,d)
  const box=(x,y,d,w,h,l,c,id)=>{
    const [X,Y,Z]=at(x,y,d)
    b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},w,h,l,c,id)
  }
  box(9.377,1.66,3,.131,1.55,1.12,0x363b39,'metal')
  box(9.305,1.66,3,.042,1.42,1.04,0xd54a31,'enamel')
  b.quad('boards',at(9.28,.977,3-.49*k),at(9.28,.977,3+.49*k),
    at(9.28,2.341,3+.49*k),at(9.28,2.341,3-.49*k),0xffffff,face)
  box(9.316,2.422,3,.199,.064,1.19,0xb4b9b1,'metal')
  box(9.258,2.392,3,.046,.026,.99,0xfff7dd,'light')
  box(9.199,2.92,3,.45,.531,.082,0x582622,'metal')
  for(const side of [-1,1]){
    const [x,y,z]=at(9.19,2.92,3+.045*side)
    b.plane('boards',{x,y,z,yaw:p.yaw},.406,.49,0xffffff,side<0?0:Math.PI,icon)
  }
}

// Suspended axial jet fans use the existing trim batch. Even the lowest
// rim stays above the orbit camera envelope and the freight lanes.
export function ventilators(b,p,k){
  const steps=12
  for(const x of [3.91,5.82]){
    const at=(u,y,d)=>offset(p,k*(x+u),6.06+y,d)
    const ring=(j,r,d)=>at(Math.sin(j*Math.PI*2/steps)*r,Math.cos(j*Math.PI*2/steps)*r,d)
    for(const d of [-1.09,1.09]){
      const [X,Y,Z]=at(0,.555,d)
      b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},.245,.685,.126,0x7e8785,'metal')
    }
    for(let i=0;i<steps;i++){
      const strip=(a,r,z,v,c)=>b.quad('metal',ring(i,r,a),ring(i+1,r,a),ring(i+1,v,z),ring(i,v,z),c)
      strip(-1.372,.424,1.372,.424,i%6===0?0x9da39d:0x828e91)
      for(const dir of [-1,1]){
        strip(.97*dir,.43,1.054*dir,.43,0x495557)
        strip(1.372*dir,.424,1.372*dir,.351,0xe1dfce)
        strip(1.372*dir,.351,1.273*dir,.351,0x32393b)
        strip(1.273*dir,.351,1.273*dir,.002,0x12191b)
        strip(1.31*dir,.092,1.31*dir,0,0x899497)
        if(!(i%2))b.quad('metal',ring(i,.335,1.29*dir),ring(i+.55,.335,1.29*dir),
          ring(i+1.73,.071,1.29*dir),ring(i+.96,.071,1.29*dir),0x66706f)
      }
    }
  }
}
