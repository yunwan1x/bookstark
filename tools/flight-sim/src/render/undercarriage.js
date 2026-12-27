import * as T from 'three'
import { box, group, mesh, unlit } from './primitives.js'
import { glow, lathe, patch, strut, tau, weld } from './airframe-geometry.js'
import {a380} from '../sim/models.js'
import {wheelRadius,axlesFor} from '../sim/runway.js'
import { clamp } from '../sim/aero.js'

// One shared strip around all tyres, with independent streaks on the five
// contact ribs. Groove bottoms do not receive the lighter runway scuffing.
function tread(rubber){
  if(rubber.map)return
  const w=512,h=128,data=new Uint8Array(w*h*4)
  let seed=453
  const grain=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24)/255
  for(let y=0;y<h;y++){
    const s=Math.abs((y+.5)/h-.5),u=(s-.26)*4.3
    const recess=Math.abs(s%.075-.0375)
    const rib=s<.15&&recess<.008
    const band=s<.173?131:s<.206?110:88
    const line=(grain()-.5)*(s<.18?31:9)
    const ring=Math.abs(u-.38)<.027||Math.abs(u-.74)<.022
    for(let x=0;x<w;x++){
      const a=x/w*tau
      const scrape=9*Math.sin(a*4+24*s)+5*Math.sin(a*11+47*s)
      const v=Math.max(22,Math.round((rib?46:band)+(ring?24:0)+line+scrape+(grain()-.5)*38))
      data.set([v,v,v,255],4*(y*w+x))
    }
  }
  const map=new T.DataTexture(data,w,h)
  map.wrapS=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  rubber.name='aircraft-tyre'
  rubber.color.setHex(0x484648)
  rubber.map=map
  rubber.needsUpdate=true
}

function wheel(m,r,w) {
  const part=new T.Group()
  const shoulder=[[-.951,.462,0],[-.974,.543,.04],[-.995,.628,.089],
    [-1,.713,.125],[-.989,.794,.17],[-.96,.854,.202],[-.912,.911,.234],
    [-.854,.951,.267],[-.783,.978,.29],[-.704,.993,.324]]
  const tyre=[...shoulder]
  for(const a of [-.45,-.15,.15,.45]){
    for(const [d,t] of [[-.045,1],[-.027,.976],[.027,.976],[.045,1]])
      tyre.push([a+d,t,.5+(a+d)/4])
  }
  for(const [s,t,v] of shoulder.reverse())tyre.push([-s,t,1-v])
  const profile=(pts,n=32)=>lathe(pts.map(([s,t,v])=>[s*w,r*t,v]),n)
  mesh(part,profile(tyre,40),m.rubber)
  // The wheel centre is dished, with a rolled white rim, wells around
  // ventilating holes and alternating locknuts on the inner bolt circle.
  mesh(part,profile([[-1,.47],[.95,.47],[1.042,.485],[1.064,.476],[1.064,.451],
    [.985,.427],[.952,.404],[.915,.38],[.915,.228],[.978,.193],[.982,.161]]),m.white)
  mesh(part,profile([[.951,.409],[.965,.415],[.963,.404],[.935,.395]]),m.steel)
  mesh(part,profile([[.957,.196],[1.012,.186],[1.016,.162],[1.014,.146]]),m.titanium)
  mesh(part,profile([[1.004,.159],[1.067,.158],[1.09,.134],[1.09,.062]]),m.white)
  mesh(part,profile([[1.084,.064],[1.098,.056],[1.098,0]]),m.chrome)
  mesh(part,profile([[-1.22,0],[-1.224,.267],[-1.15,.356],[-1.038,.425],[-1,.491]]),m.titanium)
  mesh(part,profile([[-1.21,.32],[-1.196,.38],[-1.134,.38],[-1.12,.34]]),m.steel)
  const hole=profile([[.917,.054],[.937,.048],[.939,.044],[.923,.037]],10)
  const recess=new T.CircleGeometry(r*.039,10)
  const nut=profile([[.914,.023],[.961,.023],[.972,.017],[.972,0]],6)
  for(let i=0;i<12;i++){
    const a=i*tau/12,b=a+tau/24
    const x=.314*r*Math.cos(a),y=.314*r*Math.sin(a)
    mesh(part,hole,m.titanium,x,y,0)
    mesh(part,recess,m.dark,x,y,w*.922)
    mesh(part,nut,m.titanium,.243*r*Math.cos(b),.243*r*Math.sin(b),0)
    mesh(part,nut,m.steel,.372*r*Math.cos(b),.372*r*Math.sin(b),0).scale.set(.72,.72,1)
  }
  return weld(part)
}

// The bay lips follow the curved keel, independently of the moving shock strut.
function wheelBay(parent,m,x,z,wing,nose,wide) {
  const bay=group(parent,x,0,z)
  const half=wide&&!nose?1.07:nose?.78:.79, length=nose?1.08:wide?(wing?1.62:2.46):1.34
  const sill=(dx,dz)=>{
    const r=Math.abs(x+dx)
    if(wide){
      if(nose)return -3.027-.168*dz+.17*dx*dx
      if(wing)return -1.908+.059*Math.sign(x)*dx+.085*dz
      return -1.914-1.69*Math.sqrt(1-(r/(4.72-.085*dz))**(2/.696))+.026*dz
    }
    if(nose)return -3.218+.15*dx*dx
    if(wing)return -1.805+.121*Math.sign(x)*dx+.054*dz
    // The belly fairing uses a flattened ellipse. Match its exponent so
    // the outboard edge of the body gear bay stays outside the skin.
    return -1.46-1.99*Math.sqrt(1-(r/4.29)**(2/.757))+.013*dz
  }
  mesh(bay,patch(8,3,(u,v)=>{
    const dx=(2*u-1)*half,dz=(2*v-1)*length
    return [dx,sill(dx,dz),dz]
  }),m.dark)
  // Turn the lip up into the lower skin so it closes even at oblique angles.
  for(const side of [-1,1]){
    mesh(bay,patch(1,3,(u,v)=>{
      const dx=side*half,dz=(2*v-1)*length
      return [dx,sill(dx,dz)+u*.31,dz]
    },side<0),wing?m.wing:m.gearDoor)
    mesh(bay,patch(8,1,(u,v)=>{
      const dx=(2*u-1)*half,dz=side*length
      return [dx,sill(dx,dz)+v*.31,dz]
    },side<0),wing?m.wing:m.gearDoor)
    const dx=side*half
    strut(bay,m.titanium,[dx,sill(dx,-length),-length],[dx,sill(dx,length),length],.045)
    for(let i=0;i<4;i++){
      const dz=length*(.58*i-.94)
      strut(bay,m.steel,[dx,sill(dx,dz),dz],[dx*.71,sill(dx*.71,dz)-.044,dz],.033)
    }
    const dz=side*length
    for(let i=-2;i<2;i++){
      const left=half*i/2,right=left+half*.5
      strut(bay,m.titanium,[left,sill(left,dz),dz],[right,sill(right,dz),dz],.04)
    }
  }
  return weld(bay)
}

// Painted screw rows, edge seals and placards stay flush with the
// tilted skin. Offset each layer along the local surface normal.
function doorDetail(hinge,m,side,x,y,z,h,d,nose,wide,warning){
  const angle=nose?.185:.165
  const panel=(u,v,w,height,depth,material,t=.0028,offset=nose?.032:.038)=>{
    const a=(offset+t/2+depth),s=Math.sin(angle),c=Math.cos(angle)
    const face=box(hinge,material,x+side*(c*a-s*v),y+s*a+c*v,z-side*u,t,height,w)
    face.rotation.z=side*angle
  }
  for(const sign of [-1,1]){
    panel(0,sign*(h/2-.025),d-.036,.013,0,m.titanium)
    panel(sign*(d/2-.024),0,.012,h-.044,0,m.titanium)
    for(let i=-4;i<=4;i++)panel(i*d/10,sign*(h/2-.056),.013,.013,.001,m.seam,.005)
    const u=sign*(d/2-.131)
    panel(u,.032,.076,.112,.001,m.steel,.006)
    panel(u,.032,.033,.059,.007,m.titanium)
  }
  if(nose){
    // A fixed fleet code rather than a livery-specific registration.
    const digits=wide?'38':'48'
    const segments=[[0,1,1],[1,.5,0],[1,-.5,0],[0,-1,1],[-1,-.5,0],[-1,.5,0],[0,0,1]]
    const lit={'3':[0,1,2,3,6],'4':[1,2,5,6],'8':[0,1,2,3,4,5,6]}
    for(const [i,digit] of [...digits].entries())for(const j of lit[digit]){
      const [dx,dy,horizontal]=segments[j]
      panel((i-.5)*.281+dx*.095,.04+dy*.211,horizontal?.202:.045,horizontal?.045:.2,.001,m.carbon)
    }
    const u=.459*side
    panel(u,-.171,.248,.221,.002,warning)
    for(const dv of [-.032,.032])panel(u,-.16+dv,.142,.012,.006,m.white)
  }else{
    panel(0,h*.213,d-.06,.012,.002,m.steel)
    for(const k of [-1,1]){
      panel(k*.595,h*.213,.136,.051,.008,m.titanium,.017)
      panel(k*.595,h*.213,.079,.038,.024,m.steel,.012)
    }
    panel(.419*side,-.146,.185,.111,.002,m.seam)
    for(const v of [-.024,0,.024])panel(.419*side,-.146+v,.112,.008,.006,m.white)
  }
}

function brakeLines(bogie,m,stations,wide,steering){
  const hose=(material,r,points)=>{
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    mesh(bogie,new T.TubeGeometry(path,16,r,6,false),material)
  }
  for(const side of [-1,1]){
    // Split the circuit on the fixed truck beam, not on a spinning hub.
    box(bogie,m.titanium,side*.173,.489,.022,.117,.112,.173)
    strut(bogie,m.steel,[side*.133,.197,.03],[side*.18,.476,.03],.043)
    const hub=(wide?.454:.282)*side
    for(const z of stations){
      // The A380's steerable tail axle has no brake pack. Leave the
      // steering envelope clear when the wheels turn independently.
      if(steering&&z>0)continue
      const dir=z<0?-1:1,feed=.195*side
      const stop=hub-side*.065
      strut(bogie,m.titanium,[stop,0,z],[hub,0,z],.187,.187,16)
      strut(bogie,m.steel,[stop-side*.014,0,z],[stop,0,z],.143,.143,16)
      for(const j of [-1,1]){
        const a=stop+j*.021*side
        hose(j<0?m.carbon:m.titanium,.023,[
          [feed,.52,.02+j*.04],[side*.27,.637,dir*.4+j*.038],
          [a,.58,dir*(Math.abs(z)+.16)+j*.038],[a,.296,z+dir*.175+j*.028],[a,.126,z+dir*.081]
        ])
        strut(bogie,m.steel,[a,.22,z+dir*.145+j*.028],[a,.162,z+dir*.11+j*.018],.037)
      }
    }
    if(steering){
      const aft=stations.at(-1)
      strut(bogie,m.steel,[side*.167,.243,.45],[side*.247,.167,aft-.42],.074)
      strut(bogie,m.chrome,[side*.247,.167,aft-.42],[side*.26,.138,aft-.18],.048)
      box(bogie,m.titanium,side*.206,.103,aft-.177,.146,.151,.103)
      hose(m.carbon,.022,[[side*.19,.455,.075],[side*.271,.669,.45],[side*.278,.626,.893],[side*.23,.234,1.05]])
    }
  }
}

export function makeGear(m,wide=false) {
  const model={model:wide?'a380':'b748'}
  tread(m.rubber)
  const warning=m.gearDoor.clone()
  warning.color.setHex(0xb01b25)
  const mainWheel=wheel(m,wheelRadius(false,model),wide?a380.mainHalfWidth:.2667), noseWheel=wheel(m,wheelRadius(true,model),wide?a380.noseHalfWidth:.254)
  // Use identical buffers on every axle. Only the axle transforms
  // change with extension, steering or wheel rotation.
  function axlePair(template,width,radius){
    const axle=new T.Group()
    strut(axle,m.steel,[-width,0,0],[width,0,0],radius)
    for(const side of [-1,1]){
      const tyre=template.clone()
      tyre.rotation.y=side*Math.PI/2
      tyre.position.x=side*width
      for(const part of [...tyre.children]){
        part.position.applyQuaternion(tyre.quaternion).add(tyre.position)
        part.quaternion.premultiply(tyre.quaternion)
        axle.add(part)
      }
    }
    return weld(axle)
  }
  const front=axlePair(noseWheel,wide?a380.noseHalfTrack:.4572,.136*.74)
  const main=axlePair(mainWheel,wide?a380.mainHalfTrack:.595,.136)
  return function gear(parent,x,z,nose=false) {
    const wing=Math.abs(x)>4, sign=Math.sign(x)
    const hinge=group(parent,x,wing?-1.58:-2.56,z)
    const bay=wheelBay(parent,m,x,z,wing,nose,wide)
    const height=5.5+hinge.position.y-wheelRadius(nose,model)
    const bogie=group(hinge,0,-height,0)
    const size=nose?.74:1
    const stations=axlesFor(model,x)
    const rearSteering=wide&&!wing&&!nose
    const axles=[]
    for(const aft of stations){
      const axle=(nose?front:main).clone()
      axle.position.z=aft
      bogie.add(axle)
      axles.push(axle)
    }
    if(!nose){
      brakeLines(bogie,m,stations,wide,rearSteering)
      const reach=stations.at(-1)
      box(bogie,m.titanium,0,.052,0,.33,.329,2*reach+.294)
      for(const side of [-1,1]){
        strut(bogie,m.steel,[0,.27,0],[0,.067,(reach+.062)*side],.081,.124)
        strut(bogie,m.carbon,[.174*side,.083,-reach-.042],[.174*side,.083,reach+.042],.024)
        for(const z of stations)
          strut(bogie,m.titanium,[.168*side,.08,z],[.244*side,.086,z],.059)
      }
    }
    weld(bogie)
    const leg=(a,b,r,t=r,material=m.steel)=>strut(hinge,material,a,b,size*r,size*t)
    leg([0,.22,0],[0,-height+.7,0],.222,.184)
    const piston=group(hinge)
    strut(piston,m.chrome,[0,-height+1.05,0],[0,-height-.05,0],.144*size)
    strut(piston,m.titanium,[0,-height+.2,0],[0,-height+.1,0],.227*size)
    for(const y of [-.54,-height+.8])
      leg([0,y,0],[0,y-.1,0],.227,.227,m.titanium)
    // Two rigid scissor links share a knee as the oleo extends.
    const links=group(hinge),scissors=[]
    links.userData.movingLinks=true
    const length=.55
    const link=()=>mesh(links,new T.CylinderGeometry(.047*size,.056*size,length,8),m.titanium)
    // Aft torque link, polished oleo, exposed hydraulic cylinders and hoses.
    for(const side of [-1,1]){
      const dx=side*(nose?.129:.203)
      const hose=[[dx,-.34,-.092],[dx*1.39,-height+1.26,-.164],
        [dx*1.356,-height+.99,-.134],[dx*1.31,-height+.89,-.01],
        [dx,-height+.914,.097]]
      mesh(hinge,new T.TubeGeometry(new T.CatmullRomCurve3(hose.map(p=>new T.Vector3(...p))),12,.028*size,5,false),m.carbon)
      leg([dx,-.45,.129],[dx,-height+.831,.129],.071,.071,m.titanium)
      // The gland is fixed, while the exposed rod and lower clevis travel
      // with the oleo. Leave overlap inside the barrel at full droop.
      leg([dx,-height+.915,.129],[dx,-height+.819,.129],.086,.086,m.steel)
      strut(piston,m.chrome,[dx,-height+1.082,.129],[dx,-height+.523,.129],.043*size)
      strut(piston,m.titanium,[dx,-height+.523,.129],[0,-height+.441,0],.047*size)
      const pin=mesh(links,new T.CylinderGeometry(.062*size,.062*size,.15*size,10),m.steel)
      pin.rotation.z=Math.PI/2
      scissors.push({x:side*.087,top:link(),bottom:link(),pin})
      leg([side*.156,-.18,-.114],[side*.118,-height+.35,-.165],.027,.027,m.dark)
    }
    const lamp=group(hinge)
    if(nose){
      leg([0,-height+.69,.02],[0,-.18,1.52],.087,.144)
      leg([-.444,-.815,.066],[.444,-.815,.066],.055)
      mesh(lamp,new T.SphereGeometry(.111,10,7),unlit(0xffefc7),0,-1.124,-.206)
      glow(lamp,m.warm,1.66,0,-1.124,-.311)
      for(const side of [-1,1]){
        doorDetail(hinge,m,side,side*.544,-.965,-.147,.819,1.47,true,wide,warning)
        for(const aft of [-.705,.372]){
          leg([side*.48,-.59,aft],[side*.718,wide?-.371-.168*aft:-.55,aft],.042,.047,m.titanium)
          leg([side*.454,-.59,aft-.075],[side*.454,-.59,aft+.075],.053,.053,m.steel)
        }
        leg([side*.154,-1.06,-.122],[side*.154,-1.06,-.28],.072,.072,m.steel)
        leg([side*.154,-1.06,-.28],[side*.154,-1.06,-.29],.06,.06,m.white)
        box(hinge,m.gearDoor,side*.544,-.965,-.147,.063,.819,1.47).rotation.z=side*.185
        box(hinge,m.steel,side*.497,-.965,-.147,.049,.713,1.365).rotation.z=side*.185
        for(const aft of [-.72,-.22,.37])
          leg([side*.398,-.652,aft],[side*.502,-1.301,aft],.035,.036,m.titanium)
      }
    }else{
      // The belly truck side stay reaches the keel above the door. Its
      // folding knee remains inboard of the door when the gear is down.
      const attach=[(wing?-1:1)*sign*(wing?1.8:1.19),wing?0:.64,.48]
      leg(attach,[0,-height+.82,.028],.16,.091)
      leg([0,-height+.96,.03],[0,-.1,1.44],.103,.153)
      const brace=[attach[0]*.52,(-height+.82)*.48+attach[1]*.52,.26]
      leg([0,-.4,.04],brace,.071)
      leg(brace,[0,-height+.49,.095],.064)
      const y=wing?-.892:-1.044
      const h=wing?1.43:.923
      const dx=sign*(wide?.942:.742)
      doorDetail(hinge,m,sign,dx,y,.056,h,1.805,false,wide,warning)
      // Main door outer skin and boxed inner frame with two hinges.
      box(hinge,wing?m.wing:m.gearDoor,dx,y,.056,.074,h,1.805).rotation.z=sign*.165
      box(hinge,m.titanium,dx-sign*.054,y,.056,.051,h-.091,1.686).rotation.z=sign*.165
      // Rolled edges protect the inner panel and outline the door at a
      // low viewing angle, following its inclined outer skin.
      for(const dz of [-.823,.935]){
        const edge=t=>[dx-sign*(.032+t*h*Math.sin(.165)),y+t*h*Math.cos(.165),dz]
        leg(edge(-.485),edge(.485),.027,.027,m.steel)
      }
      for(const dz of [-.681,.052,.791]){
        leg([dx-sign*.166,y+h*.438,dz],[dx+sign*.022,y-h*.447,dz],.038)
        if(dz>.1||dz<0)
          leg([0,y-.111,0],[dx-sign*.088,y,dz],.044,.071,m.titanium)
      }
    }
    weld(hinge)
    weld(piston)
    return (a,i,extension)=>{
      const travel=clamp(a.gear,0,1)
      bay.visible=travel>.035
      hinge.visible=travel>.07
      if(!hinge.visible)return
      const angle=(1-travel)*Math.PI*.52
      // The wing trucks swing inboard, the body trucks fold forward.
      if(wing)hinge.rotation.z=-sign*angle
      else hinge.rotation.x=angle
      for(const axle of axles)axle.rotation.x=-a.ground.angle[i]
      if(rearSteering)axles.at(-1).rotation.set(-a.ground.angle[i],-a.ground.bodySteer,0,'YXZ')
      const free=clamp(a.h/2,0,1)
      // Undo the body's pitch and bank at contact so both axles lie flat.
      bogie.rotation.set(-a.pitch*(1-free)+(nose?0:(wing?.155:.056))*free,
        nose?-a.ground.steer:wing||wide?0:-a.ground.bodySteer,a.bank*(1-free),'ZXY')
      const y=.852-height,half=(.722+extension)/2
      const depth=Math.sqrt(length**2-half**2)
      const fold=Math.atan2(depth,half)
      for(const {x,top,bottom,pin} of scissors){
        top.position.set(x,y-half/2,depth/2)
        bottom.position.set(x,y-1.5*half,depth/2)
        pin.position.set(x,y-half,depth)
        top.rotation.x=-fold
        bottom.rotation.x=fold
      }
      piston.position.y=-extension
      bogie.position.y=-height-extension
      lamp.visible=a.system.bus&&a.system.landing
    }
  }
}
