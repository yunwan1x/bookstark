import {outdoorsKit,random} from './outdoor-mesh.js'
import {boundary,strip,apartments} from './residential.js'
import {terrace,courtyard,estateMaterials} from './residential-roof.js'
import {greenery} from './street.js'

function barrier(g,line,gate){
  const {box,floor,rod}=g,post=-1.924
  floor('paint',0,line-.18,3.53,.36,.004,0xfffdf2)
  // Access pedestal, hinge, optical reader and the padded moving arm.
  box('paving',post,.078,gate,.584,.156,.739,0xada797)
  box('iron',post,.19,gate,.356,.164,.423,0x4f5353)
  box('basic',post,.715,gate,.326,1.066,.388,0xd7d5ca)
  box('ironwork',post,.952,gate,.338,.568,.394,0x333c40)
  box('ironwork',post,1.242,gate,.335,.074,.395,0xbfc1b9)
  box('basic',post,.433,gate+.196,.311,.392,.013,0x50565b)
  for(let i=0;i<5;i++)box('ironwork',post,.36+i*.028,gate+.207,.204,.016,.02,0x2e383b)
  box('basic',post,1.115,gate+.211,.254,.105,.018,0x121a21)
  for(let j=-1;j<=1;j++)box('ironwork',post+j*.053,1.115,gate+.224,.039,.029,.014,0xff482a)
  rod([post-.058,.922,gate-.04],[post+.271,.922,gate-.04],.116,.116,0x1f252b,16,'ironwork')
  box('basic',0,.9265,gate-.033,3.52,.129,.066,0xf0f1ef)
  box('ironwork',0,.854,gate-.03,3.497,.018,.049,0x2a3135)
  for(let j=-4;j<=4;j++)box('basic',j*.397,.9265,gate-.033,.187,.131,.069,0xc73026)
  box('ironwork',1.766,.923,gate-.033,.051,.135,.079,0x292d31)
  for(const sign of [-1,1]){
    const x=sign*2.062,z=gate+1.48
    box('iron',x,.064,z,.278,.128,.276,0x818484)
    rod([x,.059,z],[x,.99,z],.069,.064,0x26282a,12,'ironwork')
    for(const h of [.637,.82])rod([x,h,z],[x,h+.09,z],.07,.068,0xeaba38,12)
  }
  for(const [x,z] of [[1.956,gate],[-1.917,gate-1.29]]){
    box('basic',x,.594,z,.135,1.188,.116,0x475154)
    box('iron',x,1.161,z,.191,.291,.241,0xb8bcba)
    box('ironwork',x,1.166,z+.123,.166,.255,.034,0x171c21)
    rod([x,1.185,z+.109],[x,1.185,z+.148],.052,.047,0x354251,14,'ironwork')
  }
}

function drain(g,z,w){
  g.floor('basic',0,z,w,.184,.0005,0x171c1e)
  for(const a of [-1,1])g.box('iron',0,.001,z+a*.087,w,.002,.013,0x757678)
  const n=Math.floor(w/.035)
  for(let i=0;i<n;i++){
    const x=w*((i+.5)/n-.5)
    g.box('iron',x,.0005,z,.016,.002,.172,i%12===0?0x716d68:0x545859)
  }
  g.box('iron',0,.001,z,w,.002,.014,0x636468)
}

function wall(g,side,edge,crest,indicator){
  const key=side<0?'west':'east'
  const x=side*edge,outer=x+side*.248
  const H=crest.height
  const top=z=>Math.max(1.026,H(z)+1.08)
  const {box,quad,rod}=g
  const slab=(k,a,b,lo,hi,col,dx=0)=>{
    const d=x-side*dx
    quad(k,[d,lo(a),a],[d,lo(b),b],[d,hi(b),b],[d,hi(a),a],col)
  }
  const cap=(k,u,v,a,b,height,color)=>{
    quad(k,[u,height(a),a],[v,height(a),a],[v,height(b),b],[u,height(b),b],color)
  }
  for(let i=-24;i<133;i++){
    const a=i*.25,b=a+.25
    slab(key+'Concrete',a,b,H,top,0xd7d5cd,-.024)
    slab(key,a,b,z=>H(z)+.633,z=>H(z)+.765,0x496766,-.021)
    slab(key,a,b,z=>H(z)+.613,z=>H(z)+.633,0x97b6af,-.02)
    slab(key,a,b,H,z=>H(z)+.147,0x8f8d84,.018)
    cap(key,x-.018*side,outer,a,b,z=>H(z)+.147,0xbab9ac)
    if(i<61){
      cap(key,x+.019*side,outer,a,b,top,0x96938a)
      slab(key,a,b,z=>top(z)-.078,top,0x8b8981,-.019)
      slab(key,a,b,()=>-.34,top,0xc1bdb1,-.248)
      slab(key,a,b,z=>top(z)-.036,top,0x888477,-.018)
    }
    if(side<0){
      const u=x+.003
      quad('excavation',[u,-5,a],[u,-5,b],[u,H(b),b],[u,H(a),a],0x4a5155)
      quad('excavation',[u+.004,H(a)-.085,a],[u+.004,H(b)-.085,b],[u+.004,H(b),b],[u+.004,H(a),a],0x201e1f)
    }
    cap('paint',side*(edge-.175),side*(edge-.254),a,b,z=>H(z)+.0035,0xe4b63c)
  }
  box(key,x+.141*side,.534,-5.992,.255,1.08,.064,0xa8a18f)
  for(let i=0;i<10;i++){
    const z=-5.92+2.09*i
    box(key,x+side*.111,.991,z,.126,.15,.25,0x7f8079)
    box(key,x+side*.11,1.312,z,.054,.616,.064,0x3c494c)
    box(key,x+side*.108,1.63,z,.074,.044,2.073,0x515b5c)
    for(let j=1;j<13;j++)box(key,x+side*.124,1.328,z+j*.161,.018,.576,.022,0x596065)
  }
  for(const z of [-3.75,1.38,5.73,10.26,14.6,19.43,24.55,29.7]){
    box(key,x+.014*side,.457,z,.014,1.09,.021,0x888982)
    box(key,x+.005*side,H(z)+.387,z,.03,.021,.13,0xcccfc9)
  }
  if(side>0){
    const [px,y,z]=indicator
    box('ironwork',px+.016,y,z,.028,.349,.723,0xbac2bd)
    box('ironwork',px+.007,y,z,.012,.324,.688,0x242a2a)
    for(const s of [-1,1]){
      const a=z-.282,b=z-.128
      quad('basic',[px,y,a+.147],[px,y,b+.147],[px,y+.159*s,b],[px,y+.159*s,a],0xffcc28)
      quad('basic',[px,y,a+.463],[px,y,b+.463],[px,y+.159*s,b+.316],[px,y+.159*s,a+.316],0xffcc28)
    }
  }
  for(const z of [12.58,17.41,22.24,27.07]){
    const h=H(z)+1.97
    box('shade',x-.043*side,h,z,.078,.167,1.347,0x454f51)
    box('shade',x-.088*side,h-.01,z,.039,.092,1.204,0xf5fcfb)
  }
}

export const riseScene=({edge,crest,indicator,line,gate})=>args=>{
  const r=random(194),g=outdoorsKit(args)
  const {floor,box,quad,rod}=g
  for(const k of ['east','west']){
    g.material(k,'BASIC')
    g.material(k+'Concrete','RAMPWALL','Wall')
  }
  estateMaterials(g)
  g.material('ascent','ROAD CLIMB','Concrete')
  g.material('shade','BASIC')
  g.material('westLawn','MAP','bed')
  g.material('excavation','BASIC')
  // A linear approach, a curved transition and a horizontal apron.
  for(let i=-25;i<134;i++){
    const a=i*.25,b=a+.25,W=edge+.06
    quad('ascent',[-W,crest.height(b),b],[W,crest.height(b),b],[W,crest.height(a),a],[-W,crest.height(a),a],0xfff6ed)
  }
  floor('asphalt',0,-23.125,89,33.75,0,0xa29fa0)
  // Carry the section through the apron for a locked side view.
  const lip=-edge+.003
  quad('excavation',[lip,-5,-39],[lip,-5,-6],[lip,0,-6],[lip,0,-39],0x4a5155)
  quad('excavation',[lip+.004,-.085,-39],[lip+.004,-.085,-6],[lip+.004,0,-6],[lip+.004,0,-39],0x201e1f)
  for(const side of [-1,1]){
    floor('asphalt',side*2.9,-6.099,1.501,.319,-.004,0xb1aaa0)
    floor(side<0?'westLawn':'bed',side*7.07,14,9.469,40.48,-.094,0xaab27c,[0,0,4,20])
    wall(g,side,edge,crest,indicator)
    const along=strip(g,0,side*5.45,side)
    boundary(g,r,along,-13.9,16.3)
    // Keep the ground outside the retaining wall and below the lawn.
    // The western half disappears along with its wall in the section.
    floor(side<0?'westLawn':'bed',side*(edge+33),2,66,74,-.116,0x9aa679,[0,0,18,23])
    apartments(g,r,along,-22,27,6.6,false,terrace)
    courtyard(g,along,side)
    floor('paving',side*4.486,-10.2,1.989,7.8,.044,0xbcb4a2,[.507,.512,.992,.992])
    for(const z of [-4.35,1.24,7.72,13.65])greenery(g,r,side*(3.884+r()*.621),z,.69+r()*.182)
    rod([side*1.48,.44,16.57],[side*1.48,-1.67,33.3],.068,.068,0x8a3732,10,'shade')
    for(let j=0;j<6;j++)box('shade',0,.61-j*.387,17.3+j*3.06,4.311,.242,.319,0x918e88)
  }
  quad('shade',[-2.86,.88,15.79],[2.86,.88,15.79],[2.86,-1.78,33.54],[-2.86,-1.78,33.54],0x909292)
  box('shade',0,.936,15.9,5.35,.249,.476,0xb5b4ad)
  box('shade',0,-2.995,32.8,4.34,3.662,.3,0x2a2826)
  const across=strip(g,1,-21.17,-1)
  boundary(g,r,across,-25,25)
  apartments(g,r,across,-38,38,4.05)
  drain(g,-.79,4.09)
  barrier(g,line,gate)
  // At the open mouth there is a landing around the lifting barrier.
  // Take the wall-base detail onto the flat slab before the first road joint.
  for(const sign of [-1,1]){
    box('paving',sign*3.488,.068,-10.04,.122,.136,7.57,0x99948a,[.01,.516,.488,.981])
    for(let j=0;j<22;j++)floor('paving',sign*4.394,-6.44-.339*j,1.69,.337,.156,
      j%5===2?0xc4bcb0:0xb3aaa1,[.521,.518,.99,.674])
  }
  for(let j=-6;j<7;j++)floor('paint',j*4.9,-17.39,2.65,.128,.003,0xf9d381)
  return g.finish()
}
