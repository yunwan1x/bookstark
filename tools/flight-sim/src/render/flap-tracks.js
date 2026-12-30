import * as T from 'three'

const charcoal=0x40464b,steel=0x7e878c,bright=0xb9bec2,bronze=0xa88357
const across=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0)

// One support lives entirely at one span station. Thus its fixed pins,
// carriage and flap all receive the same vertical displacement on flex.
function support({row,main,aft,place,tab},wide,bend,parts){
  const {x,y,z,h}=row,flex=bend(x)
  const point=(dy,dz)=>new T.Vector3(x,y+dy,z+dz)
  function rod(a,b,r,color,side=0,axis=across){
    parts.push({a,b,r,color,side,axis,flex})
  }
  const journals=[]
  function pin(p,length,r,color){
    const a=p.clone(),b=p.clone()
    journals.push({a,b,p,length})
    rod(a,b,r,color,0,up)
  }
  const railY=y-h-.155
  const carriage=point(-h-.155,-.061)
  const start=carriage.clone()
  const horn=point(-.78*h,.358)
  const lug=horn.clone()
  const points=[]
  if(wide){
    // A slider on a straight track, with a pinned link to the wing flap.
    // Solve its rearward position from the constant centre distance.
    points.push(point(-h-.155,-.281),point(-h-.155,row.stroke+.052))
  }else{
    // The Boeing carriage itself follows the curved track. Sweep the
    // actual pickup through its travel to determine the fixed rail.
    points.push(point(-h-.155,-.281))
    for(let i=0;i<=5;i++){
      place(i/5,0)
      points.push(start.clone().applyMatrix4(main.matrix))
    }
    place(0,0)
  }
  const armLength=horn.distanceTo(start)
  const mount=point(-h-.094,-.539),sleeve=point(0,0)
  for(const s of [-1,1]){
    for(let i=1;i<points.length;i++)rod(points[i-1],points[i],.034,steel,s*.115)
    rod(carriage,lug,.035,charcoal,s*.072)
  }
  // Two exposed roller cheeks on a transverse spindle and a bronze bush.
  pin(carriage,.322,.042,bright)
  pin(carriage,.191,.063,charcoal)
  pin(lug,.225,.039,bronze)
  pin(mount,.243,.043,steel)
  rod(mount,sleeve,.057,charcoal)
  rod(sleeve,carriage,.029,bright)
  let tabBase,tabEye,basePin,eyePin
  if(tab){
    // The tab link crosses the secondary slot. One end rides on the
    // main flap and the other on the independently moving aft element.
    tabBase=new T.Vector3(x,tab.y-tab.h-.021,tab.z-.166)
    tabEye=new T.Vector3(x,tab.y-tab.h+.019,tab.z+.109)
    basePin=tabBase.clone()
    eyePin=tabEye.clone()
    pin(basePin,.133,.03,steel)
    pin(eyePin,.133,.03,steel)
    rod(basePin,eyePin,.032,charcoal)
  }
  return ()=>{
    lug.copy(horn).applyMatrix4(main.matrix)
    if(wide){
      const rise=lug.y-railY
      carriage.z=lug.z-Math.sqrt(Math.max(0,armLength*armLength-rise*rise))
    }else carriage.copy(start).applyMatrix4(main.matrix)
    sleeve.copy(mount).lerp(carriage,.34/mount.distanceTo(carriage))
    if(tab){
      basePin.copy(tabBase).applyMatrix4(main.matrix)
      eyePin.copy(tabEye).applyMatrix4(aft.matrix)
    }
    for(const {a,b,p,length} of journals){
      a.copy(p);a.x-=length/2
      b.copy(p);b.x+=length/2
    }
  }
}

// All exposed tracks on a half-wing are a single small instanced draw.
// The closed shrouds hide the hardware in cruise. The rods are articulated
// directly, so keep them out of the skin's morph and matrix baking passes.
export function flapTracks(half,supports,bend,wide){
  const parts=[],stations=supports.map(spec=>support(spec,wide,bend,parts))
  const rig=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,8),
    new T.MeshStandardMaterial({roughness:.42,metalness:.49}),parts.length)
  rig.name='Flap track carriages'
  rig.userData.link=true
  rig.instanceMatrix.setUsage(T.DynamicDrawUsage)
  rig.boundingSphere=new T.Sphere(new T.Vector3(16,0,8),16)
  for(let i=0;i<parts.length;i++)rig.setColorAt(i,new T.Color(parts[i].color))
  half.add(rig)
  const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),centre=new T.Vector3()
  const matrix=new T.Matrix4()
  let last,lastLoad
  rig.visible=false
  return (amount,load)=>{
    rig.visible=amount>0
    if(!rig.visible||last===amount&&lastLoad===load)return
    if(last!==amount)for(const update of stations)update()
    for(let k=0;k<parts.length;k++){
      const {a,b,r,side,axis,flex}=parts[k]
      if(last!==amount){
        y.subVectors(b,a)
        x.crossVectors(y,axis).setLength(r)
        z.crossVectors(x,y).setLength(r)
        matrix.makeBasis(x,y,z)
        centre.lerpVectors(a,b,.5)
        centre.x+=side
        centre.y+=load*flex
        rig.setMatrixAt(k,matrix.setPosition(centre))
      }else rig.instanceMatrix.array[k*16+13]=(a.y+b.y)*.5+load*flex
    }
    last=amount;lastLoad=load
    rig.instanceMatrix.needsUpdate=true
  }
}
