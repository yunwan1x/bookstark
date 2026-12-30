import * as T from 'three'
import {group,mesh,boxes,randomSequence} from './primitives.js'
import {surfaceBatch,tubing} from './structures.js'
import {rounded} from './interior-materials.js'
import {crop} from './shuttle-finish.js'
import {tractorDriver} from './tractor-driver.js'
import {cabEquipment,lampX,lampY,warningBeacon} from './tractor-cab.js'
import {pools} from './apron.js'

const ink=0x17212a,steel=0x454f56,bright=0xb8c2c6,amber=0xe99e22,shell=0xf3eee1

// Baked panel seams and road spray on the painted skirt. The lower row
// holds the reflective bumper tape and equipment identification.
function enamel(){
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=512
  const g=canvas.getContext('2d'),rand=randomSequence(672)
  const tone=g.createLinearGradient(0,0,0,352)
  for(const [t,c] of [[0,'#d89023'],[.03,'#ffce64'],[.15,'#ffb729'],[.7,'#e49b21'],[1,'#915622']])tone.addColorStop(t,c)
  g.fillStyle=tone;g.fillRect(0,0,1536,355)
  for(let i=0;i<13400;i++){
    g.fillStyle=i%3?'#4429192c':'#fff6df3b'
    g.fillRect(rand()*1536,354-rand()**3*354,rand()*3+.4,rand()*2+.3)
  }
  for(const x of [52,258,659,786,1102,1428]){
    g.fillStyle='#704d27';g.fillRect(x,0,3,352)
    g.fillStyle='#fce5bc';g.fillRect(x+3,0,2,352)
    for(const y of [21,167,295]){
      g.fillStyle='#362e28';g.fillRect(x+9,y,7,7)
      g.fillStyle='#d7dad3';g.fillRect(x+10,y,5,3)
    }
  }
  g.fillStyle='#222b32';g.fillRect(0,357,1536,155)
  g.fillStyle='#ffbd34';g.fillRect(0,362,1536,144)
  g.fillStyle='#20252b'
  for(let i=-2;i<24;i++){
    g.beginPath()
    const x=i*82
    g.moveTo(x,362);g.lineTo(x+42,362);g.lineTo(x+174,506);g.lineTo(x+132,506);g.fill()
  }
  g.fillStyle='#f2f0e5';g.fillRect(1010,358,526,154)
  g.fillStyle='#123545';g.font='bold 104px sans-serif';g.fillText('BT  27',1088,474)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return new T.MeshPhysicalMaterial({map,roughness:.49,metalness:.14,clearcoat:.36,side:T.DoubleSide})
}

// Local -X points towards the nose. Keep the original drawbar and platform
// centreline. All wheel faces use the same GPU geometry as the high loader.
export function standTractor(train,mat,gear,sources,dusk){
  const root=group(train,-4.6),parts=[],rails=[],rubber=[],shadow=[[0,0,7.29,3.68]],bars=[]
  const add=(...p)=>parts.push(p)
  const body=surfaceBatch(),glass=surfaceBatch(),fittings=surfaceBatch(),lamps=surfaceBatch()
  const paint=new T.MeshStandardMaterial({color:amber,roughness:.44,metalness:.12})
  const roof=new T.MeshStandardMaterial({color:shell,roughness:.37,metalness:.19})
  roof.name='Tractor cab roof'
  const trim=new T.MeshStandardMaterial({color:ink,roughness:.76})
  const form=(x,y,z,l,h,w,r,m)=>{mesh(root,rounded(l,h,w,r),m,x,y,z).castShadow=true}
  form(0,.584,0,4.47,.469,1.728,.104,trim)
  form(-.02,.871,0,4.45,.379,1.987,.107,paint)
  form(1.064,1.121,0,2.068,.19,1.934,.084,paint)
  form(-1.149,2.204,0,2.032,.147,2.013,.068,roof)
  form(-2.277,.469,0,.187,.247,2.059,.054,trim)
  form(2.23,.477,0,.172,.224,1.925,.059,trim)
  const stripe=[.004,.025,.617,.025,.617,.278,.004,.278]
  const label=[.663,.022,.994,.022,.994,.295,.663,.295]
  const front=(batch,x,y,z,h,w,uv)=>batch.quad([x,y,z-w/2],[x,y,z+w/2],[x,y+h,z+w/2],[x,y+h,z-w/2],0xffffff,uv)
  front(body,-2.375,.398,0,.142,1.816,stripe)
  front(body,-2.383,.422,0,.112,.396,label)
  front(fittings,-2.262,.622,0,.351,.97,crop(634,630,609,482))
  add(-2.244,.799,0,.025,.412,1.024,ink)
  add(-2.153,1.067,0,.227,.082,1.887,ink)
  // A raised instrument binnacle and a matte dash close the gap below
  // the windscreen. Leave the upper rear pane open to the reversing driver.
  add(-1.957,1.151,0,.31,.198,1.754,0x26323a)
  add(-1.138,1.067,0,1.57,.012,1.793,ink)
  add(-1.895,1.277,-.438,.24,.136,.542,ink)
  for(const z of [-.561,-.383])rails.push([[-1.777,1.279,z],[-1.761,1.284,z],.104,steel],
    [[-1.762,1.284,z],[-1.758,1.285,z],.084,ink])
  for(let j=0;j<5;j++)add(-1.802,1.191,.189+j*.034,.019,.052,.013,ink)
  rails.push([[-1.819,1.178,.477],[-1.748,1.221,.477],.025,steel],
    [[-1.748,1.221,.477],[-1.748,1.221,.753],.025,steel],
    [[-1.748,1.221,.753],[-1.819,1.178,.753],.025,steel])
  add(-.259,1.203,0,.085,.327,1.833,ink)
  add(-.285,1.371,0,.064,.049,1.804,steel)
  add(-.286,1.731,0,.072,.716,.04,ink)
  add(-1.119,2.108,0,1.91,.067,1.851,ink)
  const nose=(k,top)=>[top?-1.949:-2.146,top?2.103:1.107,k*(top?.857:.916)]
  glass.quad(nose(-1,false),nose(1,false),nose(1,true),nose(-1,true))
  glass.quad([-.292,1.39,.899],[-.292,1.39,-.899],[-.292,2.103,-.857],[-.292,2.103,.857])
  const driver=tractorDriver(root,sources,dusk,trim,rails)
  const hubs=[]
  for(const k of [-1,1]){
    const side=(x,y,d=.999)=>[x,y,d*k]
    const pane=(x,top)=>[x,top?2.103:1.107,k*(top?.857:.916)]
    glass.quad(nose(k,false),pane(-.302,false),pane(-.302,true),nose(k,true))
    bars.push([nose(k,false),nose(k,true),.095,ink],[pane(-.29,false),pane(-.29,true),.085,ink],
      [pane(-.704,false),pane(-.704,true),.046,ink])
    add(-1.213,1.097,k*.916,1.901,.066,.07,ink)
    add(-1.096,1.562,k*.922,1.57,.043,.04,ink)
    add(-.842,1.286,k*.438,.162,.656,.491,ink)
    add(-.811,1.626,k*.438,.131,.171,.309,ink)
    add(-1.089,1.017,k*.438,.56,.141,.48,0x29333b)
    for(const r of [-1,1])add(-1.119,1.081,k*.438+r*.202,.424,.063,.069,0x323e46)
    rails.push([[-2.038,1.972,.881*k],[-2.147,1.948,1.171*k],.032,steel],
      [[-2.147,1.948,1.171*k],[-2.147,1.699,1.171*k],.025,steel],
      [[-2.131,1.131,k*.683],[-2.187,1.14,k*.683],.058,ink])
    form(-2.151,1.767,1.174*k,.119,.327,.187,.048,trim)
    add(-2.088,1.767,k*1.174,.012,.276,.151,bright)
    add(-2.232,.799,k*.766,.078,.263,.386,ink)
    front(lamps,lampX,lampY-.1045,k*.766,.209,.349,crop(632,34,611,266,k<0))
    front(lamps,2.222,.79,k*.741,.154,.323,crop(632,322,611,254,k<0))
    const skin=(a,b,y,h,d,uv)=>body.quad(side(a,y,d),side(b,y,d),side(b,h,d),side(a,h,d),0xffffff,uv)
    // Separate the flat bottom of the door from the two wheel openings.
    skin(-2.106,2.107,.789,1.024,.995,[0,.48,1,.48,1,.998,0,.998])
    for(const [a,b] of [[-2.106,-1.939],[-.908,.804],[1.846,2.107]]){
      skin(a,b,.435,.791,.995,[(a+2.11)/4.22,.32,(b+2.11)/4.22,.32,(b+2.11)/4.22,.48,(a+2.11)/4.22,.48])
    }
    skin(k>0?-.787:-.178,k>0?-.178:-.787,.589,.766,1.001,label)
    skin(.077,.742,.469,.55,1.004,stripe)
    fittings.quad(side(.094,.595,1.002),side(.744,.595,1.002),side(.744,.943,1.002),side(.094,.943,1.002),shell,crop(634,630,610,465))
    add(-.214,.733,k*1.008,.027,.589,.023,ink)
    add(-.402,.954,k*1.024,.205,.043,.047,ink)
    add(-.391,.363,k*.951,.977,.081,.273,steel)
    for(let j=0;j<3;j++)add(-.393,.413,k*(.966+.041*j),.95,.02,.026,bright)
    for(const x of [-1.426,1.325]){
      const radius=.401
      const pivot=group(root,x,radius,k*1.059)
      const hub=mesh(pivot,gear.wheel,gear.material)
      hub.scale.set(radius/.48,radius/.48,k*radius/.48)
      hubs.push(pivot)
      rubber.push([x,radius,.881*k,.8,.8,.29,0x1b1d21])
      shadow.push([x,.896*k,1.45,1.11])
      const arc=(i,r)=>side(x+r*Math.cos(i*Math.PI/16),radius+r*Math.sin(i*Math.PI/16),1.025)
      for(let i=0;i<16;i++)bars.push([arc(i,.472),arc(i+1,.472),.067,ink])
      add(x+.508,.363,k*.925,.037,.435,.321,ink)
    }
    for(let j=0;j<4;j++)add(-1.202,2.283,k*(.196+j*.149),1.391,.026,.051,bright)
    add(.998,1.229,k*.596,1.704,.04,.036,steel)
    for(let j=0;j<4;j++)add(1.04+j*.211,1.245,k*.627,.048,.038,.057,bright)
    add(1.41,1.215,k*.943,.541,.04,.044,ink)
    add(2.101,.862,k*.74,.231,.243,.393,steel)
    add(2.358,.434,k*.263,.434,.129,.102,steel)
  }
  const top=(x,z)=>[x,1.221,z]
  fittings.quad(top(.136,-.57),top(1.884,-.57),top(1.884,.57),top(.136,.57),steel,crop(637,631,603,468))
  add(2.47,.386,0,.184,.205,.545,steel)
  rails.push([[2.47,.273,0],[2.47,.61,0],.092,bright])
  add(-.453,2.309,0,.274,.08,.277,ink)
  const beacon=warningBeacon(root,roof,dusk)
  boxes(root,mat,parts).castShadow=true
  boxes(root,mat,rubber,new T.CylinderGeometry(.5,.5,1,36).rotateX(Math.PI/2))
  tubing(root,mat,bars)
  mesh(root,body.geometry(),enamel())
  mesh(root,fittings.geometry(),new T.MeshStandardMaterial({map:gear.map,vertexColors:true,roughness:.58,side:T.DoubleSide}))
  const cab=cabEquipment(root,glass,lamps,gear,dusk,rails)
  // Retain real airframe and cab-roof occlusion wherever PCF is active.
  root.traverse(part=>{
    if(part.isMesh&&!part.material.isMeshBasicMaterial)part.receiveShadow=true
  })
  pools(root,shadow)
  return (distance,time)=>{
    driver(cab(distance,time))
    for(const hub of hubs)hub.rotation.z=-distance/.401
    beacon(time)
  }
}
