import {point,sheet,stroke} from './geom.js'

// A single repeating strip for the longitudinal ribs, warning studs, kerb
// riser and bevel. Share the existing concrete grain and keep the joints
// continuous across road tiles. No individual paving blocks in the scene.
export function kerbAtlas(concrete){
  return sheet(512,512,c=>{
    c.drawImage(concrete,0,0,512,512)
    c.fillStyle='#db9d3cb9';c.fillRect(0,0,256,512)
    const relief=(x,y,w,h)=>{
      stroke(c,x+2,y+3,w,h,6,'#784c21a8')
      stroke(c,x-1,y-1,w,h,6,'#ffeaafbd')
      stroke(c,x,y+1,w,h,6,'#efb650ca')
    }
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const x=j*128,y=i*128
      stroke(c,x+1,y+1,126,126,3,null,'#6d5739b5',3)
      stroke(c,x+4,y+4,120,120,2,null,'#ffe6a58a',2)
      for(let k=0;k<4;k++){
        if(j)for(let d=0;d<4;d++)relief(x+16+k*28,y+16+d*28,12,12)
        else relief(x+16+k*28,y+12,12,103)
      }
    }
    const shade=c.createLinearGradient(256,0,512,0)
    for(const [p,k] of [[0,'#161f24a6'],[.13,'#413e381c'],[.46,'#36333308'],
      [.5,'#ffffff50'],[.535,'#ffffff94'],[.559,'#555a5d22'],[.939,'#35393a00'],[1,'#51505382']])
      shade.addColorStop(p,k)
    c.fillStyle=shade;c.fillRect(256,0,256,512)
    c.fillStyle='#31353ac7';c.fillRect(256,0,256,3)
    c.fillStyle='#e0e2e0c4';c.fillRect(256,3,256,3)
    c.fillStyle='#3a3b3f7a';c.fillRect(256,508,256,4)
    c.globalCompositeOperation='multiply'
    c.globalAlpha=.19
    c.drawImage(concrete,0,0,512,512)
  })
}
const uv=(i,s,t)=>{
  const a=i*.25+.01,b=a+.23
  return [a,s,b,s,b,t,a,t]
}
export function kerbstone(b,s,t,f,side,height){
  const p=(v,d,h)=>point(v,f(v)+side*d,h)
  b.quad('kerb',p(s,0,0),p(s,0,height),p(t,0,height),p(t,0,0),0xe0e2e3,uv(2,s,t))
  b.quad('kerb',p(s,-.006,height),p(s,.177,height),p(t,.177,height),p(t,-.006,height),0xf1f1ec,uv(3,s,t))
}
export function tactile(b,s,t,at,warning=false){
  b.quad('kerb',at(s,0),at(s,1),at(t,1),at(t,0),0xfef9ef,uv(warning?1:0,s/1.32,t/1.32))
}
