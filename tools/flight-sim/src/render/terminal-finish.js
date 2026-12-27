import * as T from 'three'
import {mesh} from './primitives.js'
import {surfaceBatch} from './structures.js'

// One shared atlas of original wayfinding lettering, with separate geometry
// for the mounting panels. Local u follows a frontage, v goes into the hall.
export function buildingSigns(root,dusk){
  const atlas=document.createElement('canvas')
  atlas.width=1024;atlas.height=1024
  const ctx=atlas.getContext('2d'),sheets=surfaceBatch(),cache=new Map()
  function sign(p,u,y,v,w,h,text,color='#e8edef',bg='#16334b'){
    if(!cache.has(text)){
      const row=cache.size
      cache.set(text,row)
      ctx.fillStyle=bg
      ctx.fillRect(0,row*64,1024,64)
      ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.save()
      ctx.translate(512,row*64+33)
      ctx.scale(16*h/w,1)
      ctx.font='bold 43px Arial, sans-serif'
      ctx.fillText(text,0,0,59*w/h)
      ctx.restore()
    }
    const t=1-(cache.get(text)+.03)/16,b=t-.94/16
    const a=p(u-w/2,y-h/2,v),d=p(u+w/2,y-h/2,v),f=p(u,y,v+1)
    const direct=(f[0]-a[0])*(d[2]-a[2])-(f[2]-a[2])*(d[0]-a[0])>0
    const l=direct?.003:.997,r=1-l
    sheets.quad(a,d,p(u+w/2,y+h/2,v),p(u-w/2,y+h/2,v),0xffffff,[l,b,r,b,r,t,l,t])
  }
  function finish(){
    const tex=new T.CanvasTexture(atlas)
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
    mesh(root,sheets.geometry(),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,color:dusk?0xffecd1:0xe4ecf2}))
  }
  return {sign,finish}
}

const pearl=0xe3e5e2,iron=0x465967,slate=0x243b4c,metal=0x9aa7b0
export function frontage({p,base,bay,count,depth,level,main,hk,parts,wing,high}){
  const {beams,solids,lights,dusk,sign}=parts
  const beam=(a,b,w,c)=>beams.push([a,b,w,c])
  const block=(u,y,v,w,h,d,c,glow=false)=>{
    const rotated=p(0,0,0)[0]===p(0,0,1)[0]
    ;(glow?lights:solids).push([...p(u,y,v),rotated?w:d,h,rotated?d:w,c])
  }
  const len=bay*count
  for(let i=0;i<count;i++){
    const a=i*bay,mid=a+bay/2
    // Built-up rooflights with an insulated curb, two rows of panes and
    // transverse caps. Offset them at the service joints on long piers.
    const edge=bay/12
    const h=level(.5)
    const runs=high?4:main?3:2
    for(let j=0;j<runs;j++){
      const start=depth*j/runs+3,end=depth*(j+1)/runs-3,l=end-start
      if((wing||!hk)&&((i+j)%3===1))continue
      block(mid,h+.28,start+l/2,edge*1.05,.62,l,iron)
      const lit=dusk&&(i+2*j)%4!==1
      block(mid,h+.64,start+l/2,edge,.16,l,lit?((i+j)%3?0x99784e:0x70818b):hk?0x688e9e:0x406880,lit)
      for(const k of [-1,0,1])block(mid+k*edge/2,h+.76,start+l/2,.145,.18,l,pearl)
      const panes=Math.ceil(l/5.1)
      for(let m=0;m<=panes;m++)block(mid,h+.77,start+m*l/panes,edge+.24,.175,.135,pearl)
    }
    block(a,base+.32,depth/2,1.39,.64,depth+13,metal)
    block(a,base+.685,depth/2,.93,.08,depth+13,iron)
    // Thin seams following the direction of fall keep distant roofs legible.
    for(const t of [1,2,4,8,10,11]){
      const left=a+t*bay/12,y=level(t/12)
      block(left,y+.066,depth/2-1.5,.119,.137,depth+14,0xb2bcc2)
    }
    // Shadow reveals, intermediate mullions and the baggage-service level.
    const floor=base*.58
    block(mid,4.34,-.62,bay,.32,1.3,iron)
    block(mid,4.52,-.82,bay,.18,1.65,pearl)
    block(mid,floor-.53,-.58,bay,.42,1.16,slate)
    block(mid,floor+.38,-.65,bay,.16,1.34,pearl)
    if(!hk){
      block(mid,base-2,-.8,bay,1.62,1.75,pearl)
      block(mid,base-3.02,-.91,bay,.28,1.92,iron)
      block(mid,floor,-1,bay,1.17,2.21,pearl)
    }
    if(wing){
      // A different section for the remote pier, rather than a scaled T1.
      for(const k of [-1,1])block(mid+k*bay*.266,base+1.04,depth*.56,6,1.6,depth*.7,0xbec8cb)
      block(mid,base-1.1,-2.1,bay,1.02,4.65,pearl)
      block(mid,base-1.65,-2.2,bay,.15,4.8,iron)
    }
    for(let n=0;n<12;n++){
      const u=a+n*bay/12
      const end=level(n/12)-1.19
      block(u,(end+4.54)/2,-.18,.138,end-4.54,.39,0x8295a1)
      if(!n||n===6)block(u,(end+4.54)/2,-.42,.33,end-4.54,.77,pearl)
      if((n+i)%4===0&&dusk)block(u+bay/24,4.27,-1.32,2.89,.079,.17,0xffecc1,true)
    }
    if(main||high){
      for(const t of [.18,.82]){
        const u=a+t*bay
        block(u,2.02,-.13,9.7,4.04,.31,0x303e46)
        block(u,1.91,-.34,8.78,3.83,.19,0x89939a)
        for(let j=1;j<10;j++)block(u,.37*j,-.449,8.71,.047,.035,0x56656e)
        block(u,2.64,-.48,8.73,.41,.051,slate)
        for(let j=-2;j<=2;j++)block(u+j*1.65,2.64,-.524,1.44,.31,.047,dusk?0xffdd98:0x365366,dusk)
        for(const k of [-1,1]){
          block(u+k*4.68,2,-.37,.31,4,.56,metal)
          for(let j=0;j<5;j++)block(u+k*4.68,.18+.3*j,-.677,.3,.295,.062,j%2?slate:0xf7b22a)
        }
        block(u,4.01,-.57,9.54,.52,.82,iron)
        sign(p,u,4.02,-1.015,2.85,.491,'SERVICE','#f7d168')
      }
    }
    // Bent end plates and genuine depth under the cantilever.
    if(hk&&main)for(let j=0;j<12;j++){
      const l=a+j*bay/12,r=l+bay/12,y=level(j/12),z=level((j+1)/12)
      beam(p(l,y-.65,-9.06),p(r,z-.65,-9.06),.46,pearl)
      beam(p(l,y-2.92,-6.75),p(r,z-1.11,-5.21),.17,iron)
      beam(p(l,y-.55,-9.22),p(l,y-.56,-9.54),.19,metal)
      if(dusk)beam(p(l,y-1.23,-8.07),p(r,z-1.23,-8.07),.128,pearl)
    }
  }
  if(main){
    const reverse=(u,y,v)=>p(v,y,u)
    // Airside end wall above the walkable lobby. Keep the entrance open.
    for(const [y,h,d,c] of [[4.9,.33,3.11,iron],[5.18,.29,3.4,pearl],[base-.89,1.31,2.68,pearl]]){
      block(-d/2,y,depth/2,d,h,depth,c)
    }
    for(let j=0;j<4;j++){
      const v=depth*(j+.5)/4
      block(-1.6,base*.57,v,1.28,.94,depth/4,slate)
      if(dusk)block(-2.26,base*.57-.42,v,.12,.085,depth/4-.57,0xffdda7,true)
    }
    if(hk){
      block(-1.57,base-3.35,99,1.1,3.42,72,slate)
      sign(reverse,99,base-3.35,-2.16,69,3.19,'HONG KONG INTERNATIONAL AIRPORT')
    }else{
      block(-1.5,base-2.4,123,1.8,5.6,55,pearl)
      sign(reverse,123,base-2.4,-2.49,39,5.49,'Terminal 2','#0b4e86','#e7eaed')
      block(len*.5,base+1.31,-1.48,84,5,3.2,pearl)
      sign(p,len*.5,base+1.31,-3.16,41,4.87,'Terminal 2','#0b4e86','#e7eaed')
    }
  }
}
