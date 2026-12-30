import * as T from 'three'
import {seatBlock,buildingsByDistrict,elevation,streetsAndShadows} from './city.js'
import {port} from './port.js'
import {canvas} from './terrain.js'
import {boxes,group,mesh,randomSequence,attenuateGlow} from './primitives.js'
import {surfaceBatch,tubing} from './structures.js'

function windowLights(rand) {
  const c=canvas(256,768),ctx=c.getContext('2d')
  ctx.fillStyle='#010307'
  ctx.fillRect(0,0,256,768)
  // Occupancy follows floors and adjacent suites, not a grid of
  // equally bright isolated points. Keep whole floors dark.
  for(let j=0;j<48;j++){
    const floor=rand(),vacant=j%12===0||floor<.14
    let office=false
    for(let i=0;i<16;i++){
      if(i%4===0)office=rand()<.36
      const k=rand()+floor*.24+(office?.16:0)
      ctx.fillStyle=vacant?'#080d14':k>1.14?'#ffda98':k>.96?'#b3d4df':k>.81?'#dbac78':'#0b121d'
      ctx.fillRect(i*16+2,j*16+2,13,10)
      ctx.fillStyle='#101b29'
      if(!office)ctx.fillRect(i*16+9,j*16+2,1,10)
    }
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=4
  return tex
}

function waterfront(root,region,geo,night,rand,materials,sunset) {
  const {surface}=geo
  const buildings=[],secondary=[],glass=[],roofs=[],podiums=[],lamps=[],tints=[]
  const hk=region.id==='hk'
  // Dense waterfront districts taper off on steep ground. Keep the airport clear.
  const districts=hk?
    [[2190,3720,268],[1330,6430,168],[-1950,15200,310],[120,15010,186],[296,16680,136],
      [-640,21900,640],[900,23300,520],[2150,23150,416],[3320,23650,98],[4650,24250,340],[5300,27100,610],
      [6720,25350,165],[7300,27000,620],[9020,23100,660],[9490,24700,1085],[9040,27050,730],[11100,27100,482]]:
    [[-2150,2530,351],[-1840,100,381],[1920,4570,282],[-4400,8100,292],[3800,9000,253],[900,12300,184]]
  // Staggered glass crowns, a stepped tower and a taller central ridge keep
  // distinct silhouettes on the two sides of the water.
  const skyline=hk?[[9530,24490,372],[9910,25040,294],[9330,22430,263],[6600,25500,323],[8630,26810,276]]:[]
  const ornament=[],braces=[]
  for(const [i,[x0,s,h]] of skyline.entries()){
    let x=x0
    while(x<x0+560&&surface(x,s)<-3)x+=32
    const y=surface(x,s)
    if(y< -3||y>100)continue
    skyline[i][0]=x
    const w=76-i*4
    const round=i%2===0
    const skin=round?secondary:glass
    const tint=round?0xd6ecff:0x8cc1e0
    for(let part=0;part<4;part++){
      const level=[0,.58,.84,.95,1],bottom=h*level[part],size=w*(1-part*.094)
      const height=h*level[part+1]-bottom
      const block=[x,y+bottom+height*.5,-s,size,height+.6,size,tint,.18]
      skin.push(part?block:seatBlock(block,surface))
      if(!round)ornament.push([x,y+bottom+height,-s,size+1,2.8,size+1,0xcdc7bb,.18])
    }
    for(let side=0;side<8;side++){
      const a=side*Math.PI/4
      const r=w*.48
      ornament.push([x+Math.cos(a)*r,y+h*.46,-s+Math.sin(a)*r,1.75,h*.93,1.75,0xbdcbd0])
      if(round)ornament.push([x+Math.cos(a)*r*.66,y+h,-s+Math.sin(a)*r*.66,2.5,27,2.5,0xdbe4e8])
    }
    if(i===1){
      // Diagonal steel trusses and asymmetric antennae on the harbour face.
      const corner=(side,t)=>{
        const extent=w*(1-.22*t)*.52
        return [x+extent*(-Math.cos(.18)+side*Math.sin(.18)),y+h*t,
          -s+extent*(Math.sin(.18)+side*Math.cos(.18))]
      }
      for(let j=0;j<4;j++)for(const side of [-1,1]){
        braces.push([corner(side,j/4),corner(-side,(j+1)/4),3.6,0xebebe2])
      }
      ornament.push([x-13,y+h+27,-s-10,2.6,62,2.6,0xdde5e7])
    }
    if(!round)ornament.push([x,y+h+14,-s,2.4,48,2.4,0xbad3df])
    else ornament.push([x,y+h,-s,25,11,25,0xb4bcbd])
  }
  if(braces.length)tubing(root,new T.MeshLambertMaterial(),braces)
  if(ornament.length)boxes(root,new T.MeshLambertMaterial(),ornament)
  const occupied=new Set(),details=randomSequence(835),gardens=[],parapets=[],extra=randomSequence(1251)
  function lamp(x,s,h,color){
    lamps.push(x,h,-s)
    tints.push(...new T.Color(color).toArray())
  }
  for(const [x0,s0,count] of districts) {
    for(let j=0;j<count;j++){
      const x=x0+(rand()-.5)*2320,s=s0+(rand()-.5)*2440
      if(hk){
        if(Math.abs(x-(s-18460)*Math.tan(.12))<94&&s>16000&&s<20650)continue
        if(x>8140&&x<10800&&s>20200&&s<26400){
          // Leave the quay and the first cross streets clear of podiums.
          if(surface(x-90,s)<2.8-region.elevation||surface(x-70,s+35)<2.8-region.elevation||
              surface(x-70,s-35)<2.8-region.elevation)continue
          if(Math.abs(s-Math.round(s/245)*245)<36)continue
        }
      }
      const y=surface(x,s),asl=y+region.elevation
      if(asl<3.2||asl>109||(s<5100&&Math.abs(x)<980))continue
      if(skyline.some(([cx,cs])=>Math.abs(cx-x)<78&&Math.abs(cs-s)<78))continue
      const key=Math.floor(x/55)*2000+Math.floor(s/55)
      if(occupied.has(key))continue
      occupied.add(key)
      const highRise=hk&&j%4!==1
      if(hk&&asl<7&&[surface(x+19,s),surface(x-19,s),surface(x,s-19),surface(x,s+19)].some(v=>v+region.elevation<1.87))continue
      // Shared colours and roof levels form residential estates. Leave
      // ridges visible behind them rather than crowning every hillside.
      const plot=Math.floor(x/315)*17+Math.floor(s/385)*41
      const sector=.5+.5*Math.sin(plot*.665)
      const raw=(highRise?38:13)+rand()**1.78*(highRise?161:66)
      const h=hk?Math.round((raw*.51+(highRise?37+sector*144:11+sector*38)*.49)*
        (1-.61*Math.min(1,Math.max(0,(asl-27)/68)))/3.15)*3.15:raw
      const w=19+rand()*28,d=w*(.74+rand()*.69)
      const tone=[0xc4d0d7,0xe7cdb9,0x9cabac,0xdddbc8,0xe5e8e6,0xafc0be,0xd8d5d1][Math.abs(plot+(j%5===1?2:0))%7]
      const angle=hk?Math.floor(s/580)%3*.19+.063*Math.sin(plot):(j%3)*.39
      const base=highRise&&j%5===0?secondary:j%3===1?glass:buildings
      const tower=[x,y+h*.47,-s,w,h*1.06,d,tone,angle]
      base.push(seatBlock(tower,surface))
      if(hk){
        // Group several stepped wings around a broad, low podium.
        const podium=Math.min(7+Math.min(h*.18,19),h*.66)
        if(h>65&&x>3500&&s>20100&&s<27900){
          // A recessed plant deck surrounded by low roof-edge upstands.
          const edge=Math.min(1.3,w*.041),c=Math.cos(angle),k=Math.sin(angle)
          const trim=(u,v,level,l,t,b,color)=>parapets.push([x+u*c+v*k,level,-s-u*k+v*c,l,t,b,color,angle])
          const round=base===secondary
          if(!round)for(const sign of [-1,1]){
            trim(sign*(w-edge)/2,0,y+h+2.6,edge,1.6,d,0xc2c7c5)
            trim(0,sign*(d-edge)/2,y+h+2.6,w,1.6,edge,0xc2c7c5)
            if(base===buildings&&j%2){
              trim(-w*.5,sign*d*.395,y+h*.54,2.4,h*.94,2.8,0xd8dbd8)
              trim(-w*.51,sign*d*.22,y+h*.54,1.8,h*.94,1.3,0x808582)
            }
          }
          // Grouped air handling plant and shaded service lifts.
          if(j%5&&j%7)trim(0,0,y+h+4,w*.42,4,d*.28,0x979993)
          if(j%2===0)trim(w*.19,-d*.27,y+h+2.4,w*.3,1.3,d*.24,0x586367)
        }
        if(s>20700&&s<27700&&j%2===0){
          const phi=extra()*Math.PI*2
          for(let n=0;n<4;n++){
            const tx=x+(w+6)*Math.cos(phi+n*.23),ts=s+(d+7)*Math.sin(phi+n*.23)
            const land=surface(tx,ts)
            if(land<3-region.elevation||Math.abs(land-y)>6)continue
            const r=5+extra()*8
            gardens.push([tx,land+r*.38,-ts,r*1.2,r,r,n%3?0x496044:0x52663e,n])
          }
        }
        podiums.push(seatBlock([x,y+podium*.37,-s,w*1.52,podium*1.26,d*1.55,0xc4c6c3,angle],surface))
        roofs.push([x,y+podium,-s,w*1.62,1.2,d*1.6,0xb6b1a5,angle])
        if(j%4!==0){
          const b=h*(j%2?.54:.82),dx=Math.cos(angle)*w*.57,dz=Math.sin(angle)*w*.57
          buildings.push([x+dx,y+b*.5,-s-dz,w*.64,b,d*.7,0xefdeca,angle])
          roofs.push([x+dx,y+b,-s-dz,w*.66,1.8,d*.73,0xd9dada,angle])
        }
        if(j%3===0)roofs.push([x,y+h*.53,-s,w*1.04,h*.98,d*.13,0xdfdbcc,angle])
        if((j%2||j%5===0)&&x>7300&&x<11100&&s>20200&&s<27500){
          const offset=w*.22
          const equipment=2+Math.floor(details()*3)
          for(let q=0;q<equipment;q++){
            const a=details()*w*.21,b=details()*d*.21,hh=2.3+details()*6.7
            const u=(q%2?offset:-offset),v=(q>1?1:-1)*d*.205
            const px=x+u*Math.cos(angle)+v*Math.sin(angle),pz=-s-u*Math.sin(angle)+v*Math.cos(angle)
            roofs.push([px,y+h+1.28+hh*.5,pz,3+a,hh,4+b,q%2?0x8a9494:0xc4b9a8,angle])
          }
          if(highRise&&h>108&&j%4===3)roofs.push([x,y+h+10,-s,2.3,22,2.3,0xc6c1a8,angle])
        }
      }
      roofs.push([x,y+h+1,-s,w+.4,2,d+.4,0xd9d8d5,angle])
      if(j%5===0)roofs.push([x,y+h+5,-s,w*.54,10,d*.36,0xcccec3,angle])
      if(j%7===0)roofs.push([x+w*.18,y+h+4,-s,w*.21,7,d*.52,0xa2bace,angle])
      if(j%8===0)roofs.push([x,y+h+8,-s,w*.24,16,d*.25,0xdcd7d0,angle])
      if(night) {
        lamp(x,s,y+h+10,j%5?0xffb676:0xf55a43)
        for(let i=-1;i<=1;i++){
          const lx=x+22*i,ls=s+d*.63,level=surface(lx,ls)
          if(level+region.elevation>2)lamp(lx,ls,level+5,rand()>.32?0xffae70:0xd5e6ff)
        }
      }
    }
  }
  // Infill the spaces between tower podiums with short street fronts, leaving
  // the embankment road and cross-street corridors free.
  if(hk)for(let s=20200;s<26800;s+=53){
    if(Math.abs(s-Math.round(s/245)*245)<32)continue
    for(let x=8410;x<10640;x+=55){
      const key=Math.floor(x/55)*2000+Math.floor(s/55)
      if(occupied.has(key)||surface(x-98,s)<3-region.elevation)continue
      const y=surface(x,s)
      if(y+region.elevation<4.05||y>41||Math.abs(surface(x+22,s+25)-y)>5)continue
      if([1,-1,2000,-2000].every(offset=>!occupied.has(key+offset)))continue
      const h=7+details()*21,w=21+details()*14,d=20+details()*19,angle=Math.floor(s/580)%3*.19
      buildings.push(seatBlock([x,y+h*.42,-s,w,h*1.16,d,details()>.5?0xd4ceca:0xb9c0c4,angle],surface))
      roofs.push([x,y+h,-s,w+.7,1.12,d+.8,0xb3ada1,angle])
    }
  }
  if(gardens.length)boxes(root,new T.MeshLambertMaterial(),gardens,new T.IcosahedronGeometry(.62,0))
  if(parapets.length)boxes(root,new T.MeshLambertMaterial(),parapets)
  const lights=night?windowLights(rand):null
  const flats=elevation(materials.residential,false,lights)
  const offices=elevation(materials.office,true,lights)
  buildingsByDistrict(root,flats,buildings)
  buildingsByDistrict(root,offices,glass)
  buildingsByDistrict(root,offices,secondary,true)
  buildingsByDistrict(root,flats,podiums)
  buildingsByDistrict(root,new T.MeshLambertMaterial({map:materials.roof}),roofs)
  streetsAndShadows(region,geo,materials,districts,[...buildings,...secondary,...glass],night,sunset)
  if(night) {
    // Small groups of shore lights on the airport embankment. Match the
    // reflection anchors in ocean.js, keeping the approach corridor dark.
    if(!hk)for(let i=-2;i<=8;i++){
      if(Math.abs(i)<2||i===5)continue
      const x=i*112
      for(const dx of [-9,0,9])lamp(x+dx,-138,3.6,i%3?0xffbd75:0xd3e7ff)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(lamps,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    const lights=new T.PointsMaterial({sizeAttenuation:false,size:1.5,transparent:true,
      vertexColors:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.79})
    lights.onBeforeCompile=attenuateGlow
    root.add(new T.Points(geo,lights))
  }
}

function suspensionBridge(scene,surface) {
  const root=group(scene,0,-8.23,-18460)
  root.rotation.y=-.12
  const ivory=0xd5c5af,grey=0x9aa9b4,panels=[],rods=[],traffic=randomSequence(529)
  panels.push([0,65,0,43,11,2900,grey],[0,71,0,41,1,2900,0x616a77])
  const approaches=surfaceBatch()
  // Expansion joints and division stripes are strips in the deck plane.
  const line=(x,w,a,b,y0,y1,tint)=>approaches.quad(
    [x-w,y0,a],[x+w,y0,a],[x+w,y1,b],[x-w,y1,b],tint)
  line(0,1.4,-1450,1450,71.64,71.64,0x34373a)
  panels.push([0,72,0,.72,1.55,2900,ivory])
  for(const side of [-1,1]){
    // Extend each deck to an abutment embedded in the hillside, with
    // intermediate piers following exactly the same longitudinal grade.
    const top=d=>71.5-(d-1450)*(side>0?.057:.035)
    for(let d=1450;d<2450;d+=50){
      const end=d+50,z=side*end,y=top(end)
      const ground=surface(-Math.sin(.12)*z,18460-Math.cos(.12)*z)+8.23
      for(const [a,b,h,k,color] of [[-21,21,0,0,0x616a77],[-21,-21,-10,2,grey],[21,21,-10,2,grey],[-21,21,-10,-10,grey]]){
        approaches.quad([a,top(d)+h,side*d],[b,top(d)+k,side*d],[b,y+k,z],[a,y+h,z],color)
      }
      const start=side*d
      for(const flank of [-1,1]){
        line(flank*17.2,.25,start,z,top(d)+.25,y+.25,0xeedcb5)
        for(let j=0;j<3;j++){
          const u=d+j*16
          for(const lane of [6.8,12])line(flank*lane,.21,side*u,side*(u+8),top(u)+.23,top(u+8)+.23,0xf3e9d6)
        }
        if((d/50+flank)%3)panels.push([flank*9,top(d+19)+1,side*(d+19),2.41,2.1,6.8,
          (d/50)%2?0xc8c8c3:0x4a484a])
      }
      line(0,1.4,start,z,top(d)+.23,y+.23,0x34373a)
      if(ground>y+3||end===2450){
        panels.push([0,(y-4)/2,z-25*side,43,y+2,52,0x878888])
        if(ground>y+3){
          const lip=z-50*side,level=top(end-50)
          panels.push([0,level+6,lip,54,16,16,0x978f80],[0,level+14,lip,55,2,17,0xc6c0b7])
          for(const lane of [-1,1])panels.push([lane*11,level+5,lip-side*8.2,19,10,.6,0x222624],
            [lane*11,level+11,lip-side*8.2,7,1.1,.7,0x245443])
        }
        break
      }
      if((end-1500)%150===0)panels.push([0,(y-12)/2,z,34,y-8,10,grey])
    }
    for(const flank of [-1,1]){
      line(flank*17.2,.23,0,1450*side,71.74,71.74,0xeedcb5)
      for(let d=0;d<1440;d+=16){
        for(const lane of [6.8,12])line(flank*lane,.18,side*d,side*(d+8),71.72,71.72,0xf3e9d6)
        if(traffic()<.36){
          const long=traffic()<.23
          const x=flank*(4+5.2*Math.floor(traffic()*3)),z=side*(d+5)
          panels.push([x,72.48,z,2.36,1.78,long?10:5.1,traffic()<.36?0x344655:0xebe5d9],
            [x,73.36,z,2.04,long?2:1,long?8:3,long?0xb26342:0x32404b])
        }
      }
      // The railway runs below the road behind a row of inset apertures.
      panels.push([flank*21.52,65,725*side,.27,5.12,1449,0x394856],
        [flank*21.68,69,725*side,.64,.8,1449,0xd0cfca])
      for(let d=6;d<1450;d+=12)
        panels.push([flank*21.77,65,side*d,.54,5.25,1.58,0xb6bdbb])
      for(let d=24;d<1450;d+=76){
        panels.push([flank*19,76,side*d,.45,9,.46,grey],[flank*18,80.5,side*d,2.9,.6,.66,ivory])
      }
    }
    const z=side*690
    panels.push([0,6,z,81,21,57,0x828894])
    for(const flank of [-1,1]){
      panels.push([flank*28,105,z,14,212,26,ivory],
        [flank*28,208,z,17,8.4,30,0x988c7d],[flank*28,213,z,7,2.8,17,grey],
        [flank*28,18,z,20,6,34,0xbeb2a3],[flank*35,110,z,1.1,173,8,0x9a9188])
      for(const dir of [-1,1])panels.push([flank*28,110,z+13*dir,3.7,173,.6,0xa09684])
      panels.push([flank*22,72,side*720,1.4,4,1450,ivory])
    }
    for(const y of [42,155,200])panels.push([0,y,z,55,10,23,ivory])
    for(const dir of [-1,1])for(let j=-2;j<=2;j++)
      panels.push([41*dir,9,z+j*10,1.5,13,3.8,0x464944])
    for(let j=0;j<4;j++)panels.push([0,29,side*(880+j*164),37,64,11,grey])
    const height=z=>Math.abs(z)<=690?83+125*(z/690)**2:208-.213*(Math.abs(z)-690)
    for(let z=-1295;z<1295;z+=17.5){
      const y=height(z)
      rods.push([[side*23,y,z],[side*23,height(z+17.5),z+17.5],2.54,ivory])
      if(y>76)rods.push([[side*23,y,z],[side*21,71,z],.74,0x84939b])
    }
  }
  mesh(root,approaches.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  boxes(root,new T.MeshLambertMaterial(),panels)
  tubing(root,new T.MeshLambertMaterial(),rods)
}

// Shared foam atlas. A turbulent propeller wash fades before the Kelvin
// arms. Soften individual crests instead of drawing three solid triangles.
function wakeField(){
  const w=144,h=384,c=canvas(w,h),ctx=c.getContext('2d'),random=randomSequence(537)
  const image=ctx.createImageData(w,h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const t=j/h,q=i/w*2-1,d=Math.abs(q)
    const arm=d-.83+.41*Math.exp(-t*14)+.04*Math.sin(q*9+t*52)
    const strength=.78+.2*Math.cos(t*91+q*12)+.35*(random()-.5)
    const comb=Math.exp(-Math.abs(arm)*9)*strength
    const center=Math.exp(-d*(2+t*14))*(.56+random()*.55)
    const churn=(comb+center)*Math.max(0,1-t)**1.27*(.68+random()*.54)
    const k=(j*w+i)*4
    image.data[k]=198;image.data[k+1]=232;image.data[k+2]=229;image.data[k+3]=255*churn
  }
  ctx.putImageData(image,0,0)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return map
}
function traffic(scene,region,surface,rand) {
  const ships=[],trails=surfaceBatch(),hulls=surfaceBatch()
  const y=-region.elevation
  for(let i=0;i<220;i++){
    const x=rand()*12000,s=10000+rand()*16900
    if(surface(x,s)>y+.03||surface(x+80,s)>y+.03||surface(x,s+125)>y+.03)continue
    const l=rand()>.82?98+rand()*84:27+rand()*38
    const angle=rand()*Math.PI*2,c=Math.cos(angle),k=Math.sin(angle)
    const point=(u,v)=>[x+(u*c+v*k)*l,y+.5,-s+(v*c-u*k)*l]
    const cargo=l>80,deck=cargo?.057:.079
    const section=(u,v,h)=>[x+(u*c+v*k)*l,y+h*l,-s+(v*c-u*k)*l]
    const part=(u,v,h,w,d,a,tint)=>ships.push([...section(u,v,h),l*w,l*a,l*d,tint,angle])
    const sides=[[-.53,.003],[-.42,.073],[-.27,.093],[.34,.094],[.48,.071],[.49,0]]
    for(let j=1;j<sides.length;j++){
      const [a,w]=sides[j-1],[b,d]=sides[j]
      for(const m of [-1,1]){
        const left=section(w*m,a,deck),right=section(d*m,b,deck)
        hulls.quad(left,right,section(d*m*.81,b,-.008),section(w*m*.81,a,-.008),
          i%4?0x303e47:0x7e4237)
        hulls.quad(left,right,section(0,b,deck),section(0,a,deck),cargo?0x906d55:0xb6babb)
      }
    }
    part(0,.304,deck+.047,.131,.156,.098,0xe9e6dc)
    part(0,.304,deck+.091,.162,.169,.023,0x263c49)
    part(0,.304,deck+.111,.174,.181,.014,0xe7e6df)
    part(0,.344,deck+.156,.02,.018,.104,0xb9bcbf)
    if(cargo){
      for(let a=-1;a<=1;a++)for(let b=0;b<5;b++){
        part(a*.052,-.301+.113*b,deck+.022,.049,.103,.044,[0x9b4b3d,0x2d6272,0x9d9a8a,0x945631][(i+a+2*b+4)%4])
      }
    }else{
      part(0,-.087,deck+.034,.148,.413,.063,0x304957)
      part(0,-.087,deck+.073,.158,.43,.018,0xf0efe9)
    }
    let run=cargo?3.3:5.8
    for(let dist=.8;dist<run;dist+=.5){
      const [px,,pz]=point(0,dist)
      if(surface(px,-pz)>y+.02){run=dist;break}
    }
    const breadth=.11+run*.18
    // Tessellate in the direction of widening. A single trapezoid
    // interpolates UVs along its diagonal and skews the foam to one side.
    const segments=10
    let near=.13,from=.39,uv=1
    for(let j=1;j<=segments;j++){
      const t=(j/segments)**1.5,far=.13+(breadth-.13)*t,to=.39+(run-.39)*t
      trails.quad(point(-near,from),point(near,from),point(far,to),point(-far,to),
        0xffffff,[0,uv,1,uv,1,1-t,0,1-t])
      near=far;from=to;uv=1-t
    }
  }
  boxes(scene,new T.MeshLambertMaterial(),ships)
  mesh(scene,hulls.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh(scene,trails.geometry(),new T.MeshBasicMaterial({side:T.DoubleSide,forceSinglePass:true,map:wakeField(),transparent:true,opacity:.92,depthWrite:false}))
}

export function harbour(root,region,geo,night,materials,sunset){
  const rand=randomSequence(109)
  waterfront(root,region,geo,night,rand,materials,sunset)
  if(region.id==='hk'){
    port(root,region,geo.surface,materials)
    suspensionBridge(root,geo.surface)
    traffic(root,region,geo.surface,rand)
  }
}
