import * as T from 'three'

const V=T.Vector3
const a=new V(),b=new V(),line=new V(),width=new V()
const shades=[.31,.6,.84,.76,.78,.84,.6,.31]
const lanes=[-1,-.96,-.90,-.82,.82,.9,.96,1]

// A continuous woven strap runs from the upper pillar fitting across the
// shoulder to the tongue, then over the lap back to the outer seat rail.
export function restraintRig(sides){
  const group=new T.Group()
  const rows=33,cols=lanes.length
  const positions=new T.BufferAttribute(new Float32Array(rows*cols*3),3)
  const g=new T.BufferGeometry(),color=[],indices=[]
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const d=i*cols+j,t=shades[j]
    color.push(t,t,t)
    if(i&&j)indices.push(d-cols-1,d-cols,d,d-cols-1,d,d-1)
  }
  g.setIndex(indices)
  g.setAttribute('position',positions)
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  const mat=new T.MeshStandardMaterial({color:0x393e46,side:T.DoubleSide,roughness:.87,vertexColors:true})
  const ribbon=new T.Mesh(g,mat)
  ribbon.frustumCulled=false;ribbon.name='Three point belt'
  const buckle=new T.Group(),tongue=new T.Group()
  function shell(parent,w,h,l,y,hex){
    const geom=new T.CylinderGeometry(1,1,h,20)
    geom.scale(w*.5,1,l*.5)
    const obj=new T.Mesh(geom,new T.MeshStandardMaterial({color:hex,roughness:.48}))
    obj.position.y=y;parent.add(obj)
  }
  shell(buckle,.045,.069,.069,-.036,0x272934)
  shell(buckle,.037,.009,.061,-.003,0xce3729)
  shell(tongue,.015,.041,.038,.009,0x858994)
  shell(tongue,.023,.027,.061,.031,0x292e32)
  group.add(ribbon,buckle,tongue)
  const points=Array.from({length:12},()=>new V())
  const hip=new V(),waist=new V(),stored=new V(),latched=new V(),tip=new V()
  const path1=new T.CatmullRomCurve3([...points.slice(0,5),waist,hip,points[5]])
  const path2=new T.CatmullRomCurve3(points.slice(5))
  function update(x,y,z,pose,chest,small,lean=0){
    const f=pose.belt
    const w=small?.92:1
    stored.set(x-.276,y+.356,z+.032)
    latched.set(x+.235,y+.043,z-.089)
    buckle.position.copy(latched)
    tip.lerpVectors(stored,latched,f)
    tip.z-=.279*Math.sin(f*Math.PI)**.82
    tip.y+=.099*Math.sin(f*Math.PI)
    tongue.position.copy(tip)
    points[0].set(x-.299,y+.609,z+.168)
    points[5].copy(tip)
    points[11].set(x-.238,y-.066,z+.012)
    const fit=T.MathUtils.smoothstep(f,.574,1)
    const drape=T.MathUtils.smoothstep(f,.022,.371)
    function shoulder(i,u,v,r){
      line.set(u*w,v*w,r).applyMatrix4(chest.matrixWorld)
      points[i].lerpVectors(points[0],tip,i/5).lerp(line,i<=2?drape:i===3?drape*(.36+.64*fit):fit)
    }
    const turn=Math.max(0,-pose.yaw)
    shoulder(1,.14,.251,(small?.033:.026)+turn*.008)
    shoulder(2,.117,.204,(small?.09:.085)+turn*.011)
    // Keep slack over the chest as the tongue crosses the torso.
    const slack=T.MathUtils.smoothstep(f,.48,.685)*(1-T.MathUtils.smoothstep(f,.805,1))
    shoulder(3,.07,.121,.154+.048*slack+turn*.004)
    const bend=T.MathUtils.clamp(lean,0,.65)
    shoulder(4,-.053,-.029+.145*bend,.188-.015*bend)
    // The lower ribs roll forward while reaching. Follow the clothing
    // around the waist, tapering back to the fixed latch at the hip.
    const tilt=T.MathUtils.clamp(lean-.075,0,.65)
    const bow=tilt*((small?.102:.046)+.1*tilt)
    waist.lerpVectors(points[4],tip,.42).lerp(a.set(x+.145,y+(small?.21:.222)-.058*bend,z-(small?.128:.14)-bow),fit)
    hip.lerpVectors(waist,tip,.58).lerp(a.set(x+.217,y+.155,z-.104-bow*.57),fit)
    // Wrap around the outside of each seated thigh, high on the pelvis.
    // Pull the loose lap webbing clear of the shirt until it goes taut.
    const lift=T.MathUtils.smoothstep(f,.36,.65)*(1-T.MathUtils.smoothstep(f,.735,.95))
    function lap(i,u,v,d,slack=0){
      points[i].lerpVectors(tip,points[11],(i-5)/6).lerp(a.set(x+u,y+v,z-d),fit)
      points[i].z-=lift*slack
    }
    const wrap=.073*bend+(small?.093:.042)*bend*bend
    // Low seat settings can bring the knees up to the belt. Support
    // each side separately as the right leg moves between the pedals.
    function support({leg}){
      const rise=leg.lower.matrixWorld.elements[13]-leg.upper.matrixWorld.elements[13]
      return Math.max(0,(small?(rise-.104)*.69:(rise-.19)*.93)+wrap*.38)
    }
    const right=support(sides[0]),left=support(sides[1])
    const room=Math.min(.054,bend*(right+left)*.51)
    lap(6,.217,.167+right*1.06,.096+wrap*.28+room*.55)
    lap(7,.141,(small?.199:.208)+right,(small?.14:.145)+wrap+room,.016)
    lap(8,0,(small?.182:.18)+.34*(left+right),(small?.19:.176)+wrap+room*.65,.039)
    lap(9,-.139,(small?.209:.211)+left,(small?.143:.145)+wrap+room,.057)
    lap(10,-.224,.16+left,.096+wrap*.28+room*.55,.027)
    for(let i=0;i<rows;i++){
      const leg=i>20,curve=leg?path2:path1,t=leg?(i-20)/12:i/20
      curve.getPoint(t,a)
      curve.getTangent(t,b)
      width.set(-b.y,b.x,leg?0:.31*Math.sin(t*Math.PI)).normalize()
      if(leg)width.negate()
      if(!leg&&i<6)width.lerp(line.set(1,0,0),fit*(1-i/6)).normalize()
      for(let j=0;j<cols;j++){
        line.copy(a).addScaledVector(width,.023*lanes[j])
        line.z-=.002*(1-lanes[j]**2)
        positions.setXYZ(i*cols+j,line.x,line.y,line.z)
      }
    }
    positions.needsUpdate=true;g.computeVertexNormals()
    return tip
  }
  return {group,update}
}
