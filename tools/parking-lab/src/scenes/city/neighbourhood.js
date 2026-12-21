import {pose} from './route.js'
import {cell,offset,rand,sheet,label} from './geom.js'
import {entrance,school,lotAt,lotMid,kerb} from './lots.js'

const fascia=[
 ['麦香烘焙','BAKERY','#704735'],['邻里便利','24h','#10695e'],['修车铺','单车维修','#295261'],['街角咖啡','COFFEE','#684335'],
 ['榆林公寓','公寓入口','#3f524d'],['百安大药房','健康服务','#107a68'],['四季鲜果','果蔬','#2f6736'],['老街面馆','手工面','#992f22'],
 ['禾田面包房','BAKERY','#b06331'],['惠民超市','生活馆','#ba3f36'],['巷口车行','配件 · 保养','#37424a'],['听雨茶室','TEA','#395442'],
 ['长青大厦','一层大堂','#475465'],['社区卫生站','门诊部','#357282'],['鲜果铺子','水果 · 蔬菜','#55823b'],['一碗牛肉面','面食','#803428'],
 ['南岸西点','PATISSERIE','#7d5162'],['家家便利','24h','#3765a1'],['滨河单车','租车 · 维修','#1c5969'],['半日闲','手冲咖啡','#373531'],
 ['滨河商务中心','东座','#37444f'],['仁和药店','药房','#187764'],['好邻居生鲜','社区店','#964930'],['小巷馄饨','早点 · 简餐','#9d3922'],
 ['明珠路第二小学','小学部','#70443a'],['滨河花园','东 门','#444840'],['长青路社区','服务中心','#346582'],['明珠公寓','接待处','#414246']
]

export function signboards(){
  return sheet(2048,896,c=>{
    fascia.forEach(([name,sub,bg],i)=>{
      c.save();c.translate(i%4*512,(i>>2)*128)
      c.fillStyle=bg;c.fillRect(0,0,512,128)
      const grad=c.createLinearGradient(0,0,0,128)
      grad.addColorStop(0,'#00000066');grad.addColorStop(.27,'#00000004')
      grad.addColorStop(.7,'#ffffff0a');grad.addColorStop(1,'#00000037')
      c.fillStyle=grad;c.fillRect(0,0,512,128)
      c.fillStyle='#e7e1c64d';c.fillRect(12,12,488,2);c.fillRect(12,114,488,2)
      c.shadowColor='#080b12cc';c.shadowOffsetY=3;c.shadowBlur=4
      label(c,name,204,61,61,i===7||i===24?'#f9dd91':'#fcf5df',334)
      label(c,sub,435,64,22,'#fff0cf',106,600)
      c.restore()
    })
  })
}

// Coordinates along one facade, kept in one rigid frame on bends. Positive u
// goes right as viewed from the street, d recedes from the kerb.
function frontage(batch,s,side,x){
  const p=pose(s,x)
  const point=(u,y,d)=>offset(p,side*d,y,-side*u)
  const box=(u,y,d,w,h,t,c,m='trim')=>{
    const [x,y0,z]=point(u,y,d)
    batch.cuboid({x,y:y0,z,yaw:p.yaw},t,h,w,c,m)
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
function gate(b,s,side,x){
  const front=frontage(b,s,side,x),{panel,box}=front
  const campus=school(s,side),brick=campus?0x974f41:0x715c51
  for(const d of [-1,1]){
    box(4.3*d,2,0,.8,4.15,.86,0xc4bba6,'slab')
    box(6.68*d,.8,.12,3.94,1.49,.55,brick)
    box(6.68*d,1.58,.12,4,.12,.71,0xdad3c2,'slab')
  }
  box(0,4.1,.23,12,.36,2.15,0x5a5954)
  box(0,3.41,0,9.3,1.14,.77,brick)
  panel('fascia',0,3.42,-.406,9.22,1.07,cell(campus?24:25,4,7))
  for(let i=-16;i<=16;i++)box(i*.24,1,.65,.064,1.82,.081,0x52605e)
  for(const y of [.44,1.66])box(0,y,.62,8,.066,.107,0x617069)
  box(0,.071,2.38,17.6,.18,6.2,0xd2d1cc,'slab')
  box(-6.55,1.63,1.8,3.9,3.24,3.15,0xd6d2c4,'slab')
  panel('shop',-6.55,2.19,.206,3.56,1.58,cell(4,2,4))
  box(-6.55,3.31,1.8,4.26,.21,3.5,0x626565)
}

function shopfront(f,s,side,w,kind){
  const {panel,box}=f
  const roll=rand(s,side+35)
  let last=-1
  for(const d of [-1,1]){
    let n=kind===2?4:Math.floor(rand(s+37*d,side)*8)
    if(n===last||kind===2&&d>0)n=(n+3)%8
    last=n
    const k=kind===2&&n===4?(s>5500?20:12):n+Math.floor(rand(s*7-d,side)*3)*8
    const u=d*w*.25,width=w*.5-.31
    const shut=roll<.13&&d>0
    panel(shut?'kit':'shop',u,1.575,-.023,width,2.82,shut?cell(7,3):cell(n,2,4),shut?0xe1e1df:0xf5f5f5)
    box(u,3.41,-.18,width+.04,.93,.53,0x46494a)
    panel('fascia',u,3.43,-.46,width,.865,cell(k,4,7,.004))
    if(!shut&&(n===0||n===6||n===7)){
      const col=[0x9f4433,0x255b53,0xceac7a][(k+1)%3]
      box(u,2.98,-.59,width-.11,.113,1.17,col)
      box(u,2.83,-1.14,width-.09,.213,.08,col)
      for(const a of [-1,1])box(u+a*width*.45,2.87,-.62,.053,.076,1.1,0x544b46)
    }else{
      box(u,2.97,-.24,width,.081,.57,0x666465)
    }
  }
  for(const k of [-1,0,1])box(k*(w*.5-.115),2.01,-.077,.25,3.92,.46,0xb3aea3,'slab')
  box(0,.103,-.34,w,.27,.83,0xb9b1a1,'slab')
}

// Four-floor photos have no storefronts baked into their upper floors.
// Repeating floors and storefronts are independently selected per address.
export function address(b,s,side,setback,width,floors){
  const campus=school(s,side),parking=lotAt(s,side)
  const mainRoad=s>1450&&s<2335
  const k=rand(s+1,side+7)
  const kind=campus?3:mainRoad?(k<.56?2:1):s<540?(k<.73?0:1):(k<.3?0:k<.79?1:k<.91?3:2)
  const gated=entrance(s,side)
  const extra=parking?4.63:gated||campus?5.1:0
  const x=side*(setback+extra)
  if(campus)floors=4
  if(parking)parkingApron(b,s,side)
  if(gated)gate(b,s,side,side*(setback+.13))
  const f=frontage(b,s,side,x),{panel,box,point}=f
  const podium=campus||gated?0:3.98
  const count=podium?floors-1:floors
  const height=podium+count*3.15,depth=13+rand(s+1,side)*3
  const palette=[0xd0c6b8,0xbe9781,0x82939e,0xd4c9b9]
  box(0,(height-.69)*.5,depth*.5,width,height+.69,depth,palette[kind],'wall')
  box(0,height+.18,depth*.5,width+.54,.42,depth+.39,0xc2bdb5,'slab')
  box(-width*.16,height+1,depth*.55,5.13,1.8,4.18,0xb9b2a8,'wall')
  if(podium)shopfront(f,s,side,width,kind)
  else if(!gated){
    box(0,.095,-2.46,width+.35,.13,5.3,0xbdb8a4,'slab')
    box(0,.52,-4.83,width,.78,.34,0xbd9784)
    box(0,1.83,-4.83,width,.086,.12,0x666461)
    for(let i=-16;i<=16;i++)box(i*.53,1.35,-4.83,.055,.93,.058,0x4d5555)
  }
  if(podium)for(const d of [-1,1]){
    const u=d*(width*.5+.036)
    for(let i=0;i<2;i++){
      const a=depth*i*.5+.31,z=a+depth*.5-.55
      const id=kind===2?4:Math.floor(rand(s+i,side+d)*8)
      b.quad('shop',point(u,.18,a),point(u,.18,z),point(u,3.09,z),point(u,3.09,a),0xd3d4d5,cell(id,2,4))
      b.quad('kit',point(u,3.12,a),point(u,3.12,z),point(u,3.91,z),point(u,3.91,a),0x857a70,cell(4,3))
    }
  }
  const tint=k>.68?0xf4f1ea:k<.23?0xe6edf4:0xf9f9f6
  for(let j=0;j<count;j+=4){
    const levels=Math.min(4,count-j),low=podium+j*3.15,h=levels*3.15,high=low+h
    const uv=cell(kind,2)
    uv[7]=uv[5]=uv[1]+.49*levels/4
    const spans=kind===1||kind===0?2:1
    for(let col=0;col<spans;col++)panel('blocks',width*((col+.5)/spans-.5),low+h*.5,-.05,width/spans,h,uv,tint)
    for(const d of [-1,1]){
      const u=d*(width*.5+.046)
      b.quad('blocks',point(u,low,.19),point(u,low,depth-.19),point(u,high,depth-.19),point(u,high,.19),0xbac1c6,uv)
    }
    box(0,high-.03,-.055,width,.141,.34,0xaaa7a2)
  }
  if(kind===2){
    for(let k=-2;k<=2;k++)box(k*width/5,podium+count*1.575,-.128,.13,count*3.15,.24,0x9bafb7)
  }else if(kind===1){
    for(const d of [-1,1]){
      const u=d*width*.25
      for(let j=0;j<Math.min(5,count);j++){
        const y=podium+j*3.15
        box(u,y+.128,-.263,4.05,.157,.65,0xb0aaa0)
        box(u,y+1.036,-.534,3.87,.058,.071,0x434647)
        for(let z=-3;z<=3;z++)box(u+z*.639,y+.60,-.527,.047,.89,.064,0x404544)
      }
    }
  }else if(kind===0){
    const x=width*.5-.41
    box(side*x,podium+count*1.575,-.18,.092,count*3.15,.12,0xd9d7cb)
    for(let j=0;j<Math.min(count,5);j++){
      const u=(j%2?1:-1)*(2.5+k*3.8)
      box(u,podium+.63+j*3.15,-.247,1.14,.77,.49,0xd0ccc3)
      panel('kit',u,podium+.63+j*3.15,-.506,1.13,.761,cell(2,3))
    }
  }
}
