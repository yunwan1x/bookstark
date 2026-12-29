import * as T from 'three'
import {group,box,mesh,material,disk,ring,oval,tube,PI,H} from './kit.mjs'

// Coordinates are in the rotary part of the column. +Z faces the occupant.
// A rolled edge, tapered lower pad and silver switches follow the B17
// reference. The inset rim at 12 o'clock is a classroom orientation aid.
function contour(points,steps){
  const spline=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,0)),true,'centripetal')
  return Array.from({length:steps},(_,k)=>spline.getPoint(k/steps))
}
function surface(parent,m,vertices,faces){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return mesh(parent,geo,m)
}
function sculptPad(rotor,leather,shadow,count){
  const side=[[0,.061],[-.032,.0595],[-.066,.053],[-.09,.041],[-.088,.020],[-.076,-.017],
    [-.066,-.054],[-.058,-.081],[-.042,-.101],[-.036,-.123],[-.032,-.146],[-.019,-.153],[0,-.156]]
  const perimeter=contour(side.concat(side.slice(1,-1).reverse().map(([x,y])=>[-x,y])),count)
  const crown=(x,y)=>.043-.011*(x/.09)**2-(y>0?.009*(y/.061)**2:.024*(y/.16)**2)
  const coords=[0,0,crown(0,0)],indices=[]
  const sections=[[.16,0],[.32,0],[.49,0],[.65,0],[.8,0],[.89,0],[.935,.0006],[.968,.0017],
    [.989,.0038],[1,.007],[1.004,.011],[1.001,.018],[.992,.025],[.969,.031],[.922,.035]]
  sections.forEach(([k,drop],j)=>{
    const start=1+j*count
    for(const [i,q] of perimeter.entries()){
      const x=q.x*k,y=q.y*k
      const z=crown(x,y)-drop
      coords.push(x,y,z)
      const a=start+i,b=start+(i+1)%count
      if(!j)indices.push(0,a,b)
      else indices.push(a-count,a,b,b,b-count,a-count)
    }
  })
  const back=coords.length/3
  coords.push(0,0,-.017)
  for(let i=0;i<count;i++)indices.push(back,back-count+(i+1)%count,back-count+i)
  surface(rotor,leather,coords,indices)
  const lip=perimeter.map(({x,y})=>[x*1.007,y*1.007,crown(x,y)-.018])
  tube(rotor,shadow,.00138,lip,count,5,true)
  return crown
}
function wingSurface(parent,m,points,offset,side){
  const shape=contour(points,44)
  const path=shape.map(p=>new T.Vector2(p.x*side,p.y))
  const g=new T.ExtrudeGeometry(new T.Shape(path),{curveSegments:8,depth:.005,
    bevelEnabled:true,bevelSegments:4,bevelSize:.0018,bevelThickness:.0022})
  const pos=g.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i)
    pos.setZ(i,pos.getZ(i)+offset-.076*(x-.089)-.12*(y-.013)**2)
  }
  g.computeVertexNormals()
  mesh(parent,g,m)
}
export function steeringPad(rotor,low,{leather,black,silver,edge,thread,type}){
  const cover=material('AirbagCover',0x313235,.524,.018)
  const charcoal=material('SwitchInset',0x202124,.34,.1)
  const legend=material('SwitchText',0xe0e1dd,.51,.06)
  const etched=material('Horn',0x46484c,.55,.03)
  const engraved=material('BadgeInk',0x191a1b,.335,.46)
  const recess=material('SpokeShadow',0x101115,.58,.01)
  const wing=[[.087,.041],[.111,.035],[.127,.027],[.13,.014],[.122,-.018],[.097,-.051],
    [.069,-.083],[.061,-.074],[.072,-.026],[.084,.013]]
  for(const d of [-1,1]){
    // The thumb rest and the sleeve meet the wheel without a square cap.
    const joint=group(rotor,'Grip')
    oval(joint,leather,[.026,.055,.020],[d*.163,.037,-.002],[0,0,d*.285],30)
    oval(joint,leather,[.067,.029,.019],[d*.117,.008,-.0055],[0,0,d*.081],26)
    oval(joint,leather,[.041,.038,.022],[d*.148,-.002,-.0045],[0,0,d*.185],24)
    wingSurface(rotor,leather,wing.map(([x,y])=>[x*1.048,y*1.078]),.002,d)
    wingSurface(rotor,recess,wing.map(([x,y])=>[x*1.016,y*1.03]),.011,d)
    wingSurface(rotor,silver,wing,.014,d)
    for(let j=0;j<4;j++){
      const x=[.1085,.1039,.097,.088][j],y=.022-j*.01845
      const rot=d*[.109,.124,.158,.24][j]
      const key=group(rotor,'Rocker',[d*x,y,.022-(x-.09)*.075],[.02,d*.071,rot])
      const width=[.025,.028,.024,.018][j]
      box(key,black,[width+.0019,.01465,.0026],[0,0,-.00065],.00128)
      box(key,j===1?black:charcoal,[width,.0126,.0046],[0,0,.00108],.002)
      if(j===1){
        for(const m of [-1,1])tube(key,legend,.0005,
          [[m*.005,.0022,.00367],[m*.008,0,.00373],[m*.005,-.0022,.00367]],6,4)
      }else if(!j||j===2){
        if(d===-1){
          box(key,legend,[.0066,.001,.00052],[0,0,.00354])
          if(j===0)box(key,legend,[.001,.0066,.00051],[0,0,.00358])
        }else type(key,legend,j===0?'RES':'SET',0,0,.00362,.0044,.13)
      }else if(d===1)type(key,legend,'C',0,0,.0036,.0047,.12)
      else tube(key,legend,.00068,[[-.0035,.0026,.0037],[-.002,-.001,.0037],[.0035,-.00278,.0037]],7,4)
    }
  }
  const crown=sculptPad(rotor,cover,recess,low?62:92)
  // The badge is seated in a recessed, shadowed circular pocket.
  const y=.007
  disk(rotor,black,.029,.003,[0,y,.0424],[H,0,0],70)
  ring(rotor,recess,.0281,.00215,[0,y,.0429],[],72,7)
  ring(rotor,edge,.0253,.00327,[0,y,.0452],[],72,10)
  ring(rotor,silver,.022,.00077,[0,y,.0454],[],64,6)
  box(rotor,edge,[.0627,.014,.0047],[0,y,.047],.0021)
  box(rotor,silver,[.0596,.012,.0023],[0,y,.04885],.0011)
  type(rotor,engraved,'NISSAN',0,y,.05019,.00848,.153)
  const embossed=group(rotor,'Emboss',[0,-.067,crown(0,-.067)+.00053],[.125,0,0])
  type(embossed,etched,'SRS',0,.002,0,.0047,.133)
  type(embossed,etched,'AIRBAG',0,-.0045,0,.0042,.14)
  const seam=material('ThreadShadow',0x141518,.73,0)
  for(const d of [-1,1]){
    const path=[[.031,-.14],[.035,-.12],[.044,-.101],[.057,-.084],[.063,-.065]]
    tube(rotor,seam,.00083,path.map(([x,y])=>[d*x,y,crown(x,y)-.01]),18,5)
  }
}
