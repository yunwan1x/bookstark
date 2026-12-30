import * as T from 'three'
import {standActor} from './terminal-people.js'
import {cylinders} from './ramp-parts.js'
import {rounded} from './interior-materials.js'
import {stair as remote} from '../sim/stand-transfer.js'
import {group,mesh,boxes,randomSequence} from './primitives.js'
import {surfaceBatch,tubing} from './structures.js'
import {crop} from './shuttle-finish.js'
import {pools} from './apron.js'

// One continuous stringer per side. Keep panel pitch independent of riser count.
function stringers(root,side,stair){
  const c=document.createElement('canvas')
  c.width=2048;c.height=192
  const ctx=c.getContext('2d'),rand=randomSequence(124)
  const paint=ctx.createLinearGradient(0,0,0,192)
  for(const [y,color] of [[0,'#788896'],[.04,'#f6faf9'],[.09,'#cad4d8'],[.51,'#edf1ef'],[.86,'#bac5cd'],[1,'#687787']])paint.addColorStop(y,color)
  ctx.fillStyle=paint;ctx.fillRect(0,0,2048,192)
  ctx.fillStyle='#124a59';ctx.fillRect(0,132,2048,32)
  ctx.fillStyle='#e89811';ctx.fillRect(0,126,2048,6)
  for(let i=0;i<8;i++){
    const x=256*i
    ctx.fillStyle='#78828a';ctx.fillRect(x,0,2,192)
    ctx.fillStyle='#fafafa';ctx.fillRect(x+2,0,2,192)
    for(const u of [x+12,x+244])for(const v of [24,108,175]){
      ctx.fillStyle='#475360';ctx.fillRect(u,v,5,5)
      ctx.fillStyle='#ffffff';ctx.fillRect(u,v,4,2)
    }
    ctx.fillStyle='#ffd556';ctx.fillRect(x+96,140,64,13)
  }
  ctx.fillStyle='#153748';ctx.font='bold 59px sans-serif'
  ctx.fillText('GSE',568,92);ctx.fillText('12',853,92)
  for(let i=0;i<4500;i++){
    ctx.fillStyle='#4f392113';ctx.fillRect(rand()*2048,192-rand()**2*160,rand()*4,rand()*3)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const batch=surfaceBatch()
  for(const k of [-1,1]){
    const x=.952*k,a=stair.start,b=a+stair.run*stair.count
    const u=k*side>0?1:0
    batch.quad([x,stair.sill-.34,a],[x,.035,b],[x,.62,b],[x,stair.sill+.62,a],0xffffff,[u,0,1-u,0,1-u,1,u,1])
  }
  mesh(root,batch.geometry(),new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.46,metalness:.14})).castShadow=true
}

export function boardingStairs(parent,mat,gear,dusk,stair=remote,sources,wide=false){
  const cart=group(parent,stair.x),feet=group(cart),parts=[],bars=[],lights=[],shade=[[0,5.7,3.5,10]]
  const gold=0xffb42c,steel=0x415063,ink=0x18242e,white=0xe6ecee,alloy=0xb0bdc6
  const rise=stair.sill/stair.count,end=stair.start+stair.count*stair.run
  const add=(...p)=>parts.push(p)
  const panels=surfaceBatch(),floor=surfaceBatch(),glass=surfaceBatch(),pads=[],pistons=[]
  // Chassis, cab interior, seals and platform bumper.
  add(0,.59,5.52,1.72,.33,6.29,steel)
  add(0,.81,5.46,1.88,.115,6.22,alloy)
  add(0,.505,2.36,1.94,.19,.18,ink)
  const cab=new T.MeshPhysicalMaterial({color:gold,roughness:.39,metalness:.12,clearcoat:.55})
  mesh(cart,rounded(1.77,.69,1.98,.115),cab,0,1.19,3.5).castShadow=true
  const rods=[],lift=stair.sill-remote.sill
  if(sources)standActor(cart,sources,0,dusk,[-.41,1.04,3.54,Math.PI])
  const steering=mesh(cart,new T.TorusGeometry(.174,.021,8,28),new T.MeshStandardMaterial({color:ink}),-.41,1.745,3.036)
  steering.rotation.x=-.72
  rods.push([[-.41,1.745,3.036],[-.41,1.55,2.78],.047,steel])
  add(0,1.658,2.729,1.54,.142,.184,steel)
  add(0,1.86,2.509,.043,.807,.034,ink)
  add(0,1.541,2.485,1.71,.047,.054,ink)
  for(let i=0;i<6;i++)add(0,.977+i*.059,2.505,.76,.028,.033,ink)
  for(const z of [4.61,5.74,6.87,8]){
    floor.quad([-.827,.87,z-.53],[-.827,.87,z+.53],[.827,.87,z+.53],[.827,.87,z-.53],white,crop(636,633,598,511))
  }
  add(0,1.58,2.63,1.73,.17,.31,ink)
  add(0,1.92,4.45,1.72,.83,.084,steel)
  mesh(cart,rounded(1.87,.122,2.11,.057),new T.MeshStandardMaterial({color:white}),0,2.355,3.48)
  add(0,2.427,3.4,.87,.059,.65,alloy)
  for(let i=0;i<7;i++)add(0,2.461,3.16+.08*i,.751,.009,.026,steel)
  add(0,2.287,3.48,1.795,.064,2,ink)
  const shift=wide?.296:0
  add(0,stair.sill-.09,2.885+shift/2,1.94,.18,1.47-shift,steel)
  add(0,stair.sill-.1,2.125+shift,1.89,.17,.087,ink)
  glass.quad([-.87,1.55,2.5],[.87,1.55,2.5],[.87,2.28,2.5],[-.87,2.28,2.5])
  const axles=[3.34,7.91].map(z=>group(cart,0,.42,z))
  for(const k of [-1,1]){
    const x=.91*k
    for(const pivot of axles){
      const z=pivot.position.z
      add(x,.877,z,.27,.069,1.03,steel)
      shade.push([x,z,1.23,1.41])
      const wheel=mesh(pivot,gear.wheel,gear.material,k*1.066)
      wheel.rotation.y=k*Math.PI/2
      wheel.scale.setScalar(.42/.48)
    }
    rods.push([[k*.71,1.566,2.47],[k*.22,1.925,2.47],.023,ink],[[k*.35,1.65,2.462],[k*.19,2.111,2.462],.038,ink])
    for(const z of [2.59,3.789,3.87,4.375])add(k*.884,1.905,z,.024,.724,.033,ink)
    for(const y of [1.579,2.232])add(k*.885,y,3.51,.028,.036,1.782,ink)
    for(const z of [3.34,7.91]){
      const arch=new T.TorusGeometry(.466,.042,6,24,Math.PI)
      const rim=mesh(cart,arch,new T.MeshStandardMaterial({color:steel,roughness:.67}),1.026*k,.42,z)
      rim.rotation.y=Math.PI/2
      add(.91*k,.425,z+.493,.277,.438,.05,ink)
    }
    add(.68*k,.593,8.732,.366,.193,.108,ink)
    lights.push([.68*k,.603,8.796,.221,.114,.026,0xc73828],[.826*k,.603,8.796,.068,.114,.026,gold])
    add(.63*k,.383,8.759,.551,.084,.068,alloy)
    add(k*.42,1.82,3.99,.51,.66,.155,ink)
    add(k*.42,1.57,3.78,.51,.11,.44,steel)
    for(const z of [2.52,3.81,4.44])add(.867*k,1.91,z,.076,.79,.074,gold)
    const at=(y,z)=>[k*.878,y,z]
    glass.quad(at(1.53,2.53),at(1.53,4.42),at(2.28,4.42),at(2.28,2.53))
    add(x,1.535,3.48,.057,.048,1.96,ink)
    add(x,1.19,2.627,.021,.67,.022,steel)
    add(x,.921,3.22,.024,.025,1.2,ink)
    add(x,1.11,3.22,.023,.034,1.2,white)
    add(x,.747,3.39,.04,.064,.74,ink)
    add(x,.72,3.39,.156,.025,.72,alloy)
    for(let i=0;i<6;i++)add(x,1.16,3.98+i*.068,.034,.27,.028,steel)
    add(x,1.19,3.83,.021,.67,.025,steel)
    add(x,1.411,3.61,.052,.051,.19,ink)
    bars.push([[x,2.19,2.6],[1.121*k,2.12,2.39],.035,steel])
    add(1.123*k,2.01,2.39,.149,.27,.087,ink)
    add(1.123*k,2.01,2.437,.12,.223,.011,alloy)
    lights.push([.71*k,1.065,2.499,.241,.125,.038,0xfff6d6])
    for(const z of [4.82,7.13]){
      add(.99*k,.359,z,.234,.062,.26,steel)
      add(.99*k,.838,z,.236,.064,.26,steel)
      add(1.102*k,.602,z,.008,.06,.224,white)
      add(.99*k,.634,z,.215,.56,.246,gold)
      pads.push([.99*k,.046,z,.43,.087,.413,ink],[.99*k,.104,z,.31,.041,.31,alloy])
      pistons.push([.99*k,.36,z,.114,.489,.114,alloy])
    }
    const face=(y,z)=>[k*.872,y,z]
    panels.quad(face(.46,5.04),face(.46,6.05),face(.777,6.05),face(.777,5.04),white,crop(630,632,612,472))
    panels.quad(face(.46,6.09),face(.46,6.83),face(.777,6.83),face(.777,6.09),white,crop(4,629,615,616))
    // Triangulated lift frame and two exposed sections of a hydraulic ram.
    const pole=(y,z)=>[.772*k,y,z]
    const pin=[.861*k,stair.sill-.632,4.27],base=[.861*k,.91,6.87]
    const along=(t,dx=0)=>base.map((u,i)=>u+(pin[i]-u)*t+(i?0:k*dx))
    bars.push([pole(.86,4.63),pole(stair.sill-.195,3.51),.134,steel],
      [pole(.86,4.63),pole(stair.sill-1.84,6.04),.094,alloy])
    rods.push([base,along(.61),.171,gold],[along(.61),pin,.095,0xe6eaef],
      [along(.55),along(.62),.19,steel],[along(.08,.106),along(.55,.106),.025,ink],
      [along(.55,.106),along(.585,.066),.024,ink])
    for(const [,y,z] of [pin,base]){
      rods.push([[k*.72,y,z],[k*.999,y,z],.153,steel],[[k*.999,y,z],[k*1.013,y,z],.104,alloy])
      add(.953*k,y,z,.036,.234,.227,steel)
    }
    if(lift>0){
      bars.push([pole(.87,7.91),pole(1.952,8.68),.126,steel],[pole(.87,7.91),pole(2.79,7.17),.121,steel])
      rods.push([[.722*k,1.957,8.68],[.99*k,1.957,8.68],.138,alloy])
    }
    add(.963*k,4.176+lift,2.89+shift/2,.025,.063,1.411-shift,ink)
    for(let i=0;i<5;i++)add(.979*k,4.176+lift,2.39+shift+i*(1.078-shift)/4,.014,.045,.084,gold)
    add(x,4.304+lift,2.89+shift/2,.1,.59,1.48-shift,white)
    add(x,4.59+lift,2.89+shift/2,.112,.05,1.48-shift,steel)
    for(const z of [2.24+shift,3.58])add(x,4.797+lift,z,.056,.51,.056,steel)
    add(x,4.53+lift,2.17+shift,.14,1.01,.096,ink)
    rods.push([[x,5.04+lift,2.19+shift],[x,5.04+lift,stair.start],.073,gold],
      [[x,5.04+lift,stair.start],[x,.99,end],.074,gold])
    bars.push([[x,4.657+lift,stair.start],[x,.607,end],.087,steel],
      [[x,3.755+lift,stair.start],[x,.09,end],.096,steel])
    for(let i=0;i<=stair.count;i+=2){
      const y=stair.sill-i*rise,z=stair.start+i*stair.run
      add(x,y+.78,z,.049,.421,.052,steel)
      if(i%4===0)lights.push([x*.955,y+.22,z,.035,.055,.122,0xffdf93])
    }
  }
  const rail=group(cart,0,stair.sill/2+.16,(stair.start+end)/2)
  rail.rotation.x=Math.atan2(stair.sill,end-stair.start)
  boxes(rail,mat,[-1,1].map(k=>[k*.908,0,0,.069,.61,Math.hypot(stair.sill,end-stair.start)-.43,steel]))
  for(let i=0;i<stair.count;i++){
    const y=stair.sill-(i+1)*rise,z=stair.start+i*stair.run,b=z+stair.run
    add(0,y+rise/2,z,1.778,rise,.033,alloy)
    if(i===stair.count-1)continue
    add(0,y-.04,(z+b)/2,1.78,.08,stair.run,steel)
    add(0,y,b-.024,1.789,.016,.046,gold)
    floor.quad([-.89,y+.003,z],[-.89,y+.003,b-.047],[.89,y+.003,b-.047],[.89,y+.003,z],white,crop(635,632,603,179))
  }
  stringers(cart,parent.scale.x,stair)
  mesh(cart,glass.geometry(),new T.MeshStandardMaterial({color:0x41617a,roughness:.19,transparent:true,opacity:.45,depthWrite:false,side:T.DoubleSide}))
  mesh(cart,panels.geometry(),new T.MeshStandardMaterial({map:gear.map,roughness:.47,side:T.DoubleSide}))
  mesh(cart,floor.geometry(),new T.MeshStandardMaterial({map:gear.map,roughness:.88}))
  boxes(cart,mat,parts).castShadow=true
  boxes(cart,dusk?new T.MeshBasicMaterial():mat,lights)
  boxes(feet,mat,pads)
  boxes(feet,mat,pistons,new T.CylinderGeometry(.5,.5,1,12))
  cylinders(cart,rods)
  tubing(cart,mat,bars)
  pools(cart,shade)
  const footShadow=group(cart)
  pools(footShadow,[[0,end-.37,3.68,1.78]])
  const contacts=group(cart)
  pools(contacts,[-1,1].flatMap(k=>[4.82,7.13].map(z=>[k*.99,z,.91,.85])))
  return p=>{
    contacts.children[0].material.opacity=.78*p.jacks
    footShadow.children[0].material.opacity=.5
    cart.position.z=p.offset
    feet.position.y=.216*(1-p.jacks)
    for(const axle of axles)axle.rotation.x=p.offset/.42
  }
}
