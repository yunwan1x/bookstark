import * as T from 'three'
import {label,quadBatch,sheet,tex} from './geom.js'
import {trim} from './bus-polymer.js'

// Shared physical datums for fascia, recessed screens and the touch targets.
// The right bank contains the two pneumatic door switches and the hazards.
const x0=-.61
const keys=[
  ['◀','left'],['灯','lights'],['▶','right'],['雨刮','wipe'],['远光','beam'],['P','P'],
  ['R','R'],['N','N'],['D','D'],['前门','front'],['中门','middle'],['双闪','hazard']
]
const keysY=1.247,angle=-1.325
const pitch=-.432
export const instruments=[
  [0,1.452,-5.143,.407,.143],
  [-.337,1.439,-5.059,.205,.152],
  [.337,1.439,-5.059,.205,.152]
]
function offset(dx,y,z,slope,a){
  const c=Math.cos(slope),s=Math.sin(slope)
  return [x0+dx,y+c*a[1]-s*a[2],z+s*a[1]+c*a[2]]
}
function switchPos(i,j=0){
  return offset((i>5?.347:-.347)+((i%3)-1)*.057,keysY,-4.965,angle,
    [0,i%6<3?.041:-.041,j])
}
const pad=0x242831,rim=0x0e1218,metal=0x697077

// A section through the retaining nut, the boot and the domed lens.
// Measurements from the plate datum are in mm. Leave the legend just
// above the highest point of the lens, including with the wheel turned.
function doorKey(b,index){
  const p=switchPos(index)
  function turn(color,points){
    const section=points.map(([r,h])=>new T.Vector2(r*.001,h*.001))
    b.add(new T.LatheGeometry(section,36),color,...p,0,angle+Math.PI/2)
  }
  turn(trim.seal,[[25.4,5],[25.4,9],[24.7,10.4],[23.3,11],[19,11]])
  turn(0x494f53,[[24.5,10.3],[24,11.4],[22,11.6],[21.5,10.2]])
  turn(trim.seal,[[21.8,10.5],[21.4,13],[18.8,13]])
  turn(trim.button,[[19.4,11.7],[20,13.1],[20.2,19],[19.7,21.2],[18.4,23.2],
    [16,24.9],[11,25.6],[.01,25.9]])
}

function screw(b,p,slope){
  const at=d=>[p[0],p[1]-Math.sin(slope)*d,p[2]+Math.cos(slope)*d]
  // Only the head has a visible side wall. The seat and socket are
  // recessed into opaque surfaces and need just their front faces.
  b.add(new T.CircleGeometry(.0041,12),trim.seal,...at(.00048),0,slope)
  b.add(new T.CylinderGeometry(.0027,.0033,.0011,12),0x626563,...at(.0008),0,slope+Math.PI/2)
  b.add(new T.CircleGeometry(.0014,6),trim.seal,...at(.0015),0,slope)
}

// Skin a continuous mould between cross sections. Both wings turn in
// towards the driver. A small recess under the brow shelters all 3 LCDs.
function wrap(b,tint,profile,halfWidth=.491){
  const vertices=[],indices=[],shade=[]
  const steps=56,m=profile.length
  for(let j=0;j<=steps;j++){
    const u=(2*j/steps-1)*halfWidth/.491,v=Math.abs(u),x=x0+u*.491
    const swing=Math.pow(v,2.09),fall=Math.pow(v,10)
    for(let i=0;i<m;i++){
      const [y,z,tone]=profile[i]
      vertices.push(x,y-.009*swing-.024*fall,z+.091*swing+.022*fall)
      const a=tone*(.79+.21*swing)
      shade.push(a,a,a)
      const k=vertices.length/3-1
      if(j&&i)indices.push(k-m-1,k-m,k,k-m-1,k,k-1)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,values] of [['position',vertices],['color',shade]])
    g.setAttribute(name,new T.Float32BufferAttribute(values,3))
  g.setIndex(indices);g.computeVertexNormals()
  b.add(g,tint,0,0,0)
}
export function coachConsole(b,mould){
  const {box,cyl}=b
  mould(b,-.131,1.087,-5.143,1.897,.245,.347,.055,0x30353a)
  mould(b,-.039,.738,-5.079,2.173,.539,.099,.028,0x25292e)
  // Return the kick panel around both curved metal corner pressings.
  // Stop inside the glazing so the inner skin stays behind the door.
  for(const d of [-1,1]){
    mould(b,.942*d,.774,-4.988,.413,.649,.306,.038,0x25292e)
    mould(b,.963*d,1.143,-5.018,.384,.096,.321,.038,0x30353a)
  }
  mould(b,x0,.682,-5.002,.739,.391,.122,.032,pad)
  mould(b,x0,.792,-5.17,1.136,.631,.283,.067,0x242831)
  mould(b,x0,.504,-4.777,.923,.049,.692,.02,rim)
  for(let i=-7;i<=7;i++)box(x0+i*.049,.529,-4.803,.011,.007,.553,0x35393c)
  for(let j=0;j<2;j++){
    const x=x0-.073+j*.144
    box(x,.554,-5.026,.085,.027,.152,rim,0,-.51)
    for(let k=-3;k<=3;k++)box(x+k*.01,.569,-5.026,.004,.007,.152,metal,0,-.51)
  }
  mould(b,x0,1.239,-5.174,.937,.194,.205,.054,0x191e23)
  wrap(b,0x35393c,[[1.25,-5.251,.29],[1.527,-5.278,.6],[1.552,-5.271,.83],
    [1.568,-5.251,1],[1.569,-5.211,1.17],[1.565,-5.193,1.12],[1.559,-5.19,.74],
    [1.549,-5.185,.53],[1.524,-5.2,.21],[1.311,-5.131,.48],[1.284,-5.129,.35],
    [1.261,-5.047,.86],[1.25,-5.041,.73],[1.231,-5.04,.42],[1.179,-5.079,.38]])
  wrap(b,metal,[[1.266,-5.052,1],[1.263,-5.045,1.2],[1.26,-5.044,.66]],.221)
  for(const [u,y,z,w,h] of instruments){
    for(const [depth,dw,dh,c] of [[-.046,.051,.062,trim.bezel],[-.024,.031,.028,trim.seal],[-.012,.013,.011,0x0b1014]]){
      const p=offset(u,y,z,pitch,[0,0,depth])
      mould(b,...p,w+dw,h+dh,depth===-.046?.076:.018,depth===-.046?.03:.008,c,pitch)
    }
    for(const side of [-1,1]){
      const p=offset(u+side*(w/2+.014),y,z,pitch,[0,-h/2-.015,-.008])
      screw(b,p,pitch)
    }
  }
  // Two switch banks roll down to the leather-padded edges. The steering
  // column has a bellows gaiter, separate stalks and a service seam.
  for(const d of [-1,1]){
    const x=x0+.347*d
    mould(b,x,1.048,-4.985,.269,.366,.386,.062,0x25292e,.121)
    const at=(a,t)=>offset(.347*d,keysY,-4.965,angle,[0,a,t])
    mould(b,...at(0,-.058),.259,.347,.111,.047,0x30363a,angle)
    mould(b,...at(0,-.009),.218,.198,.02,.009,trim.seal,angle)
    mould(b,...at(0,-.006),.207,.186,.025,.008,trim.plate,angle)
    for(const i of [-1,1])for(const j of [-1,1]){
      const p=offset(.347*d+i*.091,keysY,-4.965,angle,[0,.081*j,.0065])
      screw(b,p,angle)
    }
    mould(b,...at(-.122,-.003),.219,.049,.019,.008,trim.seal,angle)
    mould(b,...at(-.121,.003),.213,.043,.022,.01,pad,angle)
    for(let j=-3;j<=3;j++)box(x+j*.024,1.208,-4.812,.017,.004,.026,trim.seal,0,.24)
    b.tube([x0,1.16,-4.964],[x0+d*.202,1.191,-4.887],.012,rim)
    b.tube([x0+d*.171,1.186,-4.891],[x0+d*.244,1.206,-4.855],.022,pad,12)
    for(let j=0;j<3;j++)b.tube([x0+d*(.207+j*.01),1.196+j*.003,-4.874+j*.005],
      [x0+d*(.21+j*.01),1.197+j*.003,-4.873+j*.005],.023,metal,12)
    // Dash-top demister grilles are cut into a dark rubber gasket.
    for(let i=0;i<7;i++)box(x0+d*.303,1.208,-5.215+i*.013,.208,.014,.006,rim)
  }
  for(let i=0;i<keys.length;i++){
    if(i>=9)doorKey(b,i)
    else{
      mould(b,...switchPos(i,.008),.051,.062,.009,.004,trim.seal,angle)
      mould(b,...switchPos(i,.014),.046,.057,.009,.004,0x111315,angle)
      mould(b,...switchPos(i,.019),.044,.055,.013,.005,trim.key,angle)
    }
  }
  b.tube([x0,.74,-5.093],[x0,1.272,-4.89],.065,0x191e23)
  for(let i=0;i<9;i++)cyl(x0,1.012+i*.026,-5.011+i*.013,.094,.102,.025,rim,0,.46)
  mould(b,-1.034,.95,-4.548,.241,.468,.777,.064,0x30353a)
  mould(b,-1.034,1.202,-4.548,.232,.052,.764,.025,0x25292e)
  mould(b,-1.019,1.228,-4.622,.105,.015,.313,.007,trim.bezel)
  for(let i=0;i<5;i++){
    const z=-4.74+i*.059
    mould(b,-1.019,1.236,z,.085,.009,.048,.004,trim.seal)
    mould(b,-1.019,1.244,z,.077,.018,.041,.008,i===1?trim.button:trim.key,.06)
  }
}

// Hit tests use the same view and physical switch positions as rendering.
// Rays are transformed into the tilted rotor plane, including head turns.
export function switchBank(coach){
  const {quad,geometry}=quadBatch()
  const artwork=tex(sheet(768,320,c=>{
    keys.forEach(([legend],i)=>{
      const u=i%6*128,v=i<6?0:144
      label(c,legend,u+64,v+69,legend.length===1?62:45,'#e6e6df',106)
    })
    c.fillStyle='#fff'
    c.fillRect(0,300,768,20)
  }))
  const centers=[]
  for(let i=0;i<keys.length;i++){
    const [x,y,z]=switchPos(i,.0265),w=i<9?.038:.028
    const at=(d,t)=>[x+d*w*.5,y+t*w*.5*Math.cos(angle),z+t*w*.5*Math.sin(angle)]
    const u=(i%6)/6,v=i<6?1:.55
    quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),[u,v-.45,u+1/6,v-.45,u+1/6,v,u,v])
    centers.push(new T.Vector3(x,y,z))
  }
  // The nine light pipes use the white margin of the printed atlas.
  // Change vertex tints on state transitions without uploading a new image.
  for(let i=0;i<9;i++){
    const [x,y,z]=switchPos(i,.026)
    const at=(a,t)=>[x+a,y+Math.cos(angle)*t,z+Math.sin(angle)*t]
    quad(at(-.007,-.014),at(.007,-.014),at(.007,-.0115),at(-.007,-.0115),
      [.4,.02,.6,.02,.6,.044,.4,.044])
  }
  const g=geometry()
  const color=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3)
  g.setAttribute('color',color)
  const labels=new T.Mesh(g,new T.MeshBasicMaterial({map:artwork,vertexColors:true,transparent:true,depthWrite:false}))
  const lit=new T.Color(0x71edcd),park=new T.Color(0xffb740),off=new T.Color(0x22282a)
  let previous=-1
  function indicators(s){
    const mask=(s.indicatorBits&1)|((s.indicatorBits&2)<<1)|
      (s.headlampMode&&s.headlampMode!=='off'?2:0)|(s.wiperMode&&s.wiperMode!=='off'?8:0)|
      (s.headlampMode==='high'?16:0)|({P:32,R:64,N:128,D:256}[s.gear]||0)
    if(previous===mask)return
    previous=mask
    for(let i=0;i<9;i++){
      const c=mask&(1<<i)?i===5?park:lit:off
      for(let j=0;j<4;j++)color.setXYZ((keys.length+i)*4+j,c.r,c.g,c.b)
    }
    color.needsUpdate=true
  }
  const inverse=new T.Matrix4(),projection=new T.Matrix4()
  const ray=(u,v,m)=>new T.Vector3(2*u-1,1-2*v,0).applyMatrix4(m)
  function project(lens){
    coach.updateWorldMatrix(true,false)
    projection.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse).multiply(coach.matrixWorld)
    inverse.copy(projection).invert()
  }
  function button(u,v){
    const point=new T.Vector3()
    for(let i=0;i<centers.length;i++){
      point.copy(centers[i]).applyMatrix4(projection)
      if(point.z<0||point.z>1)continue
      if(Math.abs(2*u-1-point.x)<.028&&Math.abs(1-2*v-point.y)<.051)return keys[i][1]
    }
  }
  function gripPlane(){
    const axis=coach.getObjectByName('公交转向柱')
    const m=new T.Matrix4().copy(axis.matrix).invert().multiply(inverse)
    return (u,v)=>{
      const p=ray(u,v,m),start=new T.Vector3(2*u-1,1-2*v,-1).applyMatrix4(m)
      if(Math.abs(p.z-start.z)<1e-6)return null
      const t=-start.z/(p.z-start.z)
      if(t<0)return null
      const x=start.x+(p.x-start.x)*t,y=start.y+(p.y-start.y)*t
      return {x:x/.201,y:-y/.201}
    }
  }
  function wheelHit(u,v){
    const p=gripPlane()(u,v)
    return !!p&&Math.hypot(p.x,p.y)<1.10
  }
  return {labels,indicators,project,button,wheelHit,gripPlane}
}
