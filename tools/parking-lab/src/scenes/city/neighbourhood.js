import {shade} from './ground-shade.js'
import {apartments,commercial,condenser,entranceHall,roof} from './building-facade.js'
import {shopDetails,shopProps,shopBay,streetLot,parkPath} from './building-plan.js'
import {awning,gateServices,schoolWall,serviceSigns,takeoutShelf} from './street-services.js'
import {pose} from './route.js'
import {cell,offset,rand,sheet,label} from './geom.js'
import {foliage,foliageAt} from './greenery.js'
import {compound,entrance,school,lotAt,lotMid,kerb} from './lots.js'

const fascia=[
 ['麦香烘焙','BAKERY','#704735'],['邻里便利','24h','#10695e'],['骑迹单车','CYCLING','#295261'],['街角咖啡','COFFEE','#684335'],
 ['榆林公寓','公寓入口','#3f524d'],['百安大药房','健康服务','#107a68'],['四季花房','FLOWERS','#2f6736'],['江南小馆','本帮菜','#992f22'],
 ['禾田面包房','BAKERY','#b06331'],['惠民超市','生活馆','#ba3f36'],['巷口车行','配件 · 保养','#37424a'],['听雨茶室','TEA','#395442'],
 ['长青大厦','一层大堂','#475465'],['社区卫生站','门诊部','#357282'],['遇见花艺','FLORIST','#55823b'],['一碗牛肉面','面食','#803428'],
 ['南岸西点','PATISSERIE','#7d5162'],['家家便利','24h','#3765a1'],['滨河单车','租车 · 维修','#1c5969'],['半日闲','手冲咖啡','#373531'],
 ['滨河商务中心','东座','#37444f'],['仁和药店','药房','#187764'],['南岸花集','花艺设计','#964930'],['云间餐厅','DINING','#9d3922'],
 ['明珠路第二小学','小学部','#70443a'],['滨河花园','东 门','#444840'],null,null,
 ['地下车库','入口 IN','#204d61'],['明珠路站','地铁 03','#17605d'],['林荫步道','商业街','#46655c'],null,
 ['水岸名邸','南 门','#324045'],['绿洲花园','北 门','#36534c'],['江湾壹号','东 门','#344247'],['滨河公馆','南 门','#584d44'],
 ['云创中心','办公大堂','#304357'],['天际金融广场','金融服务','#424948'],['设计中心','DESIGN','#605448'],['星河广场','购物中心','#293847']
]

export function signboards(){
  return sheet(2048,1280,c=>{
    fascia.forEach((sign,i)=>{
      if(!sign)return // Reserved for serviceSigns.
      const [name,sub,bg]=sign
      c.save();c.translate(i%4*512,(i>>2)*128)
      c.fillStyle=bg;c.fillRect(0,0,512,128)
      const grad=c.createLinearGradient(0,0,0,128)
      grad.addColorStop(0,'#00000066');grad.addColorStop(.27,'#00000004')
      grad.addColorStop(.7,'#ffffff0a');grad.addColorStop(1,'#00000037')
      c.fillStyle=grad;c.fillRect(0,0,512,128)
      if(i%3===0||i>=32){
        c.fillStyle='#e7e1c64d';c.fillRect(12,12,488,2);c.fillRect(12,114,488,2)
      }else if(i%3===1){
        c.fillStyle='#f4e9dcb5';c.fillRect(14,31,5,66);c.fillRect(24,31,2,66)
      }
      c.shadowColor='#080b12cc';c.shadowOffsetY=3;c.shadowBlur=4
      label(c,name,204,61,61,i===7||i===24?'#f9dd91':'#fcf5df',334)
      if(i<24){
        // The mark at the outer end of a fascia is also the face of its
        // projecting sign. Both directions use the same lit atlas texels.
        const mark=['麦',i===9?'超市':'便利','单车','咖啡','大堂','药','花','食'][i%8]
        c.shadowBlur=0;c.shadowOffsetY=0
        c.fillStyle='#f4ebcb40';c.fillRect(379,20,2,88)
        label(c,mark,441,49,62,'#ffefd2',96)
        label(c,sub,441,96,20,'#fff0cf',99,600)
      }else label(c,sub,435,64,22,'#fff0cf',106,600)
      c.restore()
    })
    serviceSigns(c)
  })
}

// Coordinates along one facade, kept in one rigid frame on bends. Positive u
// goes right as viewed from the street, d recedes from the kerb.
function frontage(batch,s,side,x,scale=1){
  const p=pose(s,x)
  const point=(u,y,d)=>offset(p,side*d,y,-side*u*scale)
  const box=(u,y,d,w,h,t,c,m='trim')=>{
    const [x,y0,z]=point(u,y,d)
    batch.cuboid({x,y:y0,z,yaw:p.yaw},t,h,w*scale,c,m)
  }
  const panel=(mat,u,y,d,w,h,uv,tint=0xffffff)=>{
    const l=u-w/2,r=u+w/2,a=y-h/2,b=y+h/2
    batch.quad(mat,point(l,a,d),point(r,a,d),point(r,b,d),point(l,b,d),tint,uv)
  }
  // These details meet the wall at the back. Piers are capped by the
  // cornice and threshold, so only the exposed caps need faces.
  const projection=(mat,u,w,y,z,d,tint,top=false,bottom=false)=>{
    const l=u-w/2,r=u+w/2
    panel(mat,u,(y+z)*.5,d,w,z-y,undefined,tint)
    for(const x of [l,r])batch.quad(mat,point(x,y,0),point(x,y,d),point(x,z,d),point(x,z,0),tint)
    if(top)batch.quad(mat,point(l,z,0),point(r,z,0),point(r,z,d),point(l,z,d),tint)
    if(bottom)batch.quad(mat,point(l,y,0),point(r,y,0),point(r,y,d),point(l,y,d),tint)
  }
  const pavementHeight=u=>.154+pose(s-side*u*scale).y-p.y
  return {point,panel,box,projection,pavementHeight}
}
function parkingApron(b,s,side){
  for(let k=s-9;k<s+9;k++){
    const x=r=>kerb(r,side)+side*3.2,z=r=>lotMid(r,side)+side*2.4
    b.strip('pave',k,k+1,side>0?x:z,side>0?z:x,.155,0xc7c4bd,1,2.4)
  }
  for(const d of [-1,1])b.line(s-6.2,s+6.2,u=>lotMid(u,side)+d*1.26,.09,0xe7e3d6,'paint',.162)
  for(const k of [-6.2,0,6.2]){
    const u=s+k,x=lotMid(u,side)
    b.bar(u,x-1.26,x+1.26,.09,0xf3ecdf,.164)
  }
  for(const d of [-1,1]){
    b.box(s+d*7.2,lotMid(s,side),.49,1.8,.62,1.1,0x6a6059,'slab')
    b.box(s+d*7.2,lotMid(s,side),.89,1.68,.36,1,0x425f37,'grass')
  }
}
function gate(b,s,side,x,scale=1){
  const front=frontage(b,s,side,x,scale),{panel,box}=front
  const campus=school(s,side),brick=campus?0x974f41:0x455361
  for(const d of [-1,1]){
    box(4.3*d,2,0,.8,4.15,.86,0xdad9d1,'slab')
    box(4.3*d,1.408,-.439,.592,2.417,.07,brick)
    box(4.3*d,.359,-.042,.91,.43,.98,0x5c6260)
  }
  box(6.68,.8,.12,3.94,1.49,.55,brick)
  box(6.68,1.58,.12,4,.12,.71,0xdad3c2,'slab')
  box(0,4.1,.23,12,.36,2.15,0x5a5954)
  box(0,3.41,0,9.3,1.14,.77,brick)
  panel('fascia',0,3.42,-.406,7.74,1.07,cell(campus?24:compound(s,side)[2],4,10))
  box(0,.07,2.38,17.6,.18,6.2,0xd2d1cc,'slab')
  gateServices(b,front,s,campus)
}

// Sloped trays use a crop of the produce in the grocer's window.
function produceStand(b,f,u){
  const p=f.point
  f.projection('trim',u,1.884,.21,.646,-.859,0x72553b,true)
  for(let i=0;i<2;i++){
    const y=.638+i*.298,d=-.905+i*.38
    b.quad('shop',p(u-.903,y,d),p(u+.903,y,d),p(u+.903,y+.291,d+.4),p(u-.903,y+.291,d+.4),
      0xfff3cf,[.547,.802,.678,.802,.678,.846,.547,.846])
    f.box(u,y,d,1.885,.129,.054,0xac7c4b)
    for(const x of [u-.919,u+.919])
      b.quad('trim',p(x,.634,d),p(x,.634,d+.41),p(x,y+.356,d+.41),p(x,y+.052,d),0x996f4c)
  }
}

// The atlas doors sit at different positions in each tenant's frontage.
// Fold the panes at their actual jambs so walking past the entrance
// reveals a recessed door and a pair of raised metal pulls.
const jambs=[[.374,.642],[.382,.627],[.428,.649],[.392,.646],null,[.389,.632],[.378,.647],[.394,.642]]
function glazing(b,f,u,width,n,interior,seed){
  const uv=cell(n,2,4)
  if(!jambs[n]||width<6){
    f.panel('shop',u,1.746,-.036,width,3.14,uv)
    return
  }
  const [l,r]=jambs[n],bay=t=>u+width*(t-.5)
  const dark=n===3||n===7,depth=dark?-.171:-.143
  const stops=[0,l-.006,l+.009,r-.009,r+.006,1]
  const at=(i,y)=>f.point(bay(stops[i]),y,(i===2||i===3?-.039:depth)-(interior?.013:0))
  const sample=t=>uv[0]+(uv[2]-uv[0])*t
  for(let i=0;i<5;i++){
    if(interior){
      b.quad(i%2?'trim':'entryGlass',at(i,.176),at(i+1,.176),at(i+1,3.316),at(i,3.316),i%2?0x383c40:0xf1f8ff)
      continue
    }
    const a=sample(stops[i]),z=sample(stops[i+1])
    b.quad('shop',at(i,.176),at(i+1,.176),at(i+1,3.316),at(i,3.316),
      i===2?0xe6e9ed:i%2?0x909496:0xffffff,[a,uv[1],z,uv[1],z,uv[5],a,uv[5]])
  }
  for(const k of [-1,1]){
    const x=bay((l+r)*.5)+k*.124
    const high=dark?1.941:1.738
    const p=(a,y,d)=>f.point(x+k*a,y,d)
    const bar=(y,d)=>p(.034*d,y,-.119+.009*d)
    b.quad('trim',bar(.861,0),bar(.861,1),bar(high,1),bar(high,0),dark?0xe4bc76:0xe1e7e7)
    for(const y of [.861,high]){
      const h=y+(y===high?-.043:.043)
      b.quad('trim',bar(y,0),bar(y,1),p(.034,h,-.039),p(0,h,-.039),dark?0x8c714e:0x778690)
    }
  }
  if(interior){
    interior(b,f,{u,width,n,seed,depth:depth-.013,left:bay(stops[2]),right:bay(stops[3])})
    return true
  }
}

// A narrow return is visible long before the driver can read the main
// sign. The open back of the casing seats directly into the main fascia.
function blade(b,f,u,k){
  const {point:p}=f
  const x=(k%4*512+385)/2048,y=1-((k>>2)*128+114)/1280
  const r=x+111/2048,t=y+100/1280
  const a=-1.148,z=-.265,lo=3.398,hi=4.156
  for(const side of [-1,1]){
    const point=(d,h)=>p(u+side*.067,h,d)
    const l=side>0?a:z,h=side>0?z:a
    b.quad('fascia',point(l,lo),point(h,lo),point(h,hi),point(l,hi),0xffffff,[x,y,r,y,r,t,x,t])
  }
  b.quad('trim',p(u-.067,lo,a),p(u+.067,lo,a),p(u+.067,hi,a),p(u-.067,hi,a),0x394549)
  for(const h of [lo,hi])b.quad('trim',p(u-.067,h,a),p(u+.067,h,a),p(u+.067,h,z),p(u-.067,h,z),0x475054)
}

function shopfront(b,f,site,form,details){
  const {panel,box}=f,{s,side,width:w}=site
  const urban=form==='office'||form==='gallery'
  const {split}=shopBay(site,1)
  const base=(u,d)=>f.point(u,.214,d)
  // The training route keeps its unbroken plinth. On a streamed street
  // cut only the windows that have a finished room behind the glass.
  let start=-w/2
  const wall=(a,z,lo=-.71,hi=4.23)=>panel('wall',(a+z)/2,(lo+hi)/2,0,z-a,hi-lo,undefined,0x777b7e)
  shade(b,base(-w/2,-.034),base(w/2,-.034),base(w/2,-.759),base(-w/2,-.759),
    .56,[0,0,0,0,0,1,0,1])
  for(const d of [-1,1]){
    const {u,width,n,k,pickup,shutter,produce}=shopDetails(site,d)
    if(pickup){
      // Keep the shelf in front of the fixed pane clear of the door.
      panel('shop',u-width*.2,1.746,-.036,width*.6,3.14,cell(n,2,4))
      const uv=cell(n,2,4)
      uv[0]=uv[6]=uv[2]-.174
      panel('shop',u+width*.3,1.746,-.036,width*.4,3.14,uv)
      box(u+width*.1,1.746,-.079,.096,3.14,.127,0x473a31)
      takeoutShelf(f,u)
    }else if(shutter){
      const closed=rand(s,d)>.39,lower=closed?.204:1.28
      if(!closed)panel('shop',u,1.746,-.036,width,3.14,cell(n,2,4),0x777373)
      panel('kit',u,(3.24+lower)/2,-.095,width,3.24-lower,cell(7,3),d>0?0xd5d7da:0x9daeb4)
      box(u,lower,-.108,width,.114,.113,0x4a5253)
      f.projection('trim',u,width,2.963,3.234,-.31,0x777d7d,false,true)
      for(const k of [-1,1])
        f.projection('trim',u+k*(width/2-.046),.091,.186,2.974,-.208,0x656d6a)
    }else{
      if(glazing(b,f,u,width,n,details?.interior,s)){
        const a=u-width*.5,z=u+width*.5
        wall(start,a)
        wall(a,z,-.71,.21)
        wall(a,z,3.316,4.23)
        start=z
      }
      if(produce!=null)produceStand(b,f,produce)
      if(!urban&&width>6.2&&(n===2||n===5||n===1)&&rand(s,d+8)<.62)
        condenser(f,u-d*(width/2-.711),2.373,-.063)
    }
    // Flanking piers and the canopy already close the lightbox. Only
    // a fabric awning leaves the lower return exposed.
    panel('trim',u,3.765,-.265,width+.04,.888,undefined,0x3a4148)
    panel('fascia',u,3.772,-.276,width,.812,cell(k,4,10,.004))
    if(!shutter&&n!==4&&width>5.8&&d===(rand(s,42+side)>.5?1:-1)&&!urban&&!site.flushSigns)
      blade(b,f,u+d*(width/2-.473),k)
    // Fabric valances are confined to food shops and florists. Keep
    // shop thresholds and the full-height lobby doors clear of supports.
    const cloth=!(s===36&&side>0&&n===0)&&!urban&&!shutter&&(n===0||n===3||n===6||n===7)
    if(cloth){
      const p=f.point,a=u-width*.5,z=u+width*.5
      b.quad('trim',p(a,3.321,0),p(z,3.321,0),p(z,3.321,-.265),p(a,3.321,-.265),0x3a4148)
      const fabric=[0x8d553b,0x426456,0x724437,0x394e53][(k+(k>>3))%4]
      awning(b,f,u,width,fabric,n===0&&k!==16)
    }else{
      const canopy=urban?1.38:.417
      f.projection('trim',u,width+.07,3.207,3.333,-canopy,urban?0x51626c:0x58514a,true,true)
      panel('trim',u,3.248,-canopy-.011,width-.09,.052,undefined,0xceb794)
    }
  }
  if(details?.interior)wall(start,w/2)
  const props=shopProps(site)
  for(const item of props){
    if(item.name==='bakes')box(item.u,.18,-1.13,2.67,.062,.769,0xa0927e,'slab')
    if(item.name==='flowers'){
      box(item.u,.397,item.d,.538,.374,.497,0x74544a,'slab')
      box(item.u,.554,item.d,.579,.069,.522,0xb67550)
      box(item.u,.59,item.d,.503,.025,.453,0x433125)
    }
  }
  details?.shop?.(b,f,site,props)
  for(const u of [-w*.5+.152,split,w*.5-.152])f.projection('slab',u,.315,.065,4.225,-.302,0xcfcfc9)
  f.projection('slab',0,w,-.14,.21,-.755,0xc5c2ba,true)
}

// Low plinths, entrance forecourts and taller buildings alternate along the
// street. A glass return on each end keeps the corner intact from a side view.
function plinth(b,f,site,form,details){
  const {s,side,width,depth}=site,office=form==='office'
  const {point,box}=f
  // The cornice closes the top of the block. Its underside lies below
  // the pavement, so the structural shell only needs the four walls.
  const r=width/2,corners=[[-r,0],[r,0],[r,depth],[-r,depth]]
  for(let i=details?.interior?1:0;i<4;i++){
    const [a,d]=corners[i],[z,e]=corners[(i+1)%4]
    b.quad('wall',point(a,-.71,d),point(z,-.71,e),point(z,4.23,e),point(a,4.23,d),0x777b7e)
  }
  shopfront(b,f,site,form,details)
  for(const d of [-1,1]){
    const u=d*(width*.5+.036)
    for(let i=0;i<2;i++){
      const a=depth*i*.5+.144,z=a+depth*.5-.25
      const id=office?4:Math.floor(rand(s+i,side+d)*8)
      b.quad('shop',point(u,.18,a),point(u,.18,z),point(u,3.29,z),point(u,3.29,a),0xe4e7ea,cell(id,2,4))
    }
  }
  box(0,4.23,depth*.5-.05,width+.22,.235,depth+.58,office?0x929fa8:0xdad5ca)
}
// The rails hide the ends of each picket. Two strips keep the side view
// and thin shadow without drawing a closed box for every vertical bar.
function picket(b,f,u,d,lo,hi,w){
  const pt=f.point
  for(const [x,z] of [[w/2,0],[0,w/2]])
    b.quad('trim',pt(u-x,lo,d-z),pt(u+x,lo,d+z),pt(u+x,hi,d+z),pt(u-x,hi,d-z),0x39474a)
}

function estate(b,s,side,setback,gated,width){
  const x=side*(setback+.13)
  const scale=width/17.32
  const f=frontage(b,s,side,x,scale),{box}=f
  if(gated){
    gate(b,s,side,x,scale)
    // The driveway meets a cross lane behind the gate. Keep the ground
    // and planted edges in the same frame as the opening on tight bends.
    box(0,.064,9.55,5.98,.14,15.1,0x949998,'slab')
    box(0,.064,19.55,17.75,.14,4.9,0x949998,'slab')
    const mark=(a,y,z,w,l,colour)=>{
      const p=(u,d)=>f.point(a+u*w,y,z+d*l)
      b.quad('paint',p(-.5,-.5),p(.5,-.5),p(.5,.5),p(-.5,.5),colour)
    }
    for(const d of [-1,1]){
      box(3.095*d,.19,11.31,.21,.223,11.49,0xb7b9b3,'slab')
      mark(2.836*d,.144,11.31,.084,11.49,0xeee9d3)
      for(let k=0;k<8;k++){
        const h=.947+rand(s+k,d)*.46
        const [x,y,z]=f.point((4.176+.168*rand(s,k))*d,h*.5+.133,5.849+k*1.41)
        foliageAt(b,{x,y,z,yaw:pose(s).yaw},h,k%3?6:10,.19+d*.22,0xe1e8d6)
      }
    }
    for(let k=0;k<4;k++)mark(0,.143,7+k*2.73,.104,1.481,0xf0c769)
    for(const d of [-1,1])for(let k=0;k<3;k++){
      const u=3.55*d
      box(u,.62,4.33+k*3,.17,1.08,.17,0x34444b)
      box(u,1.08,4.33+k*3,.18,.094,.18,0xf8e2b3,'glow')
    }
    // Keep complete leaf cards beside the drive, including their outer
    // edges. Attach the planting to the gate tangent on the tighter bend.
    for(const d of [-1,1]){
      const h=(4.57+.5*rand(s,d))*scale
      const [x,y,z]=f.point(d*6.17,h/2-.175,7.12+rand(s,d+6)*2)
      foliageAt(b,{x,y,z,yaw:pose(s).yaw},h,d<0?0:2,.23,0xe3e9d6)
    }
    return
  }else{
    box(0,.37,0,18,.91,.6,0xa7aaab,'slab')
    box(0,1.71,0,18,.09,.16,0x434b4c)
    for(let j=-14;j<=14;j++)picket(b,f,j*.616,0,.801,1.699,.076)
    for(const u of [-8.7,0,8.7]){
      box(u,.92,0,.41,2.02,.526,0x999d9e,'slab')
      box(u,1.986,0,.49,.095,.597,0x515b62)
    }
  }
  for(const d of [-1,1]){
    const u=s+d*5.9*scale
    for(let i=-2;i<=2;i++)foliage(b,u+i*1.09,x+side*1.1,.043,1.27+rand(u,i)*.59,10,.84,0xf6fbef)
    foliage(b,u,x+side*(6+rand(u)*2),-.196,7.1+rand(u,3)*4,Math.floor(rand(u,5)*4),.21,0xe3e9d6)
    foliage(b,u-1.8,x+side*3,-.105,4.15,4,.03,0xddd8af)
  }
}

function garden(b,f,width,gated,campus,details){
  const {box}=f
  box(0,.065,-2.7,width,.163,5.69,0xc6c6be,'slab')
  if(gated)return
  box(0,.49,-4.83,width,.73,.42,campus?0xb68c79:0xb7b9b9)
  box(0,1.79,-4.83,width,.086,.12,0x515855)
  for(let i=-15;i<=15;i++)picket(b,f,i*width*.032,-4.83,.855,1.765,.062)
  for(const x of [-4.7,4.7]){
    box(x*width/17.32,.33,-2.3,width*.365,.442,1.88,0xa3a39c,'slab')
    if(details)details.hedge(b,f,x*width/17.32,width*.35)
    else box(x*width/17.32,.73,-2.3,width*.35,.55,1.74,0x587747,'grass')
  }
}

// A recessed stopping bay moves the back of the pavement across several
// independent addresses. Continue its paving up to the thresholds, and
// turn the school boundary at each change in setback.
function forecourt(b,site,f,campus){
  const {s,side,front}=site
  if(!campus&&(side<0||s<6210||s>6264))return
  const offset=lotAt(s,side)?8.33:5.65,edge=t=>kerb(t,side)+offset
  const end=front-(campus?5.35:0)
  for(let t=s-9;t<s+9;t++){
    if(Math.min(edge(t),edge(t+1))>=end)continue
    b.strip('pave',t,t+1,k=>Math.min(edge(k),end),end,.152,0xe5ebf1,1,2.55)
  }
  if(!campus)return
  schoolWall(f,s)
  const fence=lot=>lot.setback+(entrance(lot.s,side)?.13:.62)
  for(const dir of [-1,1]){
    const t=s+18*dir
    if(dir<0&&school(t,side))continue
    const a=fence(site),z=school(t,side)?fence(streetLot(t,side)):a
    const x=(a+z)*.5,w=Math.abs(a-z)+.55
    b.box(s+dir*9,x,.967,w,1.667,.784,0xb28a74,'slab')
    b.box(s+dir*9,x,1.83,w+.113,.121,.862,0xe2ddd3,'trim')
  }
}

// The signs belong to places, so their entrances have the same station
// and tangent as the surrounding shops, pavements and parked vehicles.
function garageEntry(b,f){
  const {box,panel}=f
  box(0,.086,4,17.46,.165,9,0x747a7f,'slab')
  box(0,2,8.41,16.79,4.37,.2,0x142029)
  for(const d of [-1,1]){
    box(d*5.98,2.18,4.28,5.47,4.34,8.58,0x959da0,'slab')
    panel('shop',d*6,1.779,-.027,5,3.16,cell(4,2,4))
    box(d*3.08,1.91,1,.323,3.81,2.22,0x434e51)
    box(d*2.96,.69,1.85,.114,1.07,3.89,0xf3b333)
    box(d*1.659,3.731,4.77,.116,.09,7.12,0xe3f7ff,'glow')
    box(d*2.99,.462,-.306,.169,.66,.197,0x31393f)
    box(d*2.99,.585,-.306,.174,.124,.204,0xffb433)
  }
  box(0,4.12,3.9,17.53,.812,9.13,0x535e66)
  panel('fascia',0,4.081,-.688,6.47,.773,cell(28,4,10))
  box(2.41,.779,1.31,.297,1.42,.396,0xeeb12c)
  box(.08,.91,1.29,4.56,.129,.12,0xfff6e4)
  for(let j=-3;j<=3;j++)box(j*.631,.91,1.224,.245,.133,.014,0xcc3328)
  apartments(b,f,{s:180,side:1,width:17.33,depth:9},{form:'loggia',kind:3,levels:3},4.53,1.21)
}
function station(b,f){
  const {box,panel}=f
  box(0,.066,5.42,17.67,.172,11.673,0x969b9d,'slab')
  box(2,1.7,5.87,9.61,3.36,.264,0x1c262e)
  for(let j=0;j<6;j++){
    const u=-2.26+1.8*j
    box(u,3.33,3.49,.137,.12,6.84,0x606e78)
    if(j<5)box(u+.844,3.218,2.7,.089,.18,6.13,0xc9dce6,'glow')
  }
  // A glazed stair canopy with two stainless handrails and side returns.
  box(2.26,3.461,2.59,10.26,.238,7.42,0x4c6470)
  box(2.27,3.137,-.937,10.11,.692,.248,0x146357)
  panel('fascia',2.25,3.137,-1.075,8.74,.66,cell(29,4,10))
  for(const u of [-2.32,2.12,6.74]){
    box(u,.633,2.37,.147,1.05,5.47,0x788e95)
    box(u,1.18,2.37,.093,.102,5.48,0xc4cee0)
  }
  for(const d of [-1,1]){
    const u=2.16+d*4.61
    box(u,1.626,2.84,.077,2.84,5.52,0x627e91,'glass')
    for(let j=0;j<5;j++)box(u,1.77,j*1.36,.151,3.03,.102,0x4b555e)
  }
  box(-5.41,2.21,2.43,3.28,4.42,3.76,0x587582,'glass')
  box(-5.41,4.462,2.43,3.43,.186,3.97,0x313f46)
  for(const d of [-1,1])box(-5.41+d*.51,1.43,.49,.972,2.54,.156,0x9eafb6)
  box(-5.41,2.937,.413,1.97,.47,.22,0x283e43)
  box(-5.41,2.93,.288,.34,.076,.054,0x3cf295,'glow')
}
function pergola(b,f,s){
  const {point:p,box}=f,wood=0x77543a,rail=0x3b5149,stone=0xb7b4a3
  for(const side of [-1,1]){
    for(const d of [15.47,19.54]){
      const u=side*2.964
      box(u,.411,d,.463,.493,.463,stone,'slab')
      box(u,1.721,d,.217,2.418,.217,wood)
      box(u,.694,d,.235,.135,.235,rail)
    }
    box(side*2.964,2.971,17.5,.207,.219,5.743,wood)
    for(const h of [.39,.988])box(side*2.964,h,17.5,.087,.076,4.18,rail)
  }
  for(const d of [15.47,19.54]){
    box(0,2.826,d,6.849,.184,.184,wood)
    box(0,2.716,d,1.798,.042,.087,0xffedcb,'glow')
  }
  for(let i=-6;i<=6;i++)box(0,3.11,17.5+i*.412,6.773,.166,.103,0x9c7453)
  const back=parkPath.depth-.875
  box(0,.464,back,7.53,.611,1.674,stone,'slab')
  for(let k=-3;k<=3;k++){
    const h=1.3+rand(s,k)*.42
    const [x,y,z]=p(k*1.056,.725+h*.5,back)
    foliageAt(b,{x,y,z,yaw:pose(s).yaw},h,k%2?10:6,k*.48,0xdbe8cc)
  }
  for(const u of [-1.73,1.42]){
    const [x,y,z]=p(u,3.67,back)
    foliageAt(b,{x,y,z,yaw:pose(s).yaw},6.1,u>0?2:0,.3,0xe0ead6)
  }
  shade(b,p(-3.86,.173,13.26),p(3.86,.173,13.26),p(3.86,.173,21.48),p(-3.86,.173,21.48),.33)
}
function promenade(b,f,s,setback){
  const {box,panel}=f
  const length=parkPath.depth+.45
  box(0,.081,parkPath.depth-length*.5,17.8,.167,length,0xbabeb9,'slab')
  pergola(b,f,s)
  for(const d of [-1,1]){
    box(d*4.64,1.987,.73,.58,3.97,.651,0x435955)
    for(let j=0;j<4;j++){
      const depth=j*5.53+1.6
      box(d*5.77,.478,depth,2*(5.77-parkPath.halfWidth),.727,4.623,0x837867,'slab')
      box(d*5.77,.844,depth,3.684,.047,4.405,0x535d37,'grass')
      const front=j===0&&d===-1
      foliage(b,s+d*5.77,setback+depth,.852,front?1.48:6.5+rand(s,j)*2,front?10:2,.372,0xd3dfc7)
      // Keep leaves attached to the level beds instead of the road slope.
      for(const k of [-1,0,1]){
        const h=.82+.484*rand(s+j,d*7+k)
        const [x,y,z]=f.point(d*4.642,.836+h*.5,depth+k*1.364)
        foliageAt(b,{x,y,z,yaw:pose(s).yaw},h,k===d?10:6,.59+.2*k,0xdfeacd)
      }
    }
  }
  for(let j=-2;j<=2;j++){
    box(j*1.462,.566,-.39,.203,.818,.213,0x485350)
    box(j*1.462,.822,-.39,.21,.114,.225,0xffe293)
  }
  box(0,3.83,.67,10.64,.942,1.029,0x46635c)
  panel('fascia',0,3.816,.133,7.06,.874,cell(30,4,10))
}
function chargers(b,s){
  const f=frontage(b,s,1,lotMid(s,1)),{box}=f
  for(const d of [-1,1]){
    const u=d*3.1
    box(u,.313,1.723,1.183,.32,.665,0x69706e,'slab')
    box(u,1.204,1.746,.737,1.64,.392,0xdde2e3)
    box(u,1.464,1.528,.683,.834,.078,0x294452)
    box(u,1.578,1.482,.441,.281,.036,0x81c5ca,'glow')
    box(u,1.922,1.503,.665,.064,.127,0x37df85,'glow')
    box(u+.311,.96,1.42,.081,1.001,.086,0x212d33)
    box(u+.476,.927,1.457,.078,1.095,.111,0x1e2c2f)
    box(u+.39,.41,1.44,.209,.095,.108,0x192729)
  }
}

export function address(b,site,details){
  const {s,side,setback,width,depth,plan,front}=site
  const {form}=plan
  const parking=lotAt(s,side),gated=entrance(s,side)
  const campus=form==='school',gardenLot=campus||form==='garden'
  const start=()=>frontage(b,s,side,setback,width/17.32)
  if(form==='garage')return garageEntry(b,start())
  if(form==='station')return station(b,start())
  if(form==='promenade')return promenade(b,start(),s,setback)
  if(form==='estate')return estate(b,s,side,setback,gated,width)
  if(s===1566)chargers(b,s)
  if(parking)parkingApron(b,s,side)
  if(gated)gate(b,s,side,side*(setback+.13))
  const f=frontage(b,s,side,side*front)
  forecourt(b,site,f,campus)
  if(gardenLot){
    garden(b,f,width,gated,campus,details)
    return apartments(b,f,site,plan,-.23,0,details)
  }
  if(form==='lobby'||form==='atrium'){
    const top=entranceHall(b,f,site,plan)
    return commercial(b,f,site,plan,top)
  }
  plinth(b,f,site,form,details)
  if(form==='pavilion'){
    roof(b,f,width,0,depth,4.34,0)
    f.box(0,4.86,.79,width-.74,.49,1.26,0x797563,'slab')
    for(let i=-3;i<=3;i++)foliage(b,s+i*2.07,side*(setback+.79),5.03,1.84,10,.24,0xd6dfc6)
  }else if(form==='office'||form==='gallery'){
    commercial(b,f,site,plan,4.34)
  }else{
    apartments(b,f,site,plan,4.34,1.19+.84*rand(s,2),details)
  }
}
