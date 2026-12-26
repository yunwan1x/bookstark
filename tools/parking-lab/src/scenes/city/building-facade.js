import {cell,rand} from './geom.js'
import {curtainUV} from './skyline.js'
import {roofGarden} from './building-garden.js'
import {schoolDoors} from './street-services.js'

// Elevations use metres seen from the pavement. Positive depth is inside
// the site. Return faces, roof furniture and awnings use the same tangent.
const pairs=[-1,1]
const limestone=0xd9d6cd,metal=0x465761
const cladding=[0xd7d4cc,0xece9e3,0xc2d2de,0xab9785]

function returnWall(b,f,id,u,d,y,w,h,tint,uv){
  const p=f.point
  b.quad(id,p(u,y,d),p(u,y,d+w),p(u,y+h,d+w),p(u,y+h,d),tint,uv)
}

function roofPlant(b,f,u,d,y,w,t,colour){
  // Stair core and screened air intake. Its depth and location vary with
  // the roof span; the louvres face the street on the taller cabinets.
  const {box,panel,point:p}=f
  const h=w>4?2.16:1.04
  box(u,y+h/2,d,w,h,t,colour,'crown')
  box(u,y+h+.065,d,w+.18,.164,t+.18,metal,'crown')
  panel('kit',u,y+h*.49,d-t/2-.027,w*.75,h*.69,cell(7,3),0x64737b)
  const z=y+h+.171
  b.quad('kit',p(u-w*.4,z,d-t*.33),p(u+w*.4,z,d-t*.33),p(u+w*.4,z,d+t*.33),p(u-w*.4,z,d+t*.33),0xb3bbc0,cell(1,3))
}

function skylight(b,f,u,d,y,w,t){
  const {point:p,box}=f
  for(const k of pairs){
    const end=d+t*k*.5
    b.quad('towers',p(u-w/2,y,end),p(u+w/2,y,end),p(u+w/2,y+1,d),p(u-w/2,y+1,d),0xc4d6e1,curtainUV(2,w,1))
    b.quad('trim',p(u+w*k/2,y,d-t/2),p(u+w*k/2,y,d+t/2),p(u+w*k/2,y+1,d),p(u+w*k/2,y+1,d),metal)
    box(u,y+.035,end,w+.22,.13,.18,0x909ba0)
  }
  box(u,y+1,d,w+.22,.118,.18,0xb0bcc0)
}

// Rooflines visible from the high chase camera. Only the cap, coping and
// mechanical equipment need thickness; the inset roof is a single surface.
export function roof(b,f,w,front,back,high,variant,stone=limestone){
  const {box,point:p}=f,t=back-front,mid=(front+back)/2
  box(0,high+.14,mid,w+.29,.32,t+.27,stone,'crown')
  const y=high+.323
  b.quad('slab',p(-w*.485,y,front+.22),p(w*.485,y,front+.22),
    p(w*.485,y,back-.22),p(-w*.485,y,back-.22),0x889496,[0,0,w/4,0,w/4,t/4,0,t/4])
  if(variant===0){
    skylight(b,f,0,mid,y,w*.61,t*.51)
  }else{
    const dir=variant===1?-1:1
    roofPlant(b,f,dir*w*.213,mid+t*.106,y,w*.38,t*.42,stone)
    if(variant===2)roofPlant(b,f,-w*.226,mid,y,w*.194,t*.29,0x9babae)
  }
}

function pitchedRoof(b,f,w,front,back,y){
  const {point:p,box}=f,t=back-front,mid=(front+back)/2,h=y+1.93
  // Clay barrel tiles, a raised ridge and a pair of brick gables.
  for(const side of pairs){
    const eave=mid+side*(t*.5+.48)
    for(let i=-2;i<2;i++){
      const a=i*(w+.36)/4,z=a+(w+.36)/4
      b.quad('kit',p(a,y,eave),p(z,y,eave),p(z,h,mid),p(a,h,mid),0xccb6a8,cell(5,3))
    }
    const u=side*w*.5
    b.quad('kit',p(u,y-.02,front),p(u,y-.02,back),p(u,h,mid),p(u,h,mid),0xad978c,cell(8,3))
    box(0,y-.045,eave,w+.35,.143,.17,0x5b5149)
  }
  box(0,h,mid,w+.36,.175,.235,0x664b3f)
}

export function condenser(f,u,y,d){
  f.box(u,y,d-.224,1.012,.806,.46,0xbdbcb5)
  f.panel('kit',u,y,d-.469,1.012,.806,cell(2,3),0xf0f0e8)
  f.box(u,y-.436,d-.218,1.175,.078,.566,0x777778)
}

function housingSkin(b,f,w,d,front,y,levels,kind,campus){
  const span=d-front,height=levels*3.12
  const stone=[0xd3c7b2,0xe8e4dc,0xc8ab98,0xc6cbce][kind]
  f.box(0,y+height/2,front+span/2,w,height,span,stone,'wall')
  for(let i=0;i<levels;i+=4){
    const n=Math.min(4,levels-i),h=n*3.12,z=y+i*3.12
    const uv=cell(kind,2)
    uv[5]=uv[7]=uv[1]+.49*n/4
    for(const k of pairs){
      if(!campus)f.panel('blocks',k*w*.25,z+h*.5,front-.052,w*.5,h,uv)
      returnWall(b,f,'blocks',k*(w*.5+.045),front,z,span,h,0xdce6ea,uv)
    }
  }
  return stone
}

function classrooms(f,s,w,front,y,levels){
  const {box,panel}=f
  const pitch=w*.242
  for(let j=0;j<levels;j++){
    const base=y+j*3.12
    for(let i=-2;i<2;i++){
      if(j===0&&s===756&&Math.abs(i+.5)<1)continue
      const u=(i+.5)*pitch
      // Use just the upper lights and blinds. A deep sill and solid wall
      // below each bay hide the full-height apartment windows.
      const row=(s/18+i+j)%4
      const x=(j+i)%2?.268:.036,v=.971-row*.127
      panel('blocks',u,base+1.96,front-.062,pitch-.59,1.585,
        [x,v-.066,x+.207,v-.066,x+.207,v,x,v],0xdeedf3)
      box(u,base+1.107,front-.126,pitch-.48,.146,.27,limestone)
    }
    if(j)box(0,base,front-.26,w,.209,.92,limestone)
  }
  for(let i=-2;i<=2;i++){
    const bottom=y+(i===0&&s===756?3.12:0),h=y+levels*3.12-bottom
    box(i*pitch,bottom+h/2,front-.134,.432,h,.66,0x9c5c48)
  }
  if(s===756){
    schoolDoors(f,pitch*2-.434,front)
    panel('fascia',0,y+levels*3.12-.86,front-.491,w*.59,1.16,cell(24,4,10))
  }
}

function balconies(b,f,w,front,y,levels,kind){
  const {box,panel}=f,span=w*.431
  const uv=cell(1,2)
  uv[1]=uv[3]=uv[1]+.001
  uv[5]=uv[7]=uv[1]+.027
  const rim=kind===1?0xe7e4db:0x636b74
  // A real projection and side parapets keep the rail silhouettes when
  // the driver looks along the street rather than straight at a facade.
  for(const side of pairs){
    const u=side*w*.247
    for(let j=0;j<levels;j++){
      const a=y+j*3.12
      box(u,a+.106,front-.523,span,.209,1.11,rim)
      panel('blocks',u,a+.649,front-1.086,span-.053,.92,uv,0xb4c6d0)
      for(const k of pairs)returnWall(b,f,'blocks',u+k*(span*.5-.023),front-1.08,a+.191,1.038,.92,0xabb9bf,uv)
    }
  }
}

export function apartments(b,f,site,plan,bottom,front,details){
  const {s,side,width,depth}=site,{kind,form,levels}=plan
  const {box,panel}=f
  const w=width-front*.21,h=levels*3.12,top=bottom+h
  const stone=housingSkin(b,f,w,depth,front,bottom,levels,kind,form==='school'||!!details)
  if(details&&form!=='school')details.windows(b,f,site,w,front,bottom)
  const mid=bottom+h/2
  if(form==='brick'){
    for(const k of [-1,0,1]){
      const u=k*(w*.5-.196)
      box(u,mid,front-.064,.398,h,.26,0x865946)
      for(let i=0;i<levels;i++)panel('kit',u,bottom+(i+.5)*3.12,front-.206,.39,3.12,cell(8,3),0xccb5aa)
    }
    const sign=rand(s,side)>.5?-1:1
    box(sign*.315,mid,front-.172,.087,h,.084,0x9e9182)
    for(let i=0;i<levels;i+=2)condenser(f,sign*w*.243,bottom+.755+i*3.12,front)
    if(rand(s,3)>.38)return pitchedRoof(b,f,w,front,depth,top)
  }else if(form==='school'){
    classrooms(f,s,w,front,bottom,levels)
  }else if(form==='loggia'){
    balconies(b,f,w,front,bottom,levels,kind)
    box(0,mid,front-.31,.529,h,.78,stone)
  }else{
    // A full-height stair bay breaks the line of the two apartment wings.
    const bay=form==='garden'?3.21:1.82
    box(0,mid+.409,front-.26,bay,h+.816,.73,stone)
    panel('towers',0,mid+.253,front-.644,bay-.51,h-.11,curtainUV(3,bay,levels))
    for(const k of pairs)box(k*(w*.5-.19),mid,front-.144,.38,h,.48,stone)
    if(form==='garden'){
      for(let i=0;i<levels;i+=2)box(0,bottom+i*3.12+.083,front-.21,w,.187,.73,stone)
      panel('shop',0,bottom+1.91,front-.663,bay-.32,3.24,cell(4,2,4))
    }
  }
  const roofStyle=form==='school'?(s===756?0:s%36?1:2):Math.floor(rand(s,52)*3)
  roof(b,f,w,front,depth,top,roofStyle,stone)
  if(form==='garden'||form==='school'&&s%36===0)
    roofGarden(b,(u,y,d)=>f.point(u,top+.317+y,front+1.234+d),w*.78,s)
}

export function entranceHall(b,f,site,plan){
  const {box,panel}=f,{width:w,depth}=site
  const atrium=plan.form==='atrium',h=atrium?6.57:5.84
  const stone=atrium?0xd3b18c:cladding[plan.kind]
  const centre=w*.46
  box(0,(h-.56)/2,depth/2,w,h+.56,depth,0x515c63,'wall')
  panel('towers',0,h/2,-.038,w,h,curtainUV(plan.kind,w,1.5))
  panel('shop',0,2.08,-.106,centre,3.96,cell(4,2,4))
  for(const k of pairs){
    returnWall(b,f,'towers',k*(w*.5+.035),0,.138,depth,h-.138,0xb5c7d2,curtainUV(plan.kind,depth,1.5))
    box(k*(centre*.5+.116),2.174,-.157,.255,4.24,.45,0xb2ac98)
    box(k*(w/2-.34),h/2,-.186,.641,h,.681,stone)
  }
  box(0,h-.11,depth*.5-.082,w+.29,.265,depth+.72,stone)
  // The canopy clears the public footway. Its fascia is centred over the
  // revolving doors, with a warm strip visible from a low driving position.
  box(0,4.187,-.947,centre+2.2,.239,2.49,metal)
  box(0,4.063,-1.97,centre+1.8,.043,.13,0xffe4ac,'glow')
  box(0,4.858,-.241,centre+.939,1.144,.37,0x282f37)
  panel('fascia',0,4.866,-.443,centre+.806,1.028,cell(plan.sign,4,10))
  return h
}

// One UV run follows the entire folded frontage. Narrow return facets do
// not restart the full eight-pane photograph at every turn.
function glazedFront(b,f,profile,low,h,kind,levels){
  const p=f.point
  let u=kind*32
  for(let i=1;i<profile.length;i++){
    const [x,d]=profile[i-1],[z,t]=profile[i]
    const v=u+Math.hypot(x-z,d-t)/13
    b.quad('towers',p(x,low,d),p(z,low,t),p(z,low+h,t),p(x,low+h,d),0xffffff,
      [u,0,v,0,v,levels/4,u,levels/4])
    u=v
  }
}

function galleries(b,f,site,plan,bottom){
  const {width,depth}=site,{levels,kind}=plan
  const {box,point:p}=f
  const atrium=plan.form==='atrium',w=width-.26,r=w*.5
  const out=atrium?1.92:.91,d=atrium?1.43:1.055
  const h=levels*3.81
  const rim=atrium?0xb99c74:0xe0ded4
  const profile=[],n=atrium?3:2
  for(let i=-n;i<=n;i++)profile.push([r*i/n,d-out*(1-i*i/(n*n))])
  glazedFront(b,f,profile,bottom,h,kind,levels)
  box(0,bottom+h/2,(d+depth)/2,w-.1,h,depth-d,metal,'wall')
  for(const k of pairs){
    returnWall(b,f,'towers',k*r,d,bottom,depth-d,h,0xc5d2db,curtainUV(kind,depth-d,levels))
    box(k*r,bottom+h/2,d,.218,h,.256,rim)
  }
  // The projecting floor plates follow the curved glazing above the arcade.
  for(let j=0;j<=levels;j++){
    const y=bottom+j*3.81,t=j===levels?.55:.31
    for(let i=1;i<profile.length;i++){
      const [a,l]=profile[i-1],[c,r]=profile[i]
      b.quad('trim',p(a,y-.12,l-.265),p(c,y-.12,r-.265),p(c,y+t,r-.265),p(a,y+t,l-.265),rim)
      b.quad('trim',p(a,y+t,l-.265),p(c,y+t,r-.265),p(c,y+t,d+.187),p(a,y+t,d+.187),0x94a0a6)
      b.quad('trim',p(a,y-.12,l-.265),p(c,y-.12,r-.265),p(c,y-.12,d+.187),p(a,y-.12,d+.187),0x8d8680)
    }
  }
  roof(b,f,w,d,depth,bottom+h+.115,atrium?0:2,rim)
  roofGarden(b,(u,y,v)=>f.point(u,bottom+h+.44+y,d+1.072+v),w*.82,site.s)
}

export function commercial(b,f,site,plan,bottom){
  if(plan.form==='atrium'||plan.form==='gallery')return galleries(b,f,site,plan,bottom)
  const {s,side,width,depth}=site,{kind,levels}=plan
  const lobby=plan.form==='lobby'
  const front=lobby?.52:1.04+rand(s,2)*1.19
  const stone=cladding[kind]
  const {box,panel}=f
  const step=levels>=5&&rand(s,12)>.18?levels-2:0
  let y=bottom
  const direction=rand(s,side+33)>.5?-1:1
  for(const n of step?[step,2]:[levels]){
    const upper=y>bottom
    const w=width-(upper?3.92:.65),d=front+(upper?1.7:0),h=n*3.83
    const core=upper?direction*1.32:0,span=depth-d
    box(core,y+h*.5,d+span*.5,w-.08,h,span,stone,'wall')
    panel('towers',core,y+h*.5,d-.049,w,h,curtainUV(kind,w,n))
    for(const k of pairs){
      returnWall(b,f,'towers',core+k*w/2,d,y,span,h,0xc2d1da,curtainUV(kind,span,n))
      box(core+k*(w/2-.124),y+h/2,d-.151,.345,h,.52,stone)
    }
    if(lobby){
      // Projecting stone blade and an offset glass stair bay.
      const u=core+direction*w*.29
      box(u,y+h*.5,d-.366,1.46,h,.811,stone)
      panel('towers',u,y+h*.5,d-.792,1.066,h,curtainUV((kind+1)%4,1,n))
      for(let j=0;j<3;j++)box(core-direction*w*(.11+j*.135),y+h/2,d-.206,.154,h,.54,stone)
    }else if(kind===1||kind===3){
      for(let j=1;j<n;j++)box(core,y+j*3.83,d-.215,w+.16,.182,.788,0x9ca9a9)
    }else{
      for(let j=-1;j<=1;j++)box(core+j*w*.24,y+h/2,d-.224,.185,h,.52,stone)
    }
    y+=h
    if(step&&!upper){
      box(0,y+.122,d+span/2,w+.345,.29,span+.65,stone)
      roofGarden(b,(u,h,v)=>f.point(-direction*(w*.5-1.27)+v,y+.26+h,d+span/2+u),span*.84,s)
      y+=.25
    }else roof(b,{...f,
      point:(u,y,d)=>f.point(u+core,y,d),
      box:(u,...props)=>box(u+core,...props),
      panel:(id,u,...props)=>panel(id,u+core,...props)
    },w,d,depth,y,lobby?2:1,stone)
  }
}
