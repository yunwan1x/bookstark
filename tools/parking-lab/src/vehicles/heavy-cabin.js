import * as T from 'three'
import {kit} from '../scenes/city/people.js'
import {polymerCoats,resinFunctions,resinLighting} from '../scenes/city/bus-polymer.js'
import {tex,quadBatch,sheet,label} from '../scenes/city/geom.js'
import {pads} from './heavy-wheel.js'

const seal=0x0b0e11,pad=0x242831,trim=0x35393c,bezel=0x1d2023
const metal=0x898e92,red=0xaa241b,wood=0x75402c,steel=0x4b5056
const key=0x373b3e,sides=[-1,1]
const finish=c=>c===wood?14:c===metal?6:polymerCoats.get(c)||5

// One triplanar grain map for leather, soft-touch mouldings and ABS.
// The coach has a thin figured veneer below its sweeping switch plate.
function surfaces(polymer){
  const material=new T.MeshPhongMaterial({vertexColors:true,specular:0x24282d,shininess:29,side:T.DoubleSide})
  const skin=tex(polymer,true,2,false)
  material.addEventListener('dispose',()=>skin.dispose())
  material.onBeforeCompile=s=>{
    s.uniforms.polymer={value:skin}
    const fields='varying vec3 cabPos; varying float cabFinish; varying vec2 vMapUv;\n'
    s.vertexShader=fields+'attribute float coat;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncabPos=position; cabFinish=coat; vMapUv=uv;')
    s.fragmentShader=fields+resinFunctions+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=cabPos;
        float fade=1.-smoothstep(1.8,7.,length(vViewPosition));
        if(cabFinish>13.5){
          float whorl=sin(p.x*29.+sin(p.y*203.))+sin(p.x*51.-p.y*94.);
          float ring=sin(p.y*979.+whorl*2.3+p.x*7.);
          diffuseColor.rgb*=.92+.13*whorl+.12*ring;
        }`)
      .replace('#include <normal_fragment_maps>',resinLighting)
      .replace('#include <lights_phong_fragment>','#include <lights_phong_fragment>\nmaterial.specularShininess=shine;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.098;')
  }
  return material
}
function steering(bus,material){
  const rotor=new T.Group(),column=new T.Group(),b=kit(finish)
  column.name='大车转向柱'
  column.rotation.x=bus?-.965:-.871
  column.position.set(0,bus?-.201:-.178,bus?.283:.336)
  column.add(rotor)
  // The two Blender wheel moulds have different spoke counts and pads.
  for(const [tint,pos,idx] of pads[bus?'coach':'stake']){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos.map(v=>v*.0001),3))
    g.setIndex(idx);g.computeVertexNormals()
    b.add(g,tint,0,0,0)
  }
  b.add(new T.TorusGeometry(.206,.0208,12,72),bus?0x1d2026:trim,0,0,0)
  b.add(new T.TorusGeometry(.187,.0025,5,72),0x656665,0,0,.007)
  for(const s of sides){
    const turn=s<0?Math.PI:0
    if(bus)b.add(new T.TorusGeometry(.206,.0213,10,16,.72),0x223555,0,0,0,0,0,turn-.44)
    for(const u of [-.445,.284])b.add(new T.TorusGeometry(.206,.0219,12,2,.019),0x101317,0,0,0,0,0,turn+u)
    if(bus)for(let i=0;i<3;i++){
      b.box(s*(.094+i*.016),.011,.033,.012,.017,.006,key,0,0,-s*.18)
      b.box(s*(.094+i*.016),.012,.036,.005,.0015,.001,metal)
    }
  }
  for(const [r,z,col] of [[.042,.045,seal],[.04,.048,metal],[.035,.05,0x171f26]])
    b.add(new T.CylinderGeometry(r,r,.005,36).scale(bus?1:1.184,1,bus?1:.822),col,0,.013,z,0,Math.PI/2)
  for(let i=0;i<3;i++){
    if(bus)b.add(new T.TorusGeometry(.027-.007*i,.002,6,20,Math.PI*.97),metal,0,.006,.055)
    else b.box(0,.024-.01*i,.055,.059-.014*i,.004,.004,metal)
  }
  if(!bus)b.box(0,.008,.055,.004,.038,.004,metal)
  b.box(0,-.041,.044,.017,.002,.005,seal)
  const skin=new T.Mesh(b.geometry(),material)
  rotor.add(skin)
  return {column,rotor}
}
function round(b,x,y,z,w,h,depth,r,tint,yaw=0,pitch=0){
  const p=new T.Shape(),u=w/2,v=h/2
  p.moveTo(-u+r,-v).lineTo(u-r,-v).quadraticCurveTo(u,-v,u,-v+r)
    .lineTo(u,v-r).quadraticCurveTo(u,v,u-r,v).lineTo(-u+r,v)
    .quadraticCurveTo(-u,v,-u,v-r).lineTo(-u,-v+r).quadraticCurveTo(-u,-v,-u+r,-v)
  const bevel=Math.min(.005,r*.48,depth*.21)
  const g=new T.ExtrudeGeometry(p,{depth:depth-2*bevel,bevelSegments:2,bevelSize:bevel,
    bevelThickness:bevel,curveSegments:3,steps:1})
  g.translate(0,0,-depth/2+bevel)
  g.rotateX(pitch)
  b.add(g,tint,x,y,z,yaw)
}
// Model the entire dash as one curved arc. Both extremes bend around
// the column and the top pad runs back towards the demister outlets.
function fascia(b,bus){
  const w=[],col=[],idx=[]
  const section=[
    [-.34,-.19,.34],[-.34,.069,.44],[-.18,.069,.84],[-.155,.087,.92],
    [-.146,.085,.3],[.072,-.027,.54],[.125,.015,.57],[.144,.019,.83],[.151,.014,1],
    [.154,-.005,1.2],[.15,-.061,1],[.121,-.165,.86],[.084,-.19,.68],[-.34,-.19,.31]
  ]
  const bend=x=>(bus?.361:.308)*x*x
  const fall=x=>bus?.123*x*x:Math.min(.055,Math.max(0,Math.abs(x)-.235)*.38)
  for(let j=0;j<=64;j++){
    const x=-.548+(bus?1.426:1.482)*j/64
    for(let i=0;i<section.length;i++){
      const [y,z,shade]=section[i],k=w.length/3,m=section.length
      w.push(x,y-fall(x),z+bend(x))
      col.push(shade,shade,shade)
      if(j&&i)idx.push(k-m-1,k-m,k,k-m-1,k,k-1)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,a] of [['position',w],['color',col]])g.setAttribute(name,new T.Float32BufferAttribute(a,3))
  g.setIndex(idx);g.computeVertexNormals()
  b.add(g,bus?0x333138:0x52585b,0,0,0)
  for(const [h,dep,c,dh] of [[-.145,.088,seal,.008],[-.155,.09,metal,.005],[-.181,.088,bus?wood:steel,bus?.049:.018]]){
    const strip=new T.PlaneGeometry(bus?1.414:1.478,dh,60,3),v=strip.attributes.position
    for(let i=0;i<v.count;i++){
      const x=v.getX(i)+(bus?.167:.199)
      v.setXYZ(i,x,v.getY(i)+h-fall(x),bend(x)+dep+(bus?Math.sin(i/61*1.04)*.007:0))
    }
    strip.computeVertexNormals();b.add(strip,c,0,0,0)
  }
  if(bus){
    // A long curved sun hood and bare metal lip trace the dial binnacle.
    for(let i=-14;i<14;i++){
      const x=i*.0185,y=t=>.148-.045*(t/.259)**4
      b.tube([x,y(x),.059],[x+.0185,y(x+.0185),.059],.013,pad,9)
      b.tube([x,y(x)-.006,.073],[x+.0185,y(x+.0185)-.006,.073],.0027,metal,6)
    }
  }
}

function mechanics(b,bus){
  const column=bus?.283:.336
  // Conceal the reversed exterior UVs along the toe board.
  const span=bus?1.51:2.151
  round(b,span/2-.535,-.563,-.014,span,.604,.121,.03,pad)
  round(b,-.034,-.488,.067,.807,.323,.122,.028,bezel)
  round(b,-.469,-.596,.116,.159,.534,.248,.037,pad)
  round(b,.661,-.533,.087,.394,.557,.124,.031,trim)
  round(b,-.076,-.811,.382,.935,.059,.694,.024,seal)
  for(let i=-6;i<7;i++)b.box(i*.054,-.775,.351,.007,.008,.541,0x242428)
  b.tube([0,-.613,.105],[0,-.198,column],.074,pad,18)
  for(let i=0;i<7;i++)b.cyl(0,-.35+.017*i,column-.069+.008*i,.092,.096,.017,seal,0,.44)
  for(const s of sides){
    b.tube([0,-.264,column-.065],[s*.207,-.205,column-.12],.011,pad,10)
    b.tube([s*.168,-.216,column-.11],[s*.261,-.19,column-.132],.018,bezel,14,.021)
    for(let i=0;i<3;i++){
      const x=.229+i*.009
      b.tube([x*s,-.199+i*.003,column-.128],[s*(x+.002),-.199+i*.003,column-.128],.0205,metal,12)
    }
    b.box(s*.083,-.655,.258,.102,.029,.16,seal,0,-.36)
    for(let j=-4;j<=4;j++)b.box(s*.083+j*.01,-.638,.258,.006,.007,.16,steel,0,-.36)
  }
  // Fluted gaiter, gear knob and an angled stack of climate controls.
  const x=bus?.462:.504
  round(b,x,-.55,.541,.219,.186,.234,.041,pad)
  for(let i=0;i<5;i++)b.cyl(x,-.443+i*.012,.531,.063-i*.007,.071-i*.007,.018,seal)
  b.tube([x,-.405,.531],[x-.058,-.183,.624],.014,steel,12)
  b.egg(x-.058,-.166,.624,.042,.052,.047,bus?wood:pad)
  b.egg(x-.058,-.132,.624,.035,.021,.036,seal)
  round(b,.681,-.328,.201,.31,.178,.092,.021,bezel,-.37)
  for(const h of [-.27,-.36]){
    b.box(.69,h,.25,.241,.053,.021,seal,-.37)
    for(const s of sides)b.cyl(.69+s*.096,h,.269+s*.037,.022,.022,.025,steel,0,Math.PI/2)
    b.box(.69,h,.267,.133,.021,.007,0x4e6657,-.37)
  }
  for(const x of [-.343,.344,.617]){
    const z=-.131+.32*x*x
    b.box(x,.127-.11*x*x,z,.166,.017,.048,seal,-.39*x,.3)
    for(let i=-3;i<=3;i++)b.box(x+i*.021,.137-.11*x*x,z+i*.021*.39*x,.011,.006,.044,pad,-.39*x,.32)
  }
  if(!bus){
    // FAW-style vertical outlet at either side, raised central dash tray.
    round(b,.648,.071,.034,.512,.074,.186,.023,trim)
    round(b,.647,.115,.034,.468,.012,.135,.005,seal)
    b.tube([.526,.047,.212],[.487,.127,.34],.012,trim,12)
    b.tube([.487,.127,.34],[.493,.137,.409],.021,key,16)
    b.cyl(.49,.138,.407,.016,.016,.007,metal,0,Math.PI/2)
    round(b,1.235,-.178,-.022,.75,.46,.218,.041,pad)
    round(b,1.216,-.204,.097,.632,.24,.027,.022,trim)
    b.box(1.195,-.119,.113,.148,.033,.021,seal)
    b.box(1.176,.041,-.004,.451,.011,.12,seal)
    for(const s of sides){
      round(b,s*.296,.017,.048,.069,.103,.012,.014,seal,-s*.225,-.433)
      for(let i=0;i<5;i++)b.box(s*.296,.052-i*.016,.041+i*.007,.058,.006,.015,steel,-s*.225,-.433)
    }
  }else{
    b.cyl(.786,.082,.212,.042,.049,.033,seal)
    b.tube([.786,.086,.212],[.809,.213,.221],.011,seal,10)
    b.egg(.809,.232,.221,.021,.028,.022,bezel)
    b.tube([.93,-.583,.21],[.93,.152,.2],.021,metal,12)
    b.tube([.93,.152,.2],[1.48,.152,.2],.021,metal,12)
  }
}
export function cabDatums(bus){
  return bus?
    {x:-.594,y:2.004,z:-5.658,eye:[-.594,2.337,-4.842],mirror:[1.373,2.76,-5.854]}:
    {x:-.614,y:2.111,z:-5.443,eye:[-.614,2.447,-4.589],mirror:[1.39,2.486,-5.511]}
}
// Only repeat the optical views high up or beyond the front pillars. The
// truck driver can see the pair of physical left mirrors directly.
export const cameraPods=[[-.463,.217,.229,.116,.219,.518,-.045],[.653,.274,.178,.134,.236,-.782,-.045]]
const controls=[
  ['◀','left'],['灯','lights'],['▶','right'],['刮','wipe'],['远','beam'],['P','P'],
  ['R','R'],['N','N'],['D','D'],['前门','front'],['中门','middle'],['△','hazard'],
  ['启动','engine'],['缓速','retarder'],['驻车','park'],['－','down'],['A/M','manual'],['＋','up']
]
const cpos=(x,y,z,a,b,u,v,t)=>{
  const h=Math.cos(b)*v-Math.sin(b)*t,f=Math.sin(b)*v+Math.cos(b)*t
  return [x+Math.cos(a)*u+Math.sin(a)*f,y+h,z-Math.sin(a)*u+Math.cos(a)*f]
}
function buttonFrame(i,bus){
  const side=i<6?-1:1
  const x=side*(bus?.359:.41)+((i%3)-1)*.056,y=(i<6?.029:.047)-Math.floor((i<6?i:i-6)/3)*.056
  return [x,y-(bus?.124*x*x:.054),x*x*(bus?.361:.308)-.491*y+.039,-side*.253,-.444]
}
export function heavyCab(bus,textures){
  const frame=new T.Group(),p=cabDatums(bus),b=kit(finish),material=surfaces(textures.city_polymer)
  frame.name=bus?'客车木纹仪表台':'货车双表驾驶台'
  frame.position.set(p.x,p.y,p.z)
  fascia(b,bus)
  mechanics(b,bus)
  const {column,rotor}=steering(bus,material)
  frame.add(column)
  const atlas=quadBatch(),buttons=[]
  for(let i=0;i<controls.length;i++){
    const pos=buttonFrame(i,bus),point=(u,v,t)=>cpos(...pos,u,v,t)
    b.box(...point(0,0,-.014),.056,.058,.036,seal,pos[3],pos[4])
    const tint=(bus?[9,10,11,12]:[11,14]).includes(i)?red:bus?key:bezel
    if(bus&&[9,10,12,14].includes(i)){
      b.cyl(...point(0,0,.009),.023,.024,.023,tint,0,Math.PI/2+pos[4])
    }else round(b,...point(0,0,.008),.041,.047,.024,.004,tint,pos[3],pos[4])
    const uv=(i%6)/6,v=1-Math.floor(i/6)/3
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>point(u*.019,v*.018,.027))
    atlas.quad(...corners,[uv,v-1/3,uv+1/6,v-1/3,uv+1/6,v,uv,v])
    buttons.push({corners,id:controls[i][1]})
  }
  const map=tex(sheet(768,384,ctx=>{
    controls.forEach(([text],i)=>{
      if(!bus&&i===9)text='左门'
      if(!bus&&i===10)text='右门'
      label(ctx,text,i%6*128+64,Math.floor(i/6)*128+64,text.length>1?48:72,'#fbfbf6',112)
    })
  }))
  const legends=new T.Mesh(atlas.geometry(),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  legends.renderOrder=3
  frame.add(legends)
  const a=bus?.651:.692,r=-.423
  const gauge=[0,.003,.071,.491,.203,0,-.389]
  const monitor=[a,bus?-.042:-.089,bus?.202:.224,bus?.224:.262,bus?.141:.166,r,-.379]
  for(const [x,y,z,w,h,u,v] of cameraPods){
    if(!bus&&x<0)continue
    round(b,...cpos(x,y,z,u,v,0,0,-.021),w+.019,h+.029,.037,.014,bezel,u,v)
    b.tube([x,y-.096,z-.032],[x*.91,.038,z-.091],.018,pad,10)
  }
  for(const [x,y,z,w,h,u,v] of [gauge,monitor]){
    for(const [depth,extra,c] of [[-.052,.044,pad],[-.022,.023,bus?steel:metal],[-.011,.014,seal]]){
      round(b,...cpos(x,y,z,u,v,0,0,depth),w+extra,h+extra,-1.86*depth,.013,c,u,v)
    }
  }
  frame.add(new T.Mesh(b.geometry(),material))
  return {frame,p,rotor,column,gauge,monitor,buttons}
}
