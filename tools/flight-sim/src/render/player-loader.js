import * as T from 'three'
import {group,mesh,boxes} from './primitives.js'
import {surfaceBatch,tubing} from './structures.js'
import {rounded} from './interior-materials.js'
import {cylinders} from './ramp-parts.js'
import {cladding} from './airside.js'
import {crop} from './shuttle-finish.js'
import {pools} from './apron.js'
import {standTractor} from './stand-tractor.js'
import {cargoBay} from './cargo-bay.js'
import {cargoProfile,dollyFloor} from './cargo-opening.js'
import {container,rollerDeck,loadingBridge,transferPose,bridgeAxis} from './cargo-transfer.js'
import {holdZ,loaderPose,trainOffset} from '../sim/player-turn.js'

const steel=0x495564,alloy=0xabb7bd,ink=0x202930,gold=0xf4aa23,white=0xe1e5e4

function freight(parent,mat){
  const body=group(parent),skin=surfaceBatch(),edging=[]
  body.name='Forward hold AKE'
  const x=container.base/2-.025,z=container.depth/2-.025
  const shoulder=x+container.overhang,top=container.height-.025
  // The bottom frame must sit on the roller crowns, including the angled
  // extrusion at the lower outboard corner. Only the outboard face slopes.
  const section=[[-x,.039],[x,.039],[shoulder,.663],[shoulder,top],[-x,top],[-x,.663]]
  boxes(body,mat,[[0,.018,0,container.base,.036,container.depth,steel]])
  for(const k of [-1,1]){
    const corner=i=>[...section[i%6],z*k]
    for(let i=0;i<6;i++){
      const a=corner(i),b=corner(i+1)
      edging.push([a,b,.044,alloy])
      if(k>0){
        skin.quad(a,b,[b[0],b[1],-z],[a[0],a[1],-z],white,[.04,.41,.96,.41,.96,.69,.04,.69])
        edging.push([a,[a[0],a[1],-z],.044,steel])
      }
    }
    skin.quad(corner(5),corner(2),corner(3),corner(4),white,k<0?[1,0,0,0,0,1,1,1]:undefined)
    skin.quad(corner(0),corner(1),corner(2),corner(5),white,[.1,0,.83,0,.83,.18,.1,.18])
  }
  const c=document.createElement('canvas')
  c.width=512;c.height=288
  const g=c.getContext('2d'),shade=g.createLinearGradient(0,0,512,0)
  for(const [v,col] of [[0,'#6c7780'],[.18,'#c5cace'],[.41,'#a1a9ab'],[.76,'#d1d3ce'],[1,'#757c81']])shade.addColorStop(v,col)
  g.fillStyle=shade;g.fillRect(0,0,512,288)
  for(let i=0;i<512;i+=32){
    g.fillStyle='#26344555';g.fillRect(i,0,2,288)
    g.fillStyle='#f3ffff87';g.fillRect(i+2,0,2,288)
    for(let j=8;j<288;j+=31){g.fillStyle='#47505b';g.fillRect(i+5,j,3,3)}
  }
  g.fillStyle='#f1efde';g.fillRect(66,39,376,57)
  g.font='bold 41px monospace';g.fillStyle='#182d3b';g.fillText('AKE  01752',121,81)
  g.fillStyle='#134460';g.fillRect(0,198,512,33)
  g.fillStyle='#ffb214';g.fillRect(0,233,512,7)
  for(const edge of [0,488]){
    g.fillStyle='#434f58';g.fillRect(edge,0,24,288)
    g.fillStyle='#bac3c5';g.fillRect(edge+2,0,18,288)
    for(let y=8;y<288;y+=19){
      g.fillStyle='#38424a';g.fillRect(edge+8,y,6,5)
      g.fillStyle='#eef3ef';g.fillRect(edge+8,y,4,2)
    }
  }
  for(const x of [38,442]){
    g.fillStyle='#303943';g.fillRect(x,146,32,44)
    g.fillStyle='#d0d5d0';g.fillRect(x+4,148,24,16)
    g.fillStyle='#919a9e';g.fillRect(x+11,152,11,31)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  mesh(body,skin.geometry(),new T.MeshStandardMaterial({map,side:T.DoubleSide,metalness:.42,roughness:.48})).castShadow=true
  tubing(body,mat,edging)
  return body
}

function tractor(parent,mat,dusk,gear,sources){
  const train=group(parent),parts=[],tyres=[],hubs=[],shade=[[0,0,5.34,3.17]]
  const rollTug=standTractor(train,mat,gear,sources,dusk)
  const radius=.257
  const axles=[]
  for(const x of [-.963,.963]){
    axles.push([[x,radius,-.87],[x,radius,.87],.093,steel])
    parts.push([x,.391,0,.151,.14,1.34,steel])
    for(const k of [-1,1]){
      const pivot=group(train,x,radius,k*.986)
      const hub=mesh(pivot,gear.wheel,gear.material)
      hub.scale.set(radius/.48,radius/.48,k*radius/.48)
      hubs.push(pivot)
      tyres.push([x,radius,k*.821,.514,.514,.287,ink])
      shade.push([x,k*.826,.964,.87])
      for(const d of [-1,1])parts.push([x+d*.18,.359,k*.62,.062,.315,.088,alloy])
    }
  }
  boxes(train,mat,tyres,new T.CylinderGeometry(.5,.5,1,32).rotateX(Math.PI/2))
  for(const k of [-1,1]){
    parts.push([0,.502,k*.559,2.93,.208,.157,steel],[0,.59,k*.937,2.99,.134,.084,gold],
      [0,.532,k*.945,2.99,.024,.087,steel],[k*1.45,.532,0,.106,.214,1.905,steel])
    for(const x of [-1.34,-.62,0,.62,1.34]){
      parts.push([x,.611,0,.068,.076,1.86,alloy],[x,.594,k*.982,.201,.049,.012,x>1?0xbf3627:white])
    }
    for(const x of [-1.27,1.27])parts.push([x,.64,k*.99,.075,.209,.035,steel],[x,.64,k*1.012,.033,.033,.017,alloy])
    axles.push([[-2.13,.36,0],[-1.37,.433,k*.545],.085,steel])
  }
  axles.push([[-2.13,.35,0],[-2.13,.424,0],.197,ink])
  cylinders(train,axles)
  // Transverse roller deck receives the container from the lifting platform.
  const rollers=[]
  parts.push([0,.671,0,2.81,.013,1.71,ink])
  for(let i=0;i<15;i++){
    const z=-.802+i*.114
    for(const x of [-.69,.69])rollers.push([[x-.653,dollyFloor-.042,z],[x+.653,dollyFloor-.042,z],.084,i%3===1?steel:alloy])
  }
  const contact=rollerDeck(train,rollers,.042)
  for(const k of [-1,1]){
    parts.push([k*.921,.767,-.883,.261,.264,.132,gold],[k*1.318,.744,0,.066,.124,1.68,steel])
    for(let i=0;i<7;i++)parts.push([k*1.506,.547,-.75+i*.25,.017,.107,.109,i%2?gold:ink])
  }
  boxes(train,mat,parts).castShadow=true
  pools(train,shade)
  train.rotation.y=-Math.PI/2
  return {train,contact,roll(distance,time){
    rollTug(distance,time)
    for(const hub of hubs)hub.rotation.z=-distance/radius
  }}
}

export function playerLoader(parent,plane,gear,wide,dusk,mat,sources){
  const root=group(parent,0,0,holdZ),vehicle=group(root),deck=group(vehicle),{train,roll,contact:trainContact}=tractor(root,mat,dusk,gear,sources)
  const uld=freight(root,mat),shoes=group(vehicle)
  const bay=cargoBay(root,plane,wide,mat)
  const bridge=loadingBridge(deck,mat,cargoProfile(wide).lip)
  const parts=[],rods=[],rail=[]
  const middle=5.75,width=2.55
  deck.name='Cargo loader platform'
  shoes.name='Loader stabilisers'
  mesh(vehicle,rounded(4.39,.338,2.19,.106),new T.MeshStandardMaterial({color:gold,roughness:.51}),middle,.317,0).castShadow=true
  parts.push([4.071,.512,0,1.31,.095,1.936,steel],[7.24,.496,0,.974,.078,1.916,alloy],
    [5.75,.496,0,2.31,.073,.272,ink])
  for(const k of [-1,1])for(let i=0;i<9;i++)parts.push([3.57+i*.127,.568,k*.35,.064,.025,.52,alloy])
  const plates=surfaceBatch()
  for(const [x,w] of [[3.52,1.142],[6.82,.844]]){
    for(const k of [-1,1]){
      const z=k<0?-.91:0
      plates.quad([x,.574,z],[x,.574,z+.91],[x+w,.574,z+.91],[x+w,.574,z],0x95999d,crop(635,633,605,579))
    }
  }
  for(const k of [-1,1]){
    const z=k*1.135
    plates.quad([5.07,.186,z],[6.371,.186,z],[6.371,.413,z],[5.07,.413,z],white,crop(2,629,610,619))
    const x=7.962
    plates.quad([x,.202,k*.62],[x,.202,k*.996],[x,.398,k*.996],[x,.398,k*.62],white,crop(636,324,601,250))
  }
  mesh(vehicle,plates.geometry(),cladding(gear.map,.46,.22))
  const axles=[]
  for(const x of [4.25,7.25]){
    const pivot=group(vehicle,x,.289,0)
    axles.push(pivot)
    for(const k of [-1,1]){
      const hub=mesh(pivot,gear.wheel,gear.material,0,0,k*1.191)
      hub.scale.set(.602,.602,k*.602)
      parts.push([x,.575,k*1.06,.71,.073,.326,ink])
    }
  }
  for(const k of [-1,1]){
    parts.push([middle,.457,k*1.12,2.14,.044,.044,white])
    for(let i=0;i<6;i++)parts.push([6.35+i*.059,.309,k*1.116,.028,.181,.026,steel])
    for(const x of [3.7,7.8]){
      parts.push([x,.415,k*1.12,.23,.398,.22,steel])
      parts.push([x,.236,k*1.12,.252,.055,.241,ink],
        [x,.496,k*1.235,.19,.043,.022,gold])
      rods.push([[x,.075,k*1.12],[x,.358,k*1.12],.114,alloy])
    }
    // Captive guide tracks at both ends of the translating scissor arms.
    for(const x of [4.29,7.21]){
      parts.push([x,.39,k*.916,.886,.089,.237,steel],[x,.448,k*1.072,.932,.084,.032,ink])
      rail.push([x,-.158,k*.948,.911,.067,.291,steel])
    }
    rail.push([middle,-.122,k*width/2,5.36,.224,.121,gold])
    for(let i=0;i<14;i++)rail.push([3.28+.384*i,-.136,k*1.342,.167,.059,.015,i%2?ink:white])
    for(const x of [3.38,5.75,8.11])rail.push([x,.418,k*1.238,.054,.911,.061,steel])
    rail.push([3.092,-.111,k*1.196,.34,.152,.156,steel])
  }
  boxes(vehicle,mat,parts)
  cylinders(shoes,rods)
  boxes(shoes,mat,rods.map(([[x,,z]])=>[x,.056,z,.369,.111,.342,ink]))
  boxes(deck,mat,rail)
  const rollers=Array.from({length:32},(_,i)=>[[3.14+i*.167,-.0725,-1.239],[3.14+i*.167,-.0725,1.239],.145,i%4?alloy:steel])
  rollers.push([[bridgeAxis,-.0725,-1.257],[bridgeAxis,-.0725,1.257],.145,steel])
  for(const k of [-1,1])for(const y of [.428,.866])rollers.push([[3.38,y,k*1.238],[8.11,y,k*1.238],.056,gold])
  const deckContact=rollerDeck(deck,rollers,.0725)
  const rams=[]
  for(const k of [-1,1]){
    const ram=group(vehicle,4.28,.46,k*.733)
    cylinders(ram,[[[0,0,0],[1.24,0,0],.132,gold],[[1.18,0,0],[1.25,0,0],.154,steel],
      [[0,0,-.108],[0,0,.108],.146,steel],[[.17,0,0],[.224,0,0],.143,ink]])
    const shaft=group(ram,1.24)
    cylinders(shaft,[[[0,0,0],[1,0,0],.081,alloy]])
    rams.push({ram,shaft})
  }
  const cross=group(vehicle,middle)
  cross.name='Loader ram crosshead'
  const pins=[[[0,0,-1.15],[0,0,1.15],.098,steel]]
  for(const k of [-1,1]){
    pins.push([[0,0,.683*k],[0,0,.791*k],.147,alloy],
      [[0,0,1.117*k],[0,0,1.154*k],.163,gold])
  }
  cylinders(cross,pins)
  const arms=[]
  for(const k of [-1,1])for(const sign of [-1,1]){
    const arm=group(vehicle,middle,0,k*(.947+.091*sign))
    arms.push({arm,sign})
    boxes(arm,mat,[[0,0,0,3.67,.158,.089,sign>0?gold:steel]])
    cylinders(arm,[-1,0,1].map(i=>[[1.77*i,0,-.079],[1.77*i,0,.079],.122,alloy]))
  }
  pools(vehicle,[[middle,0,7.7,4.4],[4.25,0,2.3,3.9],[7.25,0,2.3,3.9]])
  return t=>{
    const p=loaderPose(t)
    const pose=transferPose(p,t.seconds,bay(p.door))
    vehicle.position.x=p.offset
    for(const axle of axles)axle.rotation.z=-p.offset/.289
    shoes.position.y=.167*(1-p.pads)
    deck.position.y=pose.deck
    bridge(pose)
    cross.position.y=(deck.position.y-.15+.432)/2
    for(const {ram,shaft} of rams){
      const h=cross.position.y-.46
      ram.rotation.z=Math.atan2(h,1.47)
      shaft.scale.x=Math.hypot(h,1.47)-1.24
    }
    for(const {arm,sign} of arms){
      arm.position.y=cross.position.y
      arm.rotation.z=sign*Math.asin((deck.position.y-.15-.432)/3.54)
    }
    // Tug waits beyond the retracting lift, backs into the handoff position.
    train.position.set(9.42,0,trainOffset(t))
    roll(train.position.z,t.seconds)
    uld.position.set(pose.cargoX,pose.cargoY,p.handoff===1?train.position.z:0)
    uld.visible=p.door>.01||p.cargo>0
    deckContact.copy(uld.position).sub(vehicle.position).sub(deck.position)
    trainContact.set(uld.position.z-train.position.z,uld.position.y,train.position.x-uld.position.x)
  }
}
