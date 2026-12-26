import * as T from 'three'
import { box, group, mesh, unlit } from './primitives.js'
import { glow, lathe, patch, strut, tau, weld } from './airframe-geometry.js'
import {wheelRadius} from '../sim/runway.js'
import { clamp } from '../sim/aero.js'

function wheel(m,r,w) {
  const part=new T.Group()
  // Rounded shoulders, four inset tread grooves and a stepped brake hub.
  const tyre=[[-1,.47],[-1,.72],[-.944,.873],[-.848,.96],[-.695,.996]]
  for(const a of [-.45,-.15,.15,.45])
    tyre.push([a-.043,1],[a-.024,.98],[a+.024,.98],[a+.043,1])
  tyre.push([.695,.996],[.848,.96],[.944,.873],[1,.72],[1,.47])
  const profile=pts=>lathe(pts.map(([s,t])=>[s*w,r*t]),24)
  mesh(part,profile(tyre),m.rubber)
  mesh(part,profile([[-1,.494],[.95,.494],[1.018,.48],[1.018,.424],[.887,.393],[.883,0]]),m.steel)
  mesh(part,profile([[.91,.396],[.915,.29],[.924,.17]]),m.titanium)
  mesh(part,profile([[.894,.19],[1.046,.185],[1.082,.125],[1.083,0]]),m.chrome)
  mesh(part,profile([[-1.22,0],[-1.224,.267],[-1.15,.356],[-1.038,.425],[-1,.491]]),m.titanium)
  mesh(part,profile([[-1.21,.32],[-1.196,.38],[-1.134,.38],[-1.12,.34]]),m.steel)
  // Raised bead and lug heads around the recessed hub.
  mesh(part,profile([[.977,.772],[.994,.761],[.997,.748],[.983,.737]]),m.rubber)
  const lug=new T.CircleGeometry(r*.022,6)
  const recess=new T.CircleGeometry(r*.058,8)
  for(let i=0;i<10;i++){
    const a=i*tau/10
    mesh(part,recess,m.dark,.315*r*Math.cos(a),.315*r*Math.sin(a),w*.935)
    const b=a+tau/20
    mesh(part,lug,m.steel,.216*r*Math.cos(b),.216*r*Math.sin(b),w*.951)
  }
  return weld(part)
}

// The bay lips follow the curved keel, independently of the moving shock strut.
function wheelBay(parent,m,x,z,wing,nose) {
  const bay=group(parent,x,0,z)
  const half=nose?.78:.79, length=nose?1.08:1.34
  const sill=(dx,dz)=>{
    const r=Math.abs(x+dx)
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

export function makeGear(m) {
  const mainWheel=wheel(m,wheelRadius(false),.2667), noseWheel=wheel(m,wheelRadius(true),.254)
  return function gear(parent,x,z,nose=false) {
    const wing=Math.abs(x)>4, sign=Math.sign(x)
    const hinge=group(parent,x,wing?-1.58:-2.56,z)
    const bay=wheelBay(parent,m,x,z,wing,nose)
    const height=5.5+hinge.position.y-wheelRadius(nose)
    const bogie=group(hinge,0,-height,0)
    const size=nose?.74:1
    const width=nose?.4572:.595
    const axles=[]
    const wheelTemplate=nose?noseWheel:mainWheel
    for(const aft of nose?[0]:[-.718,.718]){
      const axle=group(bogie,0,0,aft)
      axles.push(axle)
      strut(bogie,m.steel,[-width,0,aft],[width,0,aft],.136*size)
      for(const side of [-1,1]){
        const tyre=wheelTemplate.clone()
        tyre.rotation.y=side*Math.PI/2
        tyre.position.set(side*width,0,0)
        for(const part of [...tyre.children]){
          part.position.applyQuaternion(tyre.quaternion).add(tyre.position)
          part.quaternion.premultiply(tyre.quaternion)
          axle.add(part)
        }
      }
      weld(axle)
    }
    if(!nose){
      box(bogie,m.titanium,0,.052,0,.33,.329,1.73)
      for(const side of [-1,1]){
        strut(bogie,m.steel,[0,.27,0],[0,.067,.78*side],.081,.124)
        strut(bogie,m.carbon,[.174*side,.083,-.76],[.174*side,.083,.76],.024)
        for(const z of [-.71,.71])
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
    const length=.55
    const link=()=>mesh(links,new T.CylinderGeometry(.047*size,.056*size,length,8),m.titanium)
    // Aft torque link, polished oleo, exposed hydraulic cylinders and hoses.
    for(const side of [-1,1]){
      const dx=side*(nose?.129:.203)
      const hose=[[dx,-.34,-.092],[dx*1.39,-height+.983,-.164],
        [dx*1.356,-height+.61,-.238],[dx*.719,-height+.32,-.255],
        [dx*.731,-height+.047,-.122]]
      mesh(hinge,new T.TubeGeometry(new T.CatmullRomCurve3(hose.map(p=>new T.Vector3(...p))),12,.028*size,5,false),m.carbon)
      leg([dx,-.45,.129],[dx,-height+.831,.129],.071,.071,m.titanium)
      leg([dx,-height+.85,.129],[dx,-height+.523,.101],.043,.043,m.chrome)
      leg([dx,-height+.523,.101],[0,-height+.441,0],.047)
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
        box(hinge,m.gearDoor,side*.544,-.965,-.147,.063,.819,1.47).rotation.z=side*.185
        box(hinge,m.steel,side*.497,-.965,-.147,.049,.713,1.365).rotation.z=side*.185
        for(const aft of [-.72,-.22,.37])
          leg([side*.398,-.652,aft],[side*.502,-1.301,aft],.035,.036,m.titanium)
      }
    }else{
      const attach=[(wing?-1:1)*sign*1.8,0,.48]
      leg(attach,[0,-height+.82,.028],.16,.091)
      leg([0,-height+.96,.03],[0,-.1,1.44],.103,.153)
      const brace=[attach[0]*.52,(-height+.82)*.48,.26]
      leg([0,-.4,.04],brace,.071)
      leg(brace,[0,-height+.49,.095],.064)
      const y=wing?-.892:-1.044
      const h=wing?1.43:.923
      const dx=sign*.742
      // Main door outer skin and boxed inner frame with two hinges.
      box(hinge,wing?m.wing:m.gearDoor,dx,y,.056,.074,h,1.805).rotation.z=sign*.165
      box(hinge,m.titanium,dx-sign*.054,y,.056,.051,h-.091,1.686).rotation.z=sign*.165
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
      const free=clamp(a.h/2,0,1)
      // Undo the body's pitch and bank at contact so both axles lie flat.
      bogie.rotation.set(-a.pitch*(1-free)+(nose?0:(wing?.155:.056))*free,
        nose?-a.ground.steer:wing?0:-a.ground.bodySteer,a.bank*(1-free),'ZXY')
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
