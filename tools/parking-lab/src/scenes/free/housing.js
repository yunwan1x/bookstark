import {cell,rand} from '../city/geom.js'
import {condenser} from '../city/building-facade.js'

const sides=[-1,1]
function plant(b,f,u,y,d,w,h,kind){
  const p=f.point
  for(const k of sides){
    const a=u-w/2,z=u+w/2
    b.quad('leaf',p(a,y,d+k*w*.21),p(z,y,d-k*w*.21),p(z,y+h,d-k*w*.27),
      p(a,y+h,d+k*w*.27),k>0?0xb0b7a0:0xd3dac6,cell(kind,4,4,.002))
  }
}

function hedge(b,f,u,width){
  const p=f.point
  const soil=(j,k)=>p(u+j*width*.48,.56,-2.3+k*.89)
  b.quad('slab',soil(-1,-1),soil(-1,1),soil(1,1),soil(1,-1),0x4b4939)
  for(let i=0;i<7;i++){
    const x=u+width*((i+.5)/7-.5)
    plant(b,f,x,.492,-2.6+rand(i,u)*.67,1.52,.91+rand(u,i)*.57,i%3?6:10)
    if(i%2)plant(b,f,x+.21,.51,-2.92,1.13,.51,11)
  }
}

// A sill, a return and a shaded soffit. The facade closes the back.
function ledge(b,f,u,y,d,width,out,thick,tone){
  const a=u-width/2,z=u+width/2,t=y+thick,p=f.point,x=d-out
  f.panel('trim',u,y+thick/2,x,width,thick,undefined,tone)
  b.quad('trim',p(a,y,d),p(z,y,d),p(z,y,x),p(a,y,x),0x595957)
  b.quad('trim',p(a,t,d),p(z,t,d),p(z,t,x),p(a,t,x),tone)
  for(const v of [a,z])b.quad('trim',p(v,y,d),p(v,t,d),p(v,t,x),p(v,y,x),tone)
}

// The source contains two homes per floor and four storeys. Keep the
// mullions on the original grid while varying whole interiors by address.
function windows(b,f,site,w,d,y){
  const {s,plan:{kind,levels,form}}=site
  const garden=form==='garden',balcony=form==='loggia'
  const [l,lo,r,,,hi]=cell(kind,2)
  const pitch=w/4,h=3.12,metal=kind===1?0x909699:0x4a5356
  const colours=[0xc2c5c3,0xabbac5,0xede6da,0xfdf4e4,0xdcdedc,0xe6edf2]
  const at=f.point
  for(let j=0;j<levels;j++){
    const base=y+j*h
    for(let k=0;k<4;k++){
      const u=(k-1.5)*pitch
      const a=l+k%2*(r-l)/2,z=a+(r-l)/2
      const row=Math.floor(rand(s+k*13,j+51)*4)
      const low=lo+row*(hi-lo)*.25,top=low+(hi-lo)*.25
      const tint=colours[Math.floor(rand(s+3*k,j+6)*colours.length)]
      f.panel('blocks',u,base+h/2,d-.052,pitch,h,[a,low,z,low,z,top,a,top],tint)
      const {c}=b.parts.get('blocks')
      for(let i=c.length-6;i<c.length;i++)c[i]*=balcony?.62:.78
    }
    if(j>4)continue
    for(const sign of sides){
      const inset=garden?1.61:form==='mansion'?.93:.31
      const width=w*.5-inset-.38,u=sign*(inset+width*.5)
      const apron=balcony?d-1.086:d-.49
      if(!balcony){
        ledge(b,f,u,base+.14,d-.05,width,.46,.127,kind===2?0xa19181:0xafb2b5)
        // At the outer corners the rail returns to the masonry.
        for(const x of [u-width/2,u+width/2]){
          b.quad('trim',at(x,base+1.16,apron),at(x,base+1.22,apron),
            at(x,base+1.22,d),at(x,base+1.16,d),metal)
        }
      }
      const rail=base+(balcony?1.093:1.16)
      f.panel('trim',u,rail+.026,apron-.02,width,.052,undefined,metal)
      for(let k=-2;k<=2;k++)f.panel('trim',u+k*width*.248,rail-.462,apron-.024,.039,.945,undefined,metal)
      const box=rand(s+sign*3,j+35)
      if(box<.42&&form!=='brick'){
        const pos=u+sign*(width*.28-1.53*rand(j+s,sign))
        const bottom=base+(balcony?.19:.258)
        f.box(pos,bottom+.126,apron+.194,1.18,.267,.338,box<.25?0x8d5a42:0x62615a)
        for(const k of [-1,0,1])plant(b,f,pos+k*.348,bottom+.241,apron+.167,.63,
          .45+.375*rand(s+j,k),k?14:6)
      }
    }
  }
  // Exterior pipe and a few wall-mounted condensers in one service stack.
  // Older brick units already carry their own equipment.
  if(form==='brick')return
  const side=rand(s,24)>.5?1:-1
  const edge=side*(w/2-.23)
  f.box(edge,y+levels*h/2,d-.413,.095,levels*h,.104,0x86857e)
  for(let j=0;j<Math.min(5,levels);j++){
    const base=y+j*h
    f.panel('trim',edge,base+1.57,d-.475,.136,.053,undefined,0x474c50)
    if(j&&rand(s,j+19)<.46){
      const x=edge-side*.796
      condenser(f,x,base+2.54,d-.061)
      f.box(edge-side*.18,base+2.465,d-.322,.34,.059,.064,0xb2aa98)
    }
  }
}

export const housingDetails={hedge,windows}
