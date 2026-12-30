import {wall,post} from '../model/tail.js'
import {outdoorsKit,random,tint} from './outdoor-mesh.js'
import {strip} from './residential.js'

const pitch=2*post.x,depth=wall.z-wall.l/2
const yellow=0xf9bc49,rail=0x6c7170
const grating=[.341,.675,.654,.993],louvre=[.011,.008,.325,.321]
const stucco=[.342,.346,.656,.658],shutter=[.343,.011,.656,.323]
const blower=[.675,.678,.985,.987]
// Do not put coping, drains or bumper guards in front of this plane.
// It is also the physical limit in the vehicle model.
function parapet(g,r,side,length){
  const {box,pt}=side
  const n=Math.round(length/2.84),width=length/n
  for(let i=0;i<n;i++){
    const u=(i-(n-1)/2)*width
    box('wall',wall.l/2,.52,u,wall.l,wall.h,width,tint(0xc4c4be,.945+.057*r()))
    box('basic',.121,.12,u,.235,.24,width-.006,0x74726a)
    box('rail',.002,.493,u-width/2,.004,.976,.017,0x74726a)
    box('ironwork',.122,1.024,u,.243,.032,width-.009,0x91938c)
    const v=u+width/2
    box('rail',.137,1.238,v,.054,.416,.047,rail)
    box('rail',.137,1.07,v,.098,.035,.105,rail)
    for(const y of [1.182,1.394])box('rail',.137,y,u,.047,.045,width,rail)
    box('rail',.137,1.419,v,.059,.021,.056,0x495454)
    if(i%5===1){
      const w=.035
      g.rod(pt(.137,1.24,v),pt(.137,5.42,v),.052,w,0x695f58,9,'rail')
      g.rod(pt(.137,5.42,v),pt(-.366,5.48,v),w,.029,rail,7,'rail')
      box('rail',-.475,5.475,v,.426,.074,.215,0x666660)
      box('basic',-.511,5.434,v,.332,.02,.161,0xe3dfd1)
    }
  }
}
function marker(g){
  const {x,z,h,w,l,band}=post
  // The reflective sleeve really is the selected surface, not a decal
  // drawn on top of the image. Its front plane is the hit-test plane.
  const body=0x25272a
  g.box('ironwork',x,h/2,z,w-.004,h,l-.004,body)
  g.box('basic',x,band,z,w,.164,l,0xffbf21)
  g.box('ironwork',x,.064,z,w,.128,l,0x464541)
  g.box('ironwork',x,h-.026,z,w,.049,l,0x444645)
  g.box('ironwork',x,h-.002,z,w-.018,.004,l-.018,0x64625b)
  for(const dx of [-.061,.061]){
    for(const y of [.114,.742])g.rod([x+dx,y,z-l/2-.001],[x+dx,y,z-l/2+.006],.008,.008,0x8d8780,6,'rail')
  }
}
function stripes(g){
  const width=.109
  for(let i=-9;i<=8;i++){
    const x=(i+.5)*pitch
    for(const [at,sg] of [[-.143,1],[-7.431,-1]]){
      if(sg<0&&x>-3&&x<15.47)continue
      const stop=at+5.46*sg
      g.floor('paint',x,(at+stop)/2,width,5.46,.002,yellow)
      g.floor('paint',x,at,.417,.101,.0022,yellow)
      g.floor('paint',x+pitch/2,stop,pitch+.002,.088,.002,yellow)
      if(sg<0||Math.abs(i)>2){
        for(const d of [-.731,.731]){
          const tx=x+pitch/2+d,tz=stop-sg*.96
          g.box('ironwork',tx,.051,tz,.595,.102,.195,0x353531)
          g.box('ironwork',tx,.109,tz,.534,.036,.153,0x323434)
          for(const e of [-1,1])g.box('basic',tx+e*.156,.082,tz,.106,.104,.159,0xeeb739)
        }
      }
    }
    for(let j=0;j<4;j++){
      const w=pitch/4
      g.floor('basic',x+w*(j+.5),5.474,w,.142,.0018,0x534f49)
      g.floor('service',x+w*(j+.5),5.474,w-.006,.135,.003,0x8d8981,grating)
    }
  }
  for(const x of [-19,-15,-11,9,13,17])g.floor('paint',x,-3.78,1.826,.122,.002,0xe5e1d5)
}
function core(g,r){
  const {box,wall}=strip(g,1,-9.62,-1)
  const cream=0xd3ccc1
  box('wall',3.522,2.504,6.59,6.951,5.008,17.29,cream)
  for(let i=0;i<7;i++){
    const u=-.821+i*2.47
    box('wall',.037,2.478,u,.024,4.749,2.448,tint(0xd9d4c9,1.028+.094*r()))
    box('wall',-.046,.182,u,.162,.364,2.452,0x83837e)
    box('basic',-.062,2.33,u-1.223,.164,4.66,.096,0x8b8986)
    if(i===0||i===4){
      box('basic',-.019,1.29,u,.081,2.58,2.02,0x3c434a)
      wall('service',-.068,u-.898,u+.898,.053,2.412,0xbdbdb9,louvre)
      box('rail',-.53,2.86,u,1.436,.139,2.55,0x48575b)
      box('basic',-.111,2.669,u,.193,.136,.684,0x5d7e72)
    }else{
      for(const y of [1.64,2.988]){
        box('basic',-.026,y,u,.107,1.14,1.99,0x515456)
        wall('service',-.088,u-.967,u+.967,y-.523,y+.523,0x829096,shutter)
      }
    }
  }
  box('rail',-.07,4.61,6.58,.256,.632,17.35,0x69757b)
  for(const y of [4.46,4.641,4.842])box('rail',-.203,y,6.58,.012,.021,17.358,0x424949)
  box('basic',-.17,4.978,6.58,.293,.133,17.397,0xc9c8bf)
  for(const u of [2.261,3.94,5.61,7.286,12.184]){
    box('wall',.924,5.578,u,1.346,1.183,1.558,0xa1a5a8)
    wall('service',.232,u-.75,u+.75,5.056,6.123,0xe5e1d3,blower)
  }
  for(const u of [-1.857,8.707,14.662]){
    g.rod([u,0,-9.319],[u,4.344,-9.319],.063,.063,0x98948d,9,'rail')
    for(const y of [.235,1.46,3.85])box('rail',-.249,y,u,.236,.055,.17,0x545959)
  }
}
function skyline(g,r){
  for(const [axis,edge,sign] of [[1,6,1],[1,-18,-1],[0,-26,-1],[0,26,1]]){
    const {box,wall}=strip(g,axis,edge,sign)
    for(let j=-5;j<=5;j++){
      const u=18*j+6*r(),d=16+34*r()
      const w=12+7.9*r(),kind=r()<.44?'apt':'glass'
      const stories=1+Math.floor(1.5+r()**1.88*7),height=stories*4.7
      const stone=tint(0xb3b3ab,.73+.219*r()),shade=tint(0xc7c9cd,.7+r()*.316)
      box('roof',d+5.314,(height-15)/2,u,10.61,height+15,w,stone)
      box('roof',d+5.29,height+1.09,u-1.79,4.79,2.18,w*.49,stone)
      box('rail',d+5.3,height+.023,u,10.91,.15,w+.27,0xb6b0a4)
      for(let k=-2;k<stories;k+=2){
        const y=k*4.7,size=Math.min(stories-k,2)
        const uv=kind==='apt'?[.013,.012,.981,.633*size/2]:[(j&1)?.508:.007,.009,(j&1)?.991:.49,.476*size/2]
        wall(kind,d-.019,u-w*.493,u+w*.493,y,y+4.7*size,shade,uv)
        box('basic',d-.038,y,u,.25,.237,w,stone)
      }
      for(const x of [-.451,.413])box('basic',d-.07,(height-9)/2,u+x*w,.36,height+9,.354,stone)
      if(stories>3){
        const p=u-3+r()
        box('rail',d+4,height+1.53,p,.061,4.47,.067,rail)
      }
    }
  }
}
function section(g){
  const w=2.47
  g.material('sliceConcrete','SECTIONFACE','resin')
  g.material('sliceRoof','DECK','resin')
  g.material('sliceSky','BACKDROP')
  g.material('sliceStrip','MARKING')
  g.material('sliceRail','RAIL')
  g.material('sliceVent','MAP CURB','metal')
  g.quad('sliceSky',[4,-12,-22],[4,-12,20],[4,16,20],[4,16,-22],0xffffff)
  g.box('sliceConcrete',0,-1.63,-5.269,w,3.254,22.744,0x728084)
  g.floor('sliceRoof',0,-5.51,w,22.26,0,0xb8bbba)
  g.box('sliceConcrete',0,wall.h/2,wall.z,w,wall.h,wall.l,0xacaeaa)
  g.box('sliceRail',0,1.031,wall.z,w,.018,wall.l,0x7f8988)
  for(const y of [1.182,1.394])g.box('sliceRail',0,y,depth+.137,w,.045,.047,rail)
  g.box('sliceRail',1.175,1.237,depth+.137,.046,.438,.054,rail)
  g.floor('sliceStrip',0,5.317,w,.087,.002,yellow)
  for(let j=0;j<4;j++){
    const s=w/4
    g.floor('sliceVent',(j-1.5)*s,5.474,s-.007,.131,.0028,0x8d8981,grating)
  }
}
// Overhead and high oblique views can see the street below this roof.
// Give the building its full depth and keep the lane off the roof plane.
function below(g){
  g.material('pavement','MAP','patch')
  g.floor('pavement',0,0,189,144,-14.41,0x999b99,[0,0,11,9])
  g.box('wall',0,-7.23,-5.432,52.17,14.44,22.412,0x797877)
  g.box('rail',0,-.24,5.824,52.29,.416,.15,0x595d61)
  for(let k=0;k<3;k++)g.box('rail',0,-.67-3.81*k,5.862,52.3,.31,.126,0x5b6166)
  g.floor('pavement',0,7.708,62,3.498,-14.28,0xb0afa9,[0,0,12,.89])
  g.box('basic',0,-14.328,9.416,62,.195,.184,0xd9d4cf)
  for(let k=-7;k<=7;k++){
    g.floor('basic',k*4.7,13.76,2.46,.15,-14.38,0xd3bf9a)
    if(k%2)g.floor('service',k*4.7,9.713,.739,.394,-14.368,0x696763,grating)
  }
}
function build(args){
  const g=outdoorsKit(args),r=random(281)
  g.material('service','MAP CURB','metal')
  g.material('rail','RAIL')
  g.material('wall','PARAPET','resin')
  g.material('deck','DECK','resin')
  g.material('glass','MAP FACADE OFFICES','glass')
  g.floor('deck',0,-5.512,52,22.265,0,0xb8bbba)
  stripes(g);marker(g);section(g);below(g)
  parapet(g,r,strip(g,1,depth,1),52)
  parapet(g,r,strip(g,1,-16.641,-1),52)
  for(const i of [-1,1])parapet(g,r,strip(g,0,i*26,i),34)
  core(g,r);skyline(g,r)
  return g.finish()
}
export const roof={build,sun:[-.57,.865,.406],origin:[-.72,0,-.63],
  maps:['metal','resin','apt','glass','patch'],limits:{west:-25.43,east:25.43,front:-16.1,rear:5.55}}
export const cores=[{x:6.58,z:-13.11,w:17.337,l:7.502,h:5.011}]
export function otherCars(){
  return [[3,.1,0x494b4a],[5,-.042,0x9c9089],[-4,.094,0x3b495b],[-5,0,0xb1b1ae],[-2,-10.214,0x843022],[-3,-10.285,0x465052],
    [6,-10.156,0xbda894]].map(([i,z,color],j)=>({id:'roof'+j,car:j%3?'b17':'golf',x:i*pitch+.021*j,z:z<0?z:z+2.81,
      yaw:(z<0?Math.PI:0)+.013*j-.03,color}))
}
export const deckPlan={
  ground(ctx){
    ctx.fillStyle='#7a7f7e';ctx.fillRect(-26,-16.6,52,22.2)
    ctx.fillStyle='#e9b753'
    for(let i=-9;i<=8;i++){
      const x=(i+.5)*pitch
      ctx.fillRect(x-.052,-.143,.104,5.46)
      ctx.fillRect(x,5.273,pitch,.088)
      if(x<-3||x>15.47)ctx.fillRect(x-.052,-12.89,.104,5.46)
    }
    ctx.fillStyle='#8c918d';ctx.fillRect(-2,-16.57,17.27,6.959)
  },
  line(x,z){
    if(z>depth)return 0x7f8b93
    const edge=Math.abs(Math.abs(x%pitch)-pitch/2)
    if(z>-.143&&z<5.34&&(edge<.054||z>5.274))return yellow
    return 0x7a7f7e
  }
}
