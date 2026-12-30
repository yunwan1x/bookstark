import {strip} from './residential.js'
import {outdoorsKit,random,tint} from './outdoor-mesh.js'
import {greenery} from './street.js'

const stone=[.013,.515,.486,.985],grille=[.346,.68,.653,.989]
const shutter=[.34,.006,.66,.325],stucco=[.34,.346,.657,.656]
const window=[.017,.536,.489,.961]
function dock(g,side,r){
  const {pt,box,wall,floor}=side
  const rod=(a,b,d,k=d,color=0x716e67,n)=>g.rod(pt(...a),pt(...b),d,k,color,n)
  floor('patch',3.5,0,7,108,.755,0xc7c8c4,[0,0,1.76,27.1])
  box('basic',.228,.386,0,.439,.77,108,0x696863)
  for(let i=-7;i<=7;i++){
    const z=i*6.86-.75
    // Each loading position has a recessed, framed shutter and a hinged
    // bridge plate set behind a slightly worn concrete lip.
    const plaster=tint(0xe6e4dc,.911+.09*r())
    box('basic',6.19,5.195,z,1.828,10.39,6.852,plaster)
    wall('precast',5.09,z-3.405,z+3.405,.54,6.59,tint(0xefedee,1.13),stucco)
    box('basic',4.84,2.783,z,.65,4.12,4.198,0x30373b)
    wall('panel',4.45,z-1.967,z+1.967,.814,4.64,tint(0xbfc7c9,.84+.138*r()),shutter)
    for(let j=0;j<6;j++)box('ironwork',4.436,.924+j*.636,z,.024,.024,3.978,0x777978)
    for(const d of [-1,1]){
      box('basic',4.417,2.754,z+d*2.02,.287,4.11,.133,0x495054)
      box('ironwork',4.196,1.879,z+d*2.06,.09,2.27,.084,0xe3b459)
      box('ironwork',4.17,1.562,z+d*2.064,.104,.305,.106,0x222326)
      box('basic',1.412,3.166,z+d*3.276,.145,4.932,.155,0x495458)
      box('basic',1.409,1.324,z+d*3.273,.184,1.137,.184,0xd6a745)
      for(const y of [1.18,1.57])box('basic',1.405,y,z+d*3.274,.189,.155,.189,0x333532)
    }
    const deep=0x484d4f,gloss=0x797d7c
    box('basic',2.866,5.636,z,4.78,.128,6.858,0x898e8b)
    box('basic',.459,5.514,z,.117,.422,6.862,0x465968)
    for(const x of [1.46,2.907,4.59])box('basic',x,5.498,z,.166,.209,6.872,deep)
    rod([1.345,5.156,z-3.43],[1.345,5.156,z+3.43],.06,.06,0x87332a)
    for(const d of [-2.34,0,2.34]){
      box('basic',2.98,5.512,z+d,4.207,.168,.127,deep)
      box('basic',2.988,5.38,z+d,1.29,.085,.128,0xd1cbbd)
      box('basic',1.35,5.346,z+d,.04,.396,.032,gloss)
    }
    if(i%3===1){
      rod([1.331,.738,z-3.01],[1.331,5.16,z-3.01],.065,.065,0x9d4030)
      for(const y of [1.12,3.33,4.93])rod([1.33,y-.06,z-3.01],[1.33,y+.06,z-3.01],.093,.093,deep)
      box('basic',1.123,1.647,z-3.01,.267,.84,.561,0x993125)
      box('basic',.967,1.65,z-3.01,.053,.634,.435,0x642d27)
    }
    wall('glass',5.218,z-3.25,z+3.25,6.835,9.63,0xc5ccd0,window)
    for(const y of [6.82,9.63,10.32])box('basic',5.13,y,z,.37,.164,6.86,0xa59f91)
    for(let j=0;j<4;j++){
      const u=z+1.715*(j-1.5)
      wall('precast',.008,u-.856,u+.856,.066,.759,tint(0xd1cabe,.79+r()*.26),stucco)
      box('paving',.103,.742,u,.206,.102,1.705,0xa4a298,stone)
      box('basic',.058,.034,u,.093,.068,1.702,0x595449)
      if(j===0||j===3){
        box('ironwork',.026,.424,u,.048,.49,.265,0x292b2b)
        box('basic',.001,.461,u,.007,.12,.214,0xd4a44d)
      }
    }
    box('ironwork',1.672,.766,z,2.81,.044,2.309,0x565b5e)
    for(const x of [.39,2.8])box('basic',x,.791,z,.114,.005,2.294,0x968259)
    floor('panel',-.265,z-1.316,.318,.664,.005,0x777877,grille)
  }
}

function guard(g,side,r,mark){
  const {pt,box,floor,wall}=side
  const metal=0xb7bbbb
  floor('bed',3.24,0,6.14,106,.136,0xd0c997,[0,0,3.716,54])
  for(let i=-15;i<=15;i++){
    const z=i*3.18+mark.z
    const stoneTint=tint(0xc4c2bb,.94+r()*.13)
    for(const q of [-1.06,0,1.06])box('paving',.099,.081,z+q,.19,.161,1.052,stoneTint,stone)
    box('ironwork',.192,.538,z,.118,.946,.127,0x939997)
    box('ironwork',.185,1.026,z,.159,.044,.158,0x7a7b76)
    box('basic',.196,.203,z,.254,.103,.275,0x979589)
    for(const y of [.452,.869]){
      box('ironwork',.075,y,z,.091,.138,3.174,metal)
      box('ironwork',.063,y+.059,z,.111,.019,3.174,0xe4dfd4)
      box('ironwork',.029,y-.032,z,.012,.016,3.175,0x787a76)
      for(const u of [-.084,.084])g.rod(pt(.014,y,z+u),pt(.031,y,z+u),.016,.016,0x968e85)
    }
    if(!i){
      box('ironwork',.021,mark.h,z,.032,.177,.302,0xd3d2c8)
      box('basic',.004,mark.h,z,.008,.132,.251,0xcc231b)
      for(const dz of [-.137,.137])g.rod(pt(.002,mark.h,z+dz),pt(.008,mark.h,z+dz),.006,.006,0x7e7971)
    }
    // Tall mesh enclosure on the far side of planted ground.
    box('ironwork',2.086,1.237,z,.081,2.286,.079,0x274c40)
    wall('mesh',2.11,z-1.596,z+1.596,.224,2.353,0x3a5d4d)
    for(const y of [.251,1.22,2.35])box('ironwork',2.084,y,z,.042,.045,3.203,0x275141)
    if(i%2===1||i%2===-1)greenery(g,r,...pt(1.14,.123,z-.27).filter((_,j)=>j!==1),.842+r()*.217)
    for(let j=0;j<5;j++){
      const u=z+(j-2)*.621
      for(let k=0;k<3;k++){
        const x=.39+.839*r(),v=r()<.5?.004:.504,h=.387+r()*.344
        g.quad('hedge',pt(x,.113,u-.469),pt(x,.113,u+.469),pt(x+.142,h,u+.469),pt(x+.142,h,u-.469),0xa09965,[.505,v,.993,v+.49])
      }
    }
  }
  for(let i=-3;i<=3;i++){
    const u=i*15.776
    box('roof',8.21,5.19,u,4.113,10.51,15.76,0xc2bfb9)
    wall('glass',6.079,u-7.85,u+7.85,.194,10.135,0xd2d6db,[.5,.016,.986,.984])
    for(const y of [.742,3.89,7.08,10.35])box('basic',5.943,y,u,.37,.531,15.763,0xbab6a8)
  }
}
export function depot({land,rail,mark}){
  return args=>{
    const g=outdoorsKit(args),r=random(5258)
    g.material('panel','MAP FACADE','metal')
    g.material('precast','MAP CURB','metal')
    g.material('glass','MAP FACADE','glass')
    g.material('mesh','MESH')
    g.material('patch','MAP','patch')
    g.floor('asphalt',0,0,29,143,0,0xb4b5b6)
    dock(g,strip(g,0,land,-1),r)
    guard(g,strip(g,0,rail,1),r,mark)
    for(let j=-10;j<=10;j++){
      const z=j*4.94
      for(const [x,color] of [[rail-.258,0xdeb65a],[land+.44,0xdfdac6]])g.floor('paint',x,z,.088,4.935,.004,color)
      if(Math.abs(j)>1)g.floor('paint',.04,z,.102,2.16,.004,0xd5b66a)
    }
    for(const x of [land+1.03,rail-1.07])for(let i=0;i<2;i++){
      const z=i?9.92:-10.24
      for(let j=0;j<5;j++)g.floor('paint',x,z+.461*j,1.267,.133,.004,0xd5d3c9)
    }
    for(const z of [-54,54]){
      for(const u of [-25,-8,9])g.quad('glass',[u,0,z],[u+17,0,z],[u+17,9.77,z],[u,9.77,z],0xd0cecd)
    }
    return g.finish()
  }
}
