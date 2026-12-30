import {outdoorsKit,random,tint} from './outdoor-mesh.js'
import {terrace,courtyard,estateMaterials} from './residential-roof.js'
import {greenery} from './street.js'
import {apartments,strip} from './residential.js'

const setts=[.51,.518,.991,.986],coarse=[.007,.51,.489,.99]
const cover=[.004,.009,.492,.487]
const trunks=[[-1,-13.2],[-1,-6.15],[-1,4.75],[-1,13.51],[1,-15.93],[1,-8.26],[1,-.39],[1,7.64],[1,18.96]]
export function avenueSolids(w){
  return trunks.map(([dir,z])=>({x:(w+1.29)*dir,z,w:.68,l:.66,h:5.4}))
    .concat([-1,1].map(d=>({x:(w+2.56)*d,z:0,w:.54,l:53,h:1.65})))
}
function embankment(g,r,w,s){
  const p=strip(g,0,w*s,s),{floor,box,wall,pt}=p
  // A narrow granite edge and a continuous planted verge. Water staining
  // and slightly different slabs break up the long retaining walls.
  const low=s<0
  for(let i=-37;i<=37;i++){
    const z=i*1.021
    box('paving',.081,.0695,z,.162,.139,1.016,tint(0xbfb8a9,.83+r()*.23),coarse)
    box('basic',.002,.028,z,.013,.052,1.019,0x575853)
    if(low&&i%8===4){
      const u=w-.198
      g.floor('iron',-u,z,.308,.518,.003,0x181f21)
      for(let j=-4;j<=4;j++)g.box('iron',-u+j*.033,.005,z,.014,.007,.502,0x636766)
      for(const t of [-1,0,1])g.box('iron',-u,.009,z+.247*t,.312,.01,.017,0x55595b)
    }
  }
  for(let i=-9;i<=9;i++){
    const z=i*4.03,h=low?1.174:1.808
    floor('paving',.404,z,.489,4.03,.136,0xbfb9af,setts)
    floor('bed',1.63,z,1.868,4.036,.122,0xa8ac75,[0,0,.987,2.1])
    box('paving',.671,.164,z,.083,.083,4.02,0xcac5b4,coarse)
    box('paving',2.57,.317,z,.344,.634,4.027,0x938b83,coarse)
    if(low){
      for(let j=0;j<24;j++)box('ironwork',2.563,1.047,z+4.03*(j/24-.481),.022,1.131,.023,0x3f594d)
      for(const y of [.629,1.486,1.58])box('ironwork',2.586,y,z,.061,.06,4.037,0x3e5746)
      floor('bed',3.912,z,2.67,4.035,.014,0xc7bd8c,[0,0,1.2,2.19])
    }else{
      box('fence',2.631,h*.57,z,.361,h*.99,4.025,tint(0xc2bdac,.85+.108*r()))
      box('paving',2.638,1.948,z,.46,.085,4.013,0xb5af9c,setts)
      for(let j=0;j<3;j++)box('basic',2.423,.2+j*.425,z,.032,.011,4.027,0x978e85)
    }
    box('basic',2.583,1.005,z+2.008,.414,2.01,.39,low?0xb1b2a7:0x8f8981)
    box('paving',2.58,1.996,z+2.008,.49,.078,.478,0xd1ccc0,coarse)
    for(let j=0;j<6;j++){
      const k=z+(j-2.56)*.697
      const q=1.161+r()*.73,high=.64+r()*.422
      wall('hedge',q,k-.527,k+.527,.118,high,tint(0xb1b786,.69+.32*r()),[.506,.507,.991,.984])
      const a=pt(q+.54,.128,k),b=pt(q-.409,.128,k+.27)
      const base=j%2*.5
      g.quad('hedge',a,b,[b[0],high,b[2]],[a[0],high,a[2]],0x8caa71,[.008,base+.008,.493,base+.49])
    }
  }
  apartments(g,r,p,-35,35,low?5.1:3.81,true,terrace)
  courtyard(g,p,s)
}

export function avenue(w){
  return args=>{
    const g=outdoorsKit(args),r=random(1827)
    estateMaterials(g)
    g.floor('bed',0,0,124,181,-.141,0x8b976d,[0,0,30,45])
    g.material('fence','MAP','Wall')
    g.floor('asphalt',0,8,2*w+.25,185,0,0xaba9a7)
    for(const s of [-1,1]){
      embankment(g,r,w,s)
      for(let j=-19;j<20;j++){
        const z=2.437*j+.17
        if(s>0&&z>-6&&z<2.87)continue
        g.floor('paint',(w-.138)*s,z,.079,2.42,.003,s<0?0xe3bb59:0xe5e1d5)
      }
    }
    for(const [sign,z] of trunks)greenery(g,r,sign*(w+1.29),z,.973+r()*.379)
    // Carry the lane past the moving car's last source frame, including
    // what is seen through the centre and left mirrors after the pass.
    for(const d of [-1,1]){
      const {floor,box,wall}=strip(g,0,w*d,d)
      for(const [start,end] of [[-68,-38],[38,83]]){
        const mid=(start+end)/2,len=end-start
        floor('paving',1.57,mid,3.14,len,.125,0xbdb9b6,[0,0,1.5,len*.38])
        box('paving',.085,.066,mid,.17,.132,len,0xbfb6a5)
        box('fence',2.59,.812,mid,.4,1.624,len,0xafafab,[0,0,len*.323,.862])
        for(let i=start;i<end;i+=5.24)
          wall('hedge',1.6,i,i+5.24,.128,1.191,0x97a877,[.5,.51,.991,.994])
        for(let i=start;i<end;i+=14.4)
          wall('estate',5.73,i,i+14.4,0,17.4,0xd4d0c4)
      }
    }
    for(const s of [-1,1]){
      for(const d of [-1,1]){
        for(const k of [23.9,30.2,37.84])greenery(g,r,d*(w+1.513),s*(k+.76*r()),1.22)
      }
      for(let j=-3;j<4;j++){
        const z=s*((s>0?85:62)+1.93*Math.sin(j*1.62)),x=j*14-7,h=15.54+5.03*r()
        g.quad('estate',[x,0,z],[x+14,0,z],[x+14,h,z],[x,h,z],0xc6c2bc)
      }
    }
    for(const [x,z,size] of [[.115,7.8,.65],[-.4,-6.252,.72],[1.17,-19.83,.69]])
      g.floor('cover',x,z,size,size,.004,0xbfb8af,cover)
    return g.finish()
  }
}
