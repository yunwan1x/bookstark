import {outdoorsKit,random,tint} from './outdoor-mesh.js'
import {clamp} from '../model/vehicle.js'

// -Z runs down the mainline. The acceleration lane is separated from
// through traffic until the wide dashes, then narrows to the shoulder.
const edge=z=>5.625-clamp((-z-219)/88)*3.75
const split=1.875,open=241,base=-219
const white=0xf6f5ed,amber=0xffc24c
function ribbon(g,key,a,b,z1,z2,w,h,c){
  g.quad(key,[a-w/2,h,z1],[a+w/2,h,z1],[b+w/2,h,z2],[b-w/2,h,z2],c)
}
function boxRail(g,z,z2,x1,x2,r){
  const steel=tint(0x99a3a4,.942+.1*r())
  const points=[[.478,.033],[.53,-.033],[.596,-.033],[.629,.031],[.664,.031],[.708,-.033],[.751,-.033],[.803,.034]]
  for(let i=1;i<points.length;i++){
    const [a,u]=points[i-1],[b,v]=points[i]
    g.quad('ironwork',[x1+u,a,z],[x2+u,a,z2],[x2+v,b,z2],[x1+v,b,z],tint(steel,i%2?.85:1.12))
  }
  g.box('ironwork',x1+.105,.372,z,.124,.759,.128,0x777f81)
  g.box('ironwork',x1+.059,.638,z,.109,.24,.156,0x919494)
  g.box('basic',x1-.039,.643,z,.018,.044,.048,0x707478)
  if(Math.abs(z%12)<.1){
    g.box('basic',x1,.678,z,.136,.146,.039,0x35383b)
    g.box('basic',x1-.013,.689,z+.02,.089,.091,.022,0xeceee7)
  }
}
function median(g,z,z2,r){
  const color=tint(0xbfb9ac,.907+.122*r())
  const profile=[[-6.32,0],[-6.32,.148],[-6.493,.502],[-6.563,.884],[-6.887,.884],[-7.0,.502],[-7.13,.14],[-7.13,0]]
  for(let i=1;i<profile.length;i++){
    const [a,h]=profile[i-1],[b,k]=profile[i]
    g.quad('basic',[a,h,z],[a,h,z2],[b,k,z2],[b,k,z],color)
  }
  g.box('basic',-6.465,.38,z,.268,.656,.024,0x77746d)
  if(!(z%12))g.box('basic',-6.42,.708,z,.177,.132,.052,amber)
  for(let i=0;i<3;i++){
    const t=z-(i+.5)*(z-z2)/3
    g.box('basic',-6.724,1.233,t,.307,.698,.063,0x266451)
    g.box('ironwork',-6.718,.945,t,.163,.119,.124,0x607974)
  }
}
function shoulders(g,r){
  for(let z=572;z>-576;z-=4){
    g.floor('asphalt',-3.54,z-2,25.03,4,0,0x949899)
    const ea=edge(z),eb=edge(z-4)
    ribbon(g,'paint',ea,eb,z,z-4,.169,.003,white)
    ribbon(g,'paint',-5.625,-5.625,z,z-4,.156,.003,amber)
    ribbon(g,'paint',-7.82,-7.82,z,z-4,.156,.003,amber)
    ribbon(g,'paint',-15.32,-15.32,z,z-4,.172,.003,white)
    boxRail(g,z,z-4,ea+2.84,eb+2.84,r)
    median(g,z,z-4,r)
    // Seal and drainage strip between the driving lane and verge.
    ribbon(g,'basic',ea+2.99,eb+2.99,z,z-4,.32,.007,0x89847c)
    g.quad('forest',[ea+3.15,.006,z],[20,.08,z],[20,.08,z-4],[eb+3.15,.006,z-4],0x8e9770,[z/11.8,0,z/11.8+2.4,.85])
    g.floor('bed',-18.6,z-2,5.4,4,-.009,0xc7c995,[0,0,2,1])
  }
  // Thin service hatches at the edge of the carriageway and soft
  // delineator bars mounted on the shoulder side of the steel rail.
  for(let z=540;z>-540;z-=24){
    const x=edge(z)
    g.floor('iron',x+2.626,z,.348,.621,.0026,0x535759)
    for(let j=0;j<9;j++)g.floor('iron',x+2.626,z-.26+j*.065,.264,.032,.0037,0x25292b)
    g.box('basic',x+2.943,1.003,z,.06,.52,.105,0xcdcfbd)
    g.box('basic',x+2.934,1.157,z,.081,.149,.113,0x212427)
    g.box('basic',x+2.934,1.157,z+.062,.058,.106,.012,0xe4dba1)
  }
  for(let z=564;z>-565;z-=15){
    for(const x of [-1.875,-11.57])g.floor('paint',x,z,.151,6,.0036,tint(white,.92+.06*r()))
  }
  for(let z=open;z>base+3;z-=5)g.floor('paint',split,z-1.26,.347,2.52,.0038,white)
  g.floor('paint',split,(open+558)*.5,.179,558-open,.0036,white)
  // Separation at the start of the approach, before the merge area.
  for(let z=520;z>319;z-=4){
    g.floor('paint',2.329,z-2,.154,4,.0036,white)
    g.quad('paint',[2.329,.004,z],[2.329,.004,z-.39],[split,.004,z-.879],[split,.004,z-.49],white)
  }
  ribbon(g,'paint',2.329,split,320,open,.154,.0036,white)
  for(let z=320;z>=260;z-=4){
    const x=split+(z-open)*.454/(320-open)
    g.quad('paint',[x,.004,z],[x,.004,z-.34],[split,.004,z-.34-x+split],[split,.004,z-x+split],white)
  }
}
function tree(g,r,x,z,w,h,kind,ground=0){
  const a=r()*1.48,second=r()>=.5,upper=r()>=.5
  const tx=second?(upper?.567:.506):.003,ty=upper?.506:.005
  const right=second?.995:.497
  const color=tint(0xb3bdab,.7+.36*r())
  const y=ground+(kind==='grove'?-.15:-.065)
  for(let j=0;j<2;j++){
    const t=a+j*Math.PI*.5,dx=.5*w*Math.cos(t),dz=.5*w*Math.sin(t)
    g.quad(kind,[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
      color,[tx,ty,right,ty+.488])
  }
}
function countryside(g,r){
  // The road falls between a rock cutting and a valley. Irregular
  // top edges and separate planes for foreground crowns and foothills
  // retain motion parallax at cruise speed.
  for(const side of [-1,1]){
    // Break the horizon into shoulders, changing slopes, a ridge and
    // the cultivated valley beyond. Reuse each vertex on both faces.
    const profile=(z,k)=>{
      const rise=6.11+5.89*Math.sin(z*.0183+side*2.55)+3.12*Math.cos(z*.0301)
      const base=side>0?20:21
      const shoulder=Math.sin(z*.086-.8*Math.cos(z*.1))
      const wind=Math.cos(z*.039+side)
      const ripple=Math.cos(z*.12+2.6*side)
      const x=[base,base+4.83+1.11*wind,base+11.21+1.58*shoulder,base+17.1+2.2*ripple,
        base+23.6+1.33*shoulder,base+35+5*wind+1.64*shoulder,89+2.6*ripple,121,178,231]
      const h=Math.max(.21,rise)
      const y=[.04,.58+.29*h+.19*ripple,.64*h+.324*shoulder+.72,
        .993*h+.89*shoulder+.934,.98*h+.37*wind+.57,.79*h-.28*ripple+.61,.95,17+4*Math.cos(z*.071)+8.6*Math.sin(z*.015+side),4.3+2*wind,7.6+3*ripple]
      return [side*x[k],y[k],z]
    }
    for(let z=576;z>-576;z-=4){
      for(let k=0;k<9;k++){
        const a=profile(z,k),b=profile(z-4,k),c=profile(z-4,k+1),d=profile(z,k+1)
        const cliff=side<0&&k<3&&a[1]>2.42&&Math.sin(z*.0246)>.06
        const key=cliff?'rock':k===5||k===8?'paddy':'forest'
        const size=key==='paddy'?(side<0?146:97):side<0?56:69
        const du=side<0?.621:.024,v=side<0?.27:.031
        g.quad(key,a,b,c,d,cliff?0xb9bbb4:key==='forest'?0xb1c3b5:0xc7caaf,[z/size+du,v+k*.237,(z-4)/size+du,v+(k+1)*.237])
      }
      if(r()<.73){
        const [x,y]=profile(z,Math.floor(r()*4)+1)
        const h=4.26+5.922*r()
        tree(g,r,x,z,h*1.04,h,'grove',y-1.11)
      }
    }
  }
  for(let z=576;z>-576;z-=12){
    for(const side of [1,-1]){
      const trees=1.55+2*Math.cos(z*.044+side)+1.21*r()
      for(let j=0;j<trees;j++){
        const az=z-r()*12,h=4.18+5.81*r()
        const ax=side>0?edge(az)+7.6+6*r():-18.6-r()*1.47
        tree(g,r,ax,az,h*(.76+.235*r()),h,'grove')
      }
      if(side>0)for(let j=0;j<9;j++){
        const az=z-r()*12,h=.59+1.72*r()
        tree(g,r,edge(az)+4.14+2.61*r(),az,h*(.93+.55*r()),h,'thicket')
      }
    }
  }
}
export function freeway(scene){
  const g=outdoorsKit(scene),r=random(419)
  for(const id of ['grove','thicket'])g.material(id,'MAP LEAF',id)
  for(const id of ['forest','paddy','rock'])g.material(id,id==='forest'?'MAP WOODS':'MAP',id)
  shoulders(g,r)
  countryside(g,r)
  return g.finish()
}
export const motorway={
  build:freeway,expressway:true,origin:[1,0,0],road:[8.43,-6.32,0],
  longRoad:true,maps:['lane','grove','forest','paddy','ridge','thicket','rock'],
  sun:[.475,.879,0],limits:{west:-6.07,east:9.2,rear:512,front:-512}
}
export function guardRails(){
  const boxes=[{x:-6.7,z:0,w:.81,h:1.62,l:1024}]
  for(let z=-512;z<512;z+=8)boxes.push({x:edge(z+4)+2.86,z:z+4,w:.52,h:.808,l:8})
  return boxes
}
export const motorwayPlan={
  ground(c,f){
    const top=f.z-300
    c.fillStyle='#465948';c.fillRect(-370,top,740,600)
    c.fillStyle='#535a60'
    for(let z=Math.floor(top);z<top+600;z+=4)c.fillRect(-15.9,z,edge(z)+19,4.001)
    c.fillStyle='#a5a39b';c.fillRect(-7.15,top,.823,600)
    c.fillStyle='#e8bf4f'
    for(const x of [-5.625,-7.82])c.fillRect(x-.08,top,.16,600)
    c.fillStyle='#e3e7e5'
    for(let z=Math.floor(top/15)*15;z<top+604;z+=15)for(const x of [-11.57,-1.875])c.fillRect(x-.078,z-3,.152,6)
    for(let z=open;z>base+3;z-=5)c.fillRect(split-.17,z-2.52,.34,2.52)
    c.fillRect(split-.09,open,.18,344)
    c.beginPath()
    for(const z of [558,base,base-88,-558])c.lineTo(edge(z),z)
    c.strokeStyle='#e3e7e5';c.lineWidth=.162;c.stroke()
  },
  line(x,z){
    if(x>edge(z)+3.1||x< -15.9)return 0x758765
    if(x< -6.32&&x> -7.13)return 0xa7a299
    if(Math.abs(x+5.625)<.08||Math.abs(x+7.82)<.08)return 0xe2be68
    const line=Math.abs(x-split)<(z>open?.09:.17)&&(z>open||z>base&&(open-z)%5<2.52)||
      Math.abs(x+1.875)<.076&&Math.abs(z-Math.round(z/15)*15)<3
    return line||Math.abs(x-edge(z))<.083?0xe5e6e5:0x54575b
  }
}
