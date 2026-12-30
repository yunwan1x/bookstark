import {cell,rand} from '../city/geom.js'
import {shopBay,shopDetails} from '../city/building-plan.js'
import {condenser} from '../city/building-facade.js'
import {shopFixtures} from './frontage-plan.js'
import {shopInterior} from './shop-interior.js'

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
  const shades=[0xdbc5aa,0xb7c2c5,0xadb5ad,0xc5b6a2]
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
      // Roller blinds sit behind the balcony rails. Crop the same slats
      // at a fixed pitch as the amount of exposed glass changes.
      const down=rand(s+17*k,j+93)
      if(j<5&&down<.26){
        const drop=.48+down*4.85,top=base+(balcony?2.58:2.73)
        const [l,bottom,r,,,t]=cell(7,3)
        const low=t-(t-bottom)*drop/2
        const shift=(k%2?.046:-.046)*pitch
        const center=u+shift,span=pitch*.66
        f.panel('kit',center,top-drop*.5,d-.084,span,drop,[l,low,r,low,r,t,l,t],
          shades[Math.floor(rand(s-k,j+61)*4)])
        f.panel('trim',center,top-drop,d-.095,span+.035,.047,undefined,metal)
      }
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

// The lobby photograph includes a revolving door under a bronze hood.
// Follow its arc with a real fascia and a shaded return so the edge stays
// visible when approaching along the street. Keep it inside the jamb line.
function lobbyDoor(b,f,u,width){
  // On the 3.14 m retail frontage, a full-height photo would make the
  // opening just 1.69 m high. Crop the upper mezzanine, keeping the sill.
  const {uv}=b.parts.get('shop'),tile=cell(4,2,4)
  for(let i=0;i<uv.length;i+=8)if(uv[i]===tile[0]&&uv[i+1]===tile[1])
    uv[i+5]=uv[i+7]=tile[1]+(tile[5]-tile[1])*.8
  const radius=width*.169,point=f.point,low=2.29,high=2.49
  const at=(t,y,edge)=>point(u+radius*t,y,edge?-.061-.216*(1-t*t):-.031)
  for(let i=-2;i<2;i++){
    const l=i/2,r=l+.5
    b.quad('trim',at(l,low,true),at(r,low,true),at(r,high,true),at(l,high,true),0x977b54)
    for(const h of [low,high])
      b.quad('trim',at(l,h,true),at(r,h,true),at(r,h,false),at(l,h,false),h===high?0x8a775f:0x322e25)
  }
  for(const side of sides){
    f.panel('trim',u+side*radius,1.737,-.084,.074,3.105,undefined,0x4d4334)
    f.panel('trim',u+side*radius*.46,1.238,-.223,.054,2.115,undefined,0x64513b)
  }
}

// Dress the three existing concrete jambs at the same depth. The top
// transom stays above the entrance and behind the awning and lightbox.
function shopReturns(b,f,site){
  const {width:w,s}=site,{split}=shopBay(site,1)
  const stone=rand(s,45)<.5
  const jamb=stone?0xe0d6c3:0x9faaa9
  const base=stone?0x8f8881:0x5d686f
  // Cap just the exposed lip above the sign, leaving its full face open.
  if(rand(s,64)<.69)f.panel('trim',0,4.269,-.358,w+.22,.147,undefined,
    stone?0x887567:0x52636b)
  for(const x of [-w*.5+.152,split,w*.5-.152]){
    f.panel('kit',x,1.944,-.314,.305,2.706,cell(stone?3:4,3),jamb)
    f.panel('trim',x,.402,-.32,.312,.386,undefined,base)
  }
  for(const side of sides){
    const {u,width,n,shutter,pickup}=shopDetails(site,side)
    if(shutter||pickup)continue
    if(n===4){
      lobbyDoor(b,f,u,width)
      continue
    }
    if(rand(s,side+101)<.37)continue
    const metal=n===0||n===7?0x765336:0x38464a
    const height=2.617+rand(s,side+108)*.157
    f.panel('trim',u,height,-.197,width,.081,undefined,metal)
    for(const side of sides)f.panel('trim',u+side*.228*width,(height+3.21)*.5,
      -.189,.067,3.21-height,undefined,metal)
  }
}

// The training route streams individual models. For the continuous map
// keep the same occupied windows and leave the doorways clear, but bake
// the furniture into the plot, including its returns seen from the car.
function shop(b,f,site,props){
  const {box,point:p}=f,oak=0x9b704b,iron=0x3a3933
  shopReturns(b,f,site)
  let basket=0
  for(const {name,u,d,dir,k,width,depth} of shopFixtures(site,props)){
    if(name==='flowers'){
      // Two different baskets cut from the flower shop's own display.
      const a=.033+.068*basket++,z=a+.063
      for(const sign of sides){
        const x=u+sign*.213
        b.quad('trim',p(x,.59,d-.17),p(x,.59,d+.17),p(x,.95,d+.164),p(x,.76,d-.18),0x735238)
      }
      b.quad('shop',p(u-.215,.727,d-.18),p(u+.215,.727,d-.18),p(u+.215,.986,d+.164),
        p(u-.215,.986,d+.164),0xffedde,[a,.058,z,.058,z,.123,a,.123])
      box(u,.664,d-.18,.441,.154,.039,oak)
    }else if(name==='table'||name==='chair'){
      const chair=name==='chair',w=depth,y=chair?.634:.9
      box(u,y,d,w,.056,w,oak)
      box(u,(y+.182)/2,d,.067,y-.238,.067,iron)
      box(u,.232,d,w*.69,.044,w*.65,iron)
      if(chair){
        box(u+dir*.18,.785,d,.045,.327,.081,iron)
        box(u+dir*.18,1.014,d,.057,.163,.39,oak)
      }
    }else if(name==='bench'){
      for(const x of [u-.605,u+.605])box(x,.422,d,.093,.424,.354,iron)
      for(const z of [-.145,0,.145])box(u,.66,d+z,width,.064,.131,oak)
    }else if(name==='bread'){
      const x=u
      // The two bread shelves share the photo behind the bakery window.
      box(x,.453,d,width-.01,.486,depth-.003,0x6f503a)
      for(const side of sides)box(x+side*.719,.964,-.504,.052,.792,.443,oak)
      for(let i=0;i<2;i++){
        const y=.665+.326*i,a=.047+i*.249
        const h=i?.827:.79
        b.quad('shop',p(x-.69,y,-.703),p(x+.69,y,-.703),p(x+.69,y+.287,-.291),p(x-.69,y+.287,-.291),
          0xffedce,[a,h,a+.129,h,a+.129,h+.034,a,h+.034])
        box(x,y,-.704,1.419,.094,.066,oak)
      }
    }else if(name==='menu'){
      const x=u
      // A folding menu sits entirely on the stone threshold.
      const [l,y,r,,,t]=cell(k,4,10,.004)
      const point=(i,h,z)=>p(x+i,h,z+dir*i*.19)
      for(const side of sides){
        const at=(i,h)=>point(i,h,d+side*(1.27-h)*.197)
        b.quad('trim',at(-.308,.326),at(.308,.326),at(.308,1.266),at(-.308,1.266),0x343f38)
        for(const i of [-.316,.316])b.quad('trim',at(i-.023,.21),at(i+.023,.21),at(i+.023,1.27),at(i-.023,1.27),oak)
      }
      box(x,1.264,d,width,.059,.147,oak)
      const front=(i,h)=>point(i,h,d-.013-(1.27-h)*.197)
      b.quad('fascia',front(-.283,1.02),front(.283,1.02),front(.283,1.19),front(-.283,1.19),
        0xefe2c8,[l,y,r,y,r,t,l,t])
      for(let j=0;j<5;j++){
        const h=.921-.093*j,r=j%2?.117:.211
        b.quad('trim',front(-.219,h),front(r,h),front(r,h+.023),front(-.219,h+.023),0xcdb996)
      }
    }
  }
}

export const housingDetails={hedge,windows,shop,interior:shopInterior}
