// Residential drives have smaller setbacks and domestic-scale ironwork.
// Use one set of axes per arm so that the two kerbs meet at the exact
// point used by the wheel-section tests. All distances are in metres.
import {outdoorsKit,random,tint} from './outdoor-mesh.js'
import {greenery} from './street.js'
const stone=[.008,.512,.486,.984],pavers=[.507,.512,.992,.992]
const cover=[.004,.009,.492,.487]
export function strip(g,axis,edge,dir){
  // u follows the kerb. d is the distance into the pavement.
  const pt=(d,y,u)=>axis?[u,y,edge+d*dir]:[edge+d*dir,y,u]
  const box=(key,d,y,u,w,h,l,color,uv)=>g.box(key,...pt(d,y,u),axis?l:w,h,axis?w:l,color,uv)
  const floor=(key,d,u,w,l,y,color,uv)=>{
    const [x,,z]=pt(d,y,u)
    if(axis&&key==='bed'&&uv)uv=[uv[1],uv[0],uv[3],uv[2]]
    g.floor(key,x,z,axis?l:w,axis?w:l,y,color,uv)
  }
  const wall=(key,d,u,z,y,h,color,uv)=>g.quad(key,pt(d,y,u),pt(d,y,z),pt(d,h,z),pt(d,h,u),color,uv)
  return {pt,box,floor,wall}
}
// A plinth with a grainy top, iron palings and recessed residential fronts
// sit behind the road. Keep the street-facing rail flush with the limit.
export function boundary(g,r,side,start,end,density=1){
  const {box,floor,pt,wall}=side
  const mid=(start+end)/2,length=end-start
  floor('bed',3.15,mid,5.87,length,.023,0xafad77,[.01,.03,3,length*.49])
  const n=Math.ceil(length/3.15),bay=length/n
  for(let i=0;i<n;i++){
    const u=start+bay*(i+.5)
    const shade=tint(0xd0c6ad,.9+r()*.15)
    box('basic',.194,.3,u,.274,.6,bay-.007,shade)
    box('paving',.156,.098,u,.267,.193,bay-.005,0x807770,stone)
    box('paving',.169,.553,u,.296,.157,bay-.004,0xafa79c,pavers)
    box('paving',.167,.633,u,.333,.036,bay-.005,0xdfd6c4,stone)
    const bars=tint(0x3a4243,.84+r()*.236)
    for(const y of [.737,1.518,1.64])box('basic',.143,y,u,.047,.044,bay,bars)
    for(let j=1;j<20;j++){
      const x=u+bay*(j/20-.5)
      box('ironwork',.148,1.15,x,.026,.999,.024,j%4?bars:0x3f4140)
      if(j%5===0)box('ironwork',.149,1.489,x,.054,.09,.056,0x665a42)
    }
    const k=u-bay/2
    box('basic',.187,.925,k,.347,1.85,.341,shade)
    box('paving',.183,.167,k,.362,.33,.358,0x8e8883,stone)
    box('paving',.205,1.844,k,.41,.089,.394,0xa69d91,stone)
    if(i%3===0){
      box('basic',.193,1.957,k,.14,.15,.142,0x393631)
      box('basic',.192,2.022,k,.163,.111,.166,0xc2baa4)
      box('basic',.186,2.09,k,.228,.033,.217,0x413d37)
    }
    for(let j=0;j<4;j++){
      const v=pt(.79+r()*.443,.05,u+(j-1.5)*bay/4)
      shrub(g,r,...v,.76+r()*.38)
    }
    if(i%3===1&&density){
      const [x,,z]=pt(1.42,0,u-.61+r())
      greenery(g,r,x,z,.79+.294*r())
    }
  }
}
function shrub(g,r,x,y,z,h){
  for(let j=0;j<4;j++){
    const a=r()*3.142,bx=.672*Math.cos(a),bz=.672*Math.sin(a),off=r()*.145
    const v=r()>.41?.005:.505
    g.quad('hedge',[x-bx,y,z-bz],[x+bx,y,z+bz],[x+bx,h+off,z+bz],[x-bx,h+off,z-bz],
      tint(0x98a564,.677+.258*r()),[.505,v,.992,v+.484])
  }
}
export function apartments(g,r,side,lo,hi,d=6.7,varied=false,roof=null){
  const {box,wall}=side
  const n=Math.ceil((hi-lo)/17),bay=(hi-lo)/n
  for(let i=0;i<n;i++){
    const z=lo+bay*i,mid=z+bay/2,b=d+.71*r()
    const h=16.1+3.1*Math.floor(r()*2)
    const hue=tint(0xd2cdc1,.799+r()*.185)
    box('roof',b+4.07,h/2,mid,8.04,h,bay-.039,0x9d9281)
    roof?.(g,side,z,bay,b,h)
    if(varied){
      // The atlas contains four columns and eight floors. Offset the
      // source row and the blind positions independently for each flat.
      for(let k=0;k<6;k++)for(let j=0;j<4;j++){
        const u=(j+(i%2)*2)%4*.25,v=((k+i*3+5*j+Math.floor(2*r()))%8)*.125
        const a=z+bay*j/4,floor=h*k/6
        wall('apt',b,a,a+bay/4+.001,floor,floor+h/6+.002,
          tint(k%3?0xd1d2cd:0xe1d9cd,.749+.25*r()),[u+.004,v+.003,u+.246,v+.122])
        if(r()<.238)box('basic',b-.027,floor+h/9,a+bay*.125,.087,.042,bay*.224,0x777776)
      }
    }else wall('apt',b,z,z+bay,0,h,tint(0xe0ded4,.91+r()*.05),[.008,.011,.991,.99])
    for(let j=0;j<5;j++){
      const x=z+bay*j/4
      box('basic',b-.115,h*.5,x,.353,h,.174,hue)
      if(j>1)for(let k=1;k<=6;k++){
        const y=h*k/6.08
        box('basic',b-.314,y,x-bay/8,.659,.136,bay/4-.116,hue)
        if(k<6)box('basic',b-.592,y+.785,x-bay/8,.043,.064,bay/4-.127,0x414540)
      }
    }
    box('basic',b+.048,h,mid,.49,.46,bay,i===0?0x8e8984:0xb3ab99)
    box('paving',b-.142,.275,mid,.316,.55,bay,0x989181,stone)
  }
}
function garden(g,r,side,start,end,south){
  const {floor,pt,box}=side,mid=(start+end)/2,length=end-start
  // The inside corner stone belongs entirely to the southern arm.
  const xo=start+(south?0:.17)
  box('basic',.091,.056,(xo+end)/2,.143,.11,end-xo,0x49423a)
  for(let k=xo;k<end;k+=1.03){
    const l=Math.min(end-k,1.03)
    const c=tint(0xd5cebf,.98+r()*.18)
    box('paving',.085,.0725,k+l/2,.17,.145,l-.004,c,stone)
    box('paving',.178,.062,k+l/2,.019,.128,l-.003,0x777269,stone)
  }
  const corner=start+1.08
  for(let k=start+(south?0:1.08);k<end;k+=1.94){
    const l=Math.min(end-k,1.94)
    floor('paving',.627,k+l/2,.906,l,.127,tint(0xc7c2b7,.96+r()*.13),pavers)
  }
  for(let k=corner;k<end;k+=1.252){
    const l=Math.min(end-k,1.252)
    box('paving',1.062,.206,k+l/2,.186,.39,l-.004,0xadaba1,stone)
    box('paving',1.071,.394,k+l/2,.23,.051,l-.004,tint(0xe4dcd0,.86+r()*.18),pavers)
  }
  floor('bed',3.59,mid+(south?0:3.04),4.96,length-(south?0:6.08),.128,0x8c905a,[0,0,2.14,length*.528])
  for(let k=corner+.52;k<end;k+=.78){
    const [x,y,z]=pt(1.56+r()*.31,.18,k)
    shrub(g,r,x,y,z,.858+.355*r())
  }
  for(let k=corner+(south?5.38:3.99);k<end;k+=7.62){
    const [x,,z]=pt(2.92+r()*.42,0,k)
    greenery(g,r,x,z,.902+r()*.19)
  }
}
// A circular bollard with a single amber reflective sleeve. The upper
// surface is the aim point. Facets include the 45 degree radial sample.
export function bollard(g,x,z,h=.93,band=.814,r=.08){
  const blank=0x232526
  const section=(a,b,d,e,t)=>g.rod([x,a,z],[x,b,z],d,e,t,24)
  section(.125,.166,r*1.42,r*1.42,0x353738)
  section(.166,.219,r*1.232,r,blank)
  section(.219,band-.082,r,r,blank)
  section(band-.082,band+.082,r+.002,r+.002,0xffc024)
  section(band+.082,h,r,r,blank)
  section(h,h+.023,r,r*.78,0x262522)
  section(h+.023,h+.028,r*.78,.0005,0x3c3c3a)
  for(const a of [0,Math.PI/2,Math.PI,1.5*Math.PI]){
    const i=x+1.19*r*Math.sin(a),j=z+1.19*r*Math.cos(a)
    g.rod([i,.16,j],[i,.182,j],.0078,.0069,0x827667,6)
  }
}
export function residentialCorner({edge,outer,boll}){
  return args=>{
    const g=outdoorsKit(args),r=random(581)
    g.floor('asphalt',16,16,60,60,0,0x9da0a0)
    for(const axis of [0,1]){
      const far=strip(g,axis,outer,-1),near=strip(g,axis,edge,1)
      boundary(g,r,far,outer,37)
      apartments(g,r,far,outer-9,42,5.19)
      garden(g,r,near,edge,37,axis===0)
      apartments(g,r,near,edge+5.217,41,5.6)
      const wall=strip(g,!axis,34,1)
      apartments(g,r,wall,-12,19,2.35)
      for(let i=0;i<16;i++){
        const u=i*2.21+3.24
        near.floor('paint',-.175,u,.063,2.204,.003,0xe1c17c)
      }
      for(const u of [5.7,16.2,24.2]){
        const [x,,z]=far.pt(-.636,0,u)
        g.floor('cover',x,z,.726,.726,.003,0xb2ada3,cover)
      }
    }
    shrub(g,random(37),edge+1.56,.13,edge+1.54,.978)
    bollard(g,boll.x,boll.z,boll.h,boll.band,boll.radius)
    return g.finish()
  }
}
