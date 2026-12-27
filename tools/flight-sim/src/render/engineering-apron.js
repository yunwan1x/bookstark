import {obstacle} from './ground-obstacles.js'
const trim=0xd8dede,blue=0x276794,steel=0x637781,dark=0x213744

// A long-span hangar has structural walls on three sides. Leave a real
// opening on the apron side and illuminate the trusses inside it.
export function engineeringApron({x,z,w,d,h,type},side,{sign,solids,lights,beams,dusk},root){
  const front=x-side*w/2
  const p=(u,y,v)=>[front+side*v,y,z-u]
  const block=(u,y,v,a,b,c,color,on=false)=>{
    const target=on?lights:solids
    target.push([...p(u,y,v),c,b,a,color])
  }
  const bar=(a,b,width,color)=>beams.push([a,b,width,color])
  const bay=type==='bay'
  if(bay){
    const large=h>15
    // The interior does not see direct sunlight. Use a separate diffuse
    // bounce level so the rear structure remains visible through the doors.
    block(0,h*.43,w-1,d-.2,h*.86,.3,dusk?0x364049:0x536272,true)
    block(0,h*.9,w/2,d-.4,h*.2,w-.4,0x252e35)
    block(0,h*.56,w-1.32,d-.3,.37,.58,0x84929a,true)
    block(0,h*.11,w-1.34,d-.4,h*.22,.58,0x2b333a,true)
    for(let j=-4;j<=4;j++){
      const u=j*d/10
      block(u,h*.395,w-1.82,.42,h*.79,.62,0x788790,true)
      block(u+d/20,h*.408,w-1.58,d*.063,h*.088,.27,dusk?0xc7b386:0xa4b5bb,true)
      block(u+d/20,.94,w-2.36,d*.051,1.88,1.36,j%2?0x53616b:0x43505c,true)
    }
    block(0,.081,w/2,d,.12,w,0x56636a)
    for(let i=0;i<5;i++){
      const v=2+i*(w-5)/4
      block(0,h*.715,v,d,.27,.34,steel)
      block(0,h*.576,v,d,.13,.15,0x78838a,true)
      for(let j=-4;j<4;j++){
        const u=d*j/8
        bar(p(u,h*.578,v),p(u+d/16,h*.714,v),.17,steel)
        bar(p(u+d/16,h*.714,v),p(u+d/8,h*.578,v),.17,steel)
      }
      for(const k of [-1,1]){
        block(k*(d/2-.72),h*.384,v,.29,h*.768,.39,steel)
        block(k*(d/2-.6),h*.63,v,.27,.45,4.1,dusk?0xffe3ac:0x9caaac,dusk)
        bar(p(0,h*.71,v),p(k*(d/2-.6),h*.836,v),.185,steel)
        block(k*d*.116,h*.651,v,4.76,.182,.32,dusk?0xffe9ba:0xbcd3d4,true)
        block(k*d*.116,h*.681,v,.085,h*.066,.081,steel)
      }
    }
    // Sliding doors stack on alternating tracks, exposing the bridge crane.
    const panels=large?10:8,open=large?4:2
    const pitch=d/panels,stop=h*.82
    if(root){
      const wall=(X,Z,W,D,top,bottom=0)=>obstacle(root,'hangar',X,Z,W,D,top,bottom)
      wall(x,z,w,d,h+3.75,h*.8)
      wall(front+side*(w-1),z,2,d,h)
      wall(front,z,1.4,d,h,stop-.16)
      for(const k of [-1,1]){
        wall(x,z+k*(d/2-.45),w,1.1,h)
        const width=(d-open*pitch)/2
        wall(front,z+k*(d-width)/2,.92,width,stop)
      }
      for(let i=0;i<5;i++)wall(front+side*(2+i*(w-5)/4),z,.34,d,h*.73,h*.57)
    }
    block(0,h*.92,-.1,d+1.36,h*.183,1.23,large?blue:0x476172)
    block(0,stop,-.56,d+.88,.32,.83,steel)
    block(0,h*.774,3,d-.6,.47,.6,0xe59e37)
    block(0,h*.91,-.744,d*.4,.16,.13,trim)
    sign(p,0,h*.92,-.873,large?29:21,large?2.47:1.71,large?'AIRCRAFT MAINTENANCE':'ENGINEERING','#f2f7f8',large?'#216293':'#435e71')
    for(const s of [-1,1]){
      for(let j=0;j<(panels-open)/2;j++){
        const u=s*(d/2-(j+.5)*pitch),v=j*.13
        block(u,stop/2,v,pitch-.07,stop,.24,0xc4cacc)
        for(let k=-4;k<=4;k++)block(u+k*pitch/10,stop*.5,v-.148,.082,stop,.067,0x95a2a8)
        block(u,stop*.53,v-.21,pitch-.2,stop*.102,.135,0x344f5f)
        for(const k of [-1,0,1])block(u+k*pitch*.26,stop*.53,v-.296,.112,stop*.112,.061,trim)
        block(u,.38,v-.196,pitch-.15,.69,.17,steel)
        block(u+s*pitch*.493,stop/2,v-.23,.17,stop,.22,trim)
        if(!j){
          block(u,1.4,v-.24,1.61,2.8,.32,blue)
          block(u,2.07,v-.435,1.25,.62,.11,dark)
        }
      }
      for(let i=0;i<6;i++)block(s*(open*pitch/2+.22),.36+i*.66,.038,.5,.683,.3,i%2?0x262c32:0xffbb3a)
      block(s*d/2,h*.5,-.32,.83,h,1.56,trim)
      for(const k of [0,1,2,3,4]){
        const u=s*(k+.5)*d/10,y=h+3.75*(1-2*Math.abs(u)/d)
        block(u,y+.41,w/2,.134,.18,w+1.36,0xb3bdc1)
      }
      for(let i=0;i<=Math.floor(w/6);i++){
        const v=i*w/Math.floor(w/6)
        bar(p(0,h+3.9,v),p(s*d/2,h+.16,v),.13,0xa6b7c1)
      }
      for(const k of [.32,.42]){
        block(s*k*d/2,h+3.77-k*3.75,w/2,.29,.23,w+.64,trim)
      }
      block(s*(d/2-.31),h+.22,w/2,.79,.53,w+1.58,steel)
      block(s*(d/2-.43),h*.49,-1,.27,h*.98,.32,steel)
    }
  }else{
    // A service road canopy or a glazed entrance lobby, built to the
    // individual unit's frontage. The office has a separate roof upstand.
    const office=type==='office'
    if(root){
      obstacle(root,'building',x,z,w,d,h+.31)
      obstacle(root,'building',front-side*2,z,4.5,office?13:d,office?4.08:4.42,office?3.64:4.02)
    }
    for(const s of [-1,1]){
      block(s*d/2,h+.64,w/2,.37,.78,w+.22,trim)
      block(0,h+.64,w*(s+1)/2,d,.78,.37,trim)
    }
    if(office){
      for(let y=3.09;y<h-.1;y+=3.7){
        block(0,y,-.32,d+.78,.27,.86,trim)
        for(const k of [-1,1])block(k*(d/2+.32),y,w/2,.84,.27,w+.4,trim)
      }
      for(const s of [-1,1]){
        block(s*(d/2-.77),h/2,-.13,1.58,h,1.06,steel)
        block(s*(d/2-.77),h/2,-.7,.35,h,.28,trim)
      }
      block(0,1.88,-.69,8.86,3.76,1.58,dark)
      for(const k of [-2,-1,0,1,2])block(k*1.925,1.92,-1.56,.16,3.84,.27,trim)
      block(0,3.86,-2,13,.44,4.3,blue)
      block(0,4.88,-.74,13,1.81,1.48,blue)
      sign(p,0,4.88,-1.51,12.9,1.72,'OPERATIONS','#ecf6fe','#215785')
      for(const k of [-1,1])block(k*5.92,1.83,-3.84,.22,3.66,.22,steel)
    }else{
      const docks=Math.floor(d/8)
      for(let j=0;j<docks;j++){
        const u=(j-(docks-1)/2)*8
        block(u,2.01,-.24,6.33,3.96,.69,steel)
        block(u,1.89,-.65,5.8,3.78,.17,0xa6b3b7)
        block(u,.42,-.85,5.71,.78,.75,dark)
        for(const k of [-1,1])block(u+k*3.01,1,-1,.21,2,.24,0xf5bc3b)
      }
      for(const s of [-1,1]){
        block(s*(d/2+.51),3.46,w/2,1.42,.35,w+.35,steel)
        block(s*(d/2+.16),h-.26,w/2,.58,.69,w+.35,blue)
      }
      block(0,4.22,-2,d,.4,4.61,blue)
      sign(p,0,4.96,-.3,12,1.02,'CARGO')
    }
  }
}
