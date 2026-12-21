import {apartments,commercial,entranceHall,roof} from './building-facade.js'
import {pose} from './route.js'
import {cell,offset,rand,sheet,label} from './geom.js'
import {foliage} from './greenery.js'
import {compound,entrance,school,lotAt,lotMid,kerb} from './lots.js'

const fascia=[
 ['麦香烘焙','BAKERY','#704735'],['邻里便利','24h','#10695e'],['骑迹单车','CYCLING','#295261'],['街角咖啡','COFFEE','#684335'],
 ['榆林公寓','公寓入口','#3f524d'],['百安大药房','健康服务','#107a68'],['四季花房','FLOWERS','#2f6736'],['江南小馆','本帮菜','#992f22'],
 ['禾田面包房','BAKERY','#b06331'],['惠民超市','生活馆','#ba3f36'],['巷口车行','配件 · 保养','#37424a'],['听雨茶室','TEA','#395442'],
 ['长青大厦','一层大堂','#475465'],['社区卫生站','门诊部','#357282'],['遇见花艺','FLORIST','#55823b'],['一碗牛肉面','面食','#803428'],
 ['南岸西点','PATISSERIE','#7d5162'],['家家便利','24h','#3765a1'],['滨河单车','租车 · 维修','#1c5969'],['半日闲','手冲咖啡','#373531'],
 ['滨河商务中心','东座','#37444f'],['仁和药店','药房','#187764'],['南岸花集','花艺设计','#964930'],['云间餐厅','DINING','#9d3922'],
 ['明珠路第二小学','小学部','#70443a'],['滨河花园','东 门','#444840'],['长青路社区','服务中心','#346582'],['明珠公寓','接待处','#414246'],
 ['地下车库','入口 IN','#204d61'],['明珠路站','地铁 03','#17605d'],['林荫步道','商业街','#46655c'],['滨江云庭','南 门','#34444a'],
 ['水岸名邸','南 门','#324045'],['绿洲花园','北 门','#36534c'],['江湾壹号','东 门','#344247'],['滨河公馆','南 门','#584d44'],
 ['云创中心','办公大堂','#304357'],['天际金融广场','金融服务','#424948'],['设计中心','DESIGN','#605448'],['星河广场','购物中心','#293847']
]

export function signboards(){
  return sheet(2048,1280,c=>{
    fascia.forEach(([name,sub,bg],i)=>{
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
      label(c,sub,435,64,22,'#fff0cf',106,600)
      c.restore()
    })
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
  return {point,panel,box}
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
    box(6.68*d,.8,.12,3.94,1.49,.55,brick)
    box(6.68*d,1.58,.12,4,.12,.71,0xdad3c2,'slab')
  }
  box(0,4.1,.23,12,.36,2.15,0x5a5954)
  box(0,3.41,0,9.3,1.14,.77,brick)
  panel('fascia',0,3.42,-.406,9.22,1.07,cell(campus?24:compound(s,side)[2],4,10))
  for(let i=-16;i<=16;i++)if(campus||Math.abs(i)>=10)box(i*.24,1,.65,.064,1.82,.081,0x52605e)
  for(const y of [.44,1.66])for(const d of [-1,1])box(d*(campus?2:3.1),y,.62,campus?4:1.91,.066,.107,0x617069)
  box(0,.071,2.38,17.6,.18,6.2,0xd2d1cc,'slab')
  box(-6.55,1.63,1.8,3.9,3.24,3.15,0xd6d2c4,'slab')
  panel('shop',-6.55,2.19,.206,3.56,1.58,cell(4,2,4))
  box(-6.55,3.31,1.8,4.26,.21,3.5,0x626565)
}

function shopfront(b,f,site,form){
  const {panel,box,point:p}=f,{s,side,width:w}=site
  const block=Math.round((s+(side>0?0:4))/18)
  const urban=form==='office'||form==='gallery'
  const split=form==='brick'?w*.098*side:0
  for(const d of [-1,1]){
    const n=((block*5+side*11+(d<0?3:0))%8+8)%8
    const k=urban&&n===4?(block%2?12:20):n+Math.floor(rand(s*7-d,side)*3)*8
    const u=d*w*.25+split*.5,width=w*.5-d*split-.34
    const shutter=form==='brick'&&rand(s,d+14)<.133
    if(shutter)panel('kit',u,1.746,-.036,width,3.14,cell(7,3),0xd5d7da)
    else panel('shop',u,1.746,-.036,width,3.14,cell(n,2,4))
    box(u,3.765,-.11,width+.04,.888,.31,0x3a4148)
    panel('fascia',u,3.772,-.276,width,.812,cell(k,4,10,.004))
    // Fabric valances are confined to food shops and florists. Keep
    // shop thresholds and the full-height lobby doors clear of supports.
    const cloth=!urban&&!shutter&&(n===0||n===3||n===6||n===7)
    if(cloth){
      const left=u-width*.5,right=u+width*.5
      const fabric=[0x8d553b,0x426456,0x724437,0x394e53][k%4]
      b.quad('trim',p(left,2.845,-1.24),p(right,2.845,-1.24),p(right,3.292,-.134),p(left,3.292,-.134),fabric)
      box(u,2.747,-1.24,width,.219,.069,fabric)
      panel('trim',u,2.696,-1.28,width-.093,.034,undefined,0xe4d7b2)
    }else{
      const canopy=urban?1.38:.417
      box(u,3.27,-canopy/2,width+.07,.126,canopy,urban?0x51626c:0x58514a)
      panel('trim',u,3.248,-canopy-.011,width-.09,.052,undefined,0xceb794)
    }
  }
  for(const u of [-w*.5+.152,split,w*.5-.152])box(u,2.145,-.062,.315,4.16,.48,0xcfcfc9,'slab')
  box(0,.105,-.34,w,.21,.83,0xc5c2ba,'slab')
}

// Low plinths, entrance forecourts and taller buildings alternate along the
// street. A glass return on each end keeps the corner intact from a side view.
function plinth(b,f,site,form){
  const {s,side,width,depth}=site,office=form==='office'
  const {point,box}=f
  box(0,1.76,depth*.5,width,4.94,depth,0x777b7e,'wall')
  shopfront(b,f,site,form)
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
    box(0,.064,12,5.98,.14,20,0xc5c6c5,'slab')
    for(const d of [-1,1])for(let k=0;k<3;k++){
      const u=3.55*d
      box(u,.62,4.33+k*3,.17,1.08,.17,0x34444b)
      box(u,1.08,4.33+k*3,.18,.094,.18,0xf8e2b3,'glow')
    }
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

function garden(b,f,width,gated,campus){
  const {box}=f
  box(0,.065,-2.7,width,.163,5.69,0xc6c6be,'slab')
  if(gated)return
  box(0,.49,-4.83,width,.73,.42,campus?0xb68c79:0xb7b9b9)
  box(0,1.79,-4.83,width,.086,.12,0x515855)
  for(let i=-15;i<=15;i++)picket(b,f,i*width*.032,-4.83,.855,1.765,.062)
  for(const x of [-4.7,4.7]){
    box(x*width/17.32,.33,-2.3,width*.365,.442,1.88,0xa3a39c,'slab')
    box(x*width/17.32,.73,-2.3,width*.35,.55,1.74,0x587747,'grass')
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
function promenade(b,f,s,setback){
  const {box,panel}=f
  box(0,.081,10.9,17.8,.167,22.7,0xbabeb9,'slab')
  for(const d of [-1,1]){
    box(d*4.64,1.987,.73,.58,3.97,.651,0x435955)
    for(let j=0;j<4;j++){
      box(d*5.77,.478,j*5.53+1.6,3.916,.727,4.623,0x837867,'slab')
      const front=j===0&&d===-1
      foliage(b,s+d*5.77,setback+j*5.53+1.6,.832,front?1.48:6.5+rand(s,j)*2,front?10:2,.372,0xd3dfc7)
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

export function address(b,site){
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
  if(gardenLot){
    garden(b,f,width,gated,campus)
    return apartments(b,f,site,plan,-.23,0)
  }
  if(form==='lobby'||form==='atrium'){
    const top=entranceHall(b,f,site,plan)
    return commercial(b,f,site,plan,top)
  }
  plinth(b,f,site,form)
  if(form==='pavilion'){
    roof(b,f,width,0,depth,4.34,0)
    f.box(0,4.86,.79,width-.74,.49,1.26,0x797563,'slab')
    for(let i=-3;i<=3;i++)foliage(b,s+i*2.07,side*(setback+.79),5.03,1.84,10,.24,0xd6dfc6)
  }else if(form==='office'||form==='gallery'){
    commercial(b,f,site,plan,4.34)
  }else{
    apartments(b,f,site,plan,4.34,1.19+.84*rand(s,2))
  }
}
