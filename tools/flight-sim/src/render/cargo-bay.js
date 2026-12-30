import * as T from 'three'
import {jet} from '../sim/aero.js'
import {holdZ} from '../sim/player-turn.js'
import {cargoProfile,cargoFloor} from './cargo-opening.js'
import {group,mesh,boxes,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {cylinders} from './ramp-parts.js'

const alloy=0xc4caca,steel=0x657079,seal=0x20292e,lining=0xd6d3c8,amber=0xe4a53b
const blank=[-1,0,-1,0,-1,0,-1,0]
const rect=(u,v,w,h)=>[u,v,w,v,w,h,u,h]

// Original removable liner panels. Deeper scuffing below the restraint
// rail, edge fasteners, patch plates and a faint woven surface.
function linerMap(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=256
  const g=canvas.getContext('2d'),rand=randomSequence(3902)
  const tone=g.createLinearGradient(0,0,0,256)
  for(const [t,c] of [[0,'#888b8d'],[.08,'#dbe1dc'],[.42,'#f5f2ec'],[.89,'#d0cfc2'],[1,'#817f7a']])tone.addColorStop(t,c)
  g.fillStyle=tone
  g.fillRect(0,0,512,256)
  for(let i=0;i<4700;i++){
    g.fillStyle=i%3?'#5b514315':'#fff5e44a'
    g.fillRect(rand()*512,256-rand()**1.8*256,rand()**4*19+.4,.8+rand())
  }
  for(let x=0;x<512;x+=128){
    g.fillStyle='#565b62';g.fillRect(x,0,2,256)
    g.fillStyle='#fffcec';g.fillRect(x+2,0,2,256)
    for(let y=9;y<256;y+=31){
      g.fillStyle='#525759';g.fillRect(x+7,y,3,3)
      g.fillStyle='#fff8de';g.fillRect(x+7,y,2,1)
    }
    g.fillStyle='#737577';g.fillRect(x+26,212,81,14)
    g.fillStyle='#c1bbb0';g.fillRect(x+30,215,73,7)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function linerMaterial(map,level,head){
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.54,metalness:.13})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.holdIllumination=level
    shader.uniforms.holdHead={value:head}
    shader.vertexShader='varying vec3 holdPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nholdPoint=position;')
    shader.fragmentShader='varying vec3 holdPoint; uniform float holdIllumination,holdHead;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 panel=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=vMapUv.x<0.?vec3(1.):panel;`)
      .replace('#include <opaque_fragment>',`
        // Local bounce inside the hold from the two ceiling strips.
        vec3 delta=vec3(max(0.,abs(holdPoint.x-.87)-.64),
          holdPoint.y-holdHead,abs(holdPoint.z)-.96);
        float fill=.115+.34/(.61+dot(delta,delta));
        outgoingLight+=diffuseColor.rgb*vec3(1.,.858,.659)*holdIllumination*fill;
        #include <opaque_fragment>`)
  }
  return mat
}

function panelPaint(paint,origin){
  // A separate program shares the loaded finish and current weather.
  // Material.clone would also serialise userData, including the canvases
  // and enamel texture that belong to the aircraft.
  const coat=new T.MeshPhysicalMaterial({
    color:paint?.color??0xdad9d2,map:paint?.map??null,
    roughness:paint?.roughness??.33,metalness:paint?.metalness??.012,
    clearcoat:paint?.clearcoat??0,clearcoatRoughness:paint?.clearcoatRoughness??.165,
    specularIntensity:paint?.specularIntensity??1,envMapIntensity:paint?.envMapIntensity??1,
    bumpMap:paint?.bumpMap??null,bumpScale:paint?.bumpScale??1
  })
  coat.shadowSide=T.DoubleSide
  if(!paint)return coat
  coat.userData.textures=paint.userData.textures?.slice()??[]
  // Inherit the weather variant of the program, never its cutout.
  coat.customProgramCacheKey=()=>'cargo-panel-'+paint.customProgramCacheKey()
  coat.onBeforeCompile=function(shader,renderer){
    // Let the same shader recipe register grain and runoff on the
    // stowed body, while its reflection follows the moving leaf.
    shader.uniforms.panelStation={value:origin}
    paint.onBeforeCompile.call(this,shader,renderer)
  }
  return coat
}

function doorShell(hinge,paint,p,rows,map,mat){
  const outer=surfaceBatch(),inside=surfaceBatch(),bolts=[]
  const at=(d,z,depth)=>[p.skin(d)-p.axis-depth,-d,z]
  // Both aircraft use the same 76.3 m paint atlas. Use the true hinge
  // station and curved shell, including the A380's broader shoulder.
  const origin=new T.Vector3(p.axis,p.hingeY-5.5,holdZ)
  const uv=(d,z)=>[.5+(origin.z+z)/jet.length,1-(5.5-origin.y+d)/9.5]
  const normals=rows.map(d=>{
    const slope=(p.skin(d+.001)-p.skin(d-.001))/.002
    const length=Math.hypot(1,slope)
    return [1/length,slope/length,0]
  })
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],w=p.widthAt(a)-.013,v=p.widthAt(b)-.013
    outer.quad(at(a,-w,.002),at(a,w,.002),at(b,v,.002),at(b,-v,.002),0xffffff,
      [...uv(a,-w),...uv(a,w),...uv(b,v),...uv(b,-v)],
      [normals[i-1],normals[i-1],normals[i],normals[i]])
    inside.quad(at(a,-w,.082),at(a,w,.082),at(b,v,.082),at(b,-v,.082),lining,
      rect(0,1-a/p.height,1,1-b/p.height))
    for(const k of [-1,1]){
      inside.quad(at(a,k*w,.002),at(a,k*w,.082),at(b,k*v,.082),at(b,k*v,.002),steel,blank)
      inside.quad(at(a,k*w,.085),at(a,k*(w-.047),.085),at(b,k*(v-.047),.085),at(b,k*v,.085),seal,blank)
    }
    for(const f of [-.82,-.49,-.17,.17,.49,.82]){
      const z=f*p.half
      inside.quad(at(a,z-.025,.113),at(a,z+.025,.113),at(b,z+.025,.113),at(b,z-.025,.113),alloy,blank)
      for(const k of [-1,1]){
        const t=z+.025*k
        inside.quad(at(a,t,.082),at(a,t,.113),at(b,t,.113),at(b,t,.082),steel,blank)
      }
    }
  }
  for(const d of [0,p.height]){
    const w=p.widthAt(d)-.013
    inside.quad(at(d,-w,.002),at(d,w,.002),at(d,w,.082),at(d,-w,.082),alloy,blank)
  }
  for(const d of [.12,.78,1.66,1.813]){
    const w=p.widthAt(d)-.056
    inside.quad(at(d,-w,.118),at(d,w,.118),at(d+.051,w,.118),at(d+.051,-w,.118),d>1.8?seal:steel,blank)
  }
  for(const f of [-.78,-.39,0,.39,.78]){
    const z=f*p.half
    bolts.push([at(1.828,z-.071,.103),at(1.828,z+.071,.103),.069,alloy])
  }
  for(const k of [-1,1]){
    const z=k*(p.clear-.26)
    bolts.push([[0,0,z-.116],[0,0,z+.116],.096,steel],
      [[0,0,z],at(.177,z,.088),.077,alloy])
  }
  for(const z of p.anchors){
    bolts.push([at(.275,z-.091,.12),at(.275,z+.091,.12),.099,steel])
  }
  const skin=mesh(hinge,outer.geometry(),panelPaint(paint,origin))
  skin.name='Cargo door outer skin'
  skin.castShadow=skin.receiveShadow=true
  mesh(hinge,inside.geometry(),new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,
    roughness:.51,metalness:.16,emissive:0x17150f})).material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 face=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=vMapUv.x<0.?vec3(1.):face;`)
  }
  cylinders(hinge,bolts,mat)
}

function surround(bay,p,rows,map,mat,level){
  const shell=surfaceBatch(),fixed=[],pins=[],balls=[]
  const back=-1.31
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],x=p.skin(a),u=p.skin(b)
    const y=p.hingeY-a,h=p.hingeY-b,w=p.widthAt(a),v=p.widthAt(b)
    for(const k of [-1,1]){
      const za=(w-.033)*k,zb=(v-.033)*k
      shell.quad([x+.012,y,(w+.035)*k],[x+.012,y,za],[u+.012,h,zb],[u+.012,h,(v+.035)*k],alloy,blank)
      shell.quad([x+.014,y,za],[x-.071,y,za],[u-.071,h,zb],[u+.014,h,zb],seal,blank)
      shell.quad([x-.071,y,za],[x-.153,y,za],[u-.153,h,zb],[u-.071,h,zb],steel,blank)
      shell.quad([x-.153,y,za],[back,y,za],[back,h,zb],[u-.153,h,zb],lining,
        rect(0,1-a/p.height,1,1-b/p.height))
    }
  }
  const w=p.half-.03,ceiling=p.head+.034
  shell.quad([back,cargoFloor,-w],[back,cargoFloor,w],[back,ceiling,w],[back,ceiling,-w],0xb6b7b4)
  shell.quad([back,ceiling,-w],[back,ceiling,w],[p.axis-.81,ceiling,w],[p.axis-.81,ceiling,-w],lining)
  shell.quad([back,cargoFloor-.022,-w],[back,cargoFloor-.022,w],[p.lip,cargoFloor-.022,w],[p.lip,cargoFloor-.022,-w],steel)
  for(const k of [-1,1]){
    const z=(p.clear+.04)*k
    for(const x of [-1.02,-.35,.32,.99,1.66])
      fixed.push([x,(p.head+cargoFloor)*.5,(p.clear+.057)*k,.063,p.head-cargoFloor,.046,alloy])
    fixed.push([.26,3.13,z,3.09,.224,.062,steel],[.26,3.258,z,3.09,.035,.068,amber],
      [.87,ceiling+.014,.96*k,1.37,.055,.19,steel])
    // Retaining webbing at the back of the bay, clear of the loaded path.
    const a=1.1*k
    const x=back+.022+k*.003
    shell.quad([x,3.14,a],[x,3.197,a],[x,4.56,-a],[x,4.503,-a],0x505e67,blank)
    for(const side of [-1,1]){
      const z=k*(p.clear-.26)+side*.188
      pins.push([[p.axis,p.hingeY,z-.067],[p.axis,p.hingeY,z+.067],.119,alloy])
    }
  }
  // Leave a chase through the headliner for each travelling drive.
  let start=-w
  for(const z of [...p.anchors,w+.096]){
    const end=z-.096
    shell.quad([p.axis-.81,ceiling,start],[p.axis-.81,ceiling,end],
      [p.axis-.13,ceiling,end],[p.axis-.13,ceiling,start],lining)
    fixed.push([p.axis-.178,(p.head+p.hingeY)/2,(start+end)*.5,.171,p.hingeY-p.head,end-start,steel])
    if(z<w){
      pins.push([[p.axis-.75,p.hingeY-.055,z-.131],[p.axis-.75,p.hingeY-.055,z+.131],.116,steel])
      for(const k of [-1,1])fixed.push([p.axis-.75,p.hingeY-.052,z+k*.094,.167,.131,.039,alloy])
    }
    start=z+.096
  }
  // Only the crowns of the transfer balls project above the recessed
  // channels. Their common tangent plane is the base of the AKE.
  for(const z of [-.59,-.21,.21,.59]){
    fixed.push([(p.lip-1.34)/2,cargoFloor-.031,z,p.lip+1.10,.026,.136,seal])
    for(let i=0;i<17;i++)
      balls.push([-1.17+i*(p.lip+.995)/16,cargoFloor-.033,z,.066,.066,.066,alloy])
  }
  const stop=p.skin(p.height)+.009,rail=p.clear-.069
  shell.quad([p.lip-.004,cargoFloor-.004,-rail],[p.lip-.004,cargoFloor-.004,rail],
    [stop,p.hingeY-p.height,rail],[stop,p.hingeY-p.height,-rail],alloy,blank)
  const lip=p.lip-.055
  fixed.push([lip,cargoFloor-.063,0,.11,.117,p.clear*2,steel],
    [lip,cargoFloor-.017,0,.091,.029,p.clear*2,alloy])
  pins.push([[p.axis,p.hingeY,-p.clear],[p.axis,p.hingeY,p.clear],.064,seal])
  const panels=mesh(bay,shell.geometry(),linerMaterial(map,level,p.head))
  panels.name='Forward hold liner'
  boxes(bay,mat,fixed)
  boxes(bay,mat,balls,new T.SphereGeometry(.5,10,6)).name='Cargo sill ball transfer'
  cylinders(bay,pins)
  const lights=boxes(bay,new T.MeshBasicMaterial({color:0xffedc9}),
    [-1,1].map(k=>[.87,ceiling-.015,.96*k,1.28,.018,.137]))
  return lights.material
}

// Two hydraulic units for the A380 and a central powered drive for the
// 747. Simplified link dimensions. The rod always ends on the moving eye.
function actuators(bay,p,wide){
  const {anchors}=p
  const parts=[]
  for(const z of anchors){
    const a=[p.axis-.75,p.hingeY-.055,z],b=[p.axis-.22,p.hingeY-.055,z]
    parts.push([a,b,.106,wide?steel:0x536679],[a,b,.056,alloy],[a,b,.134,seal],[a,b,.128,alloy])
  }
  const units=cylinders(bay,parts)
  units.name='Cargo door drives'
  units.boundingSphere=new T.Sphere(new T.Vector3(p.axis,p.hingeY,0),2.67)
  const frame=new T.Object3D(),up=new T.Vector3(0,1,0)
  const base=new T.Vector3(),eye=new T.Vector3(),delta=new T.Vector3()
  function place(index,u,v){
    frame.position.copy(base).addScaledVector(delta,(u+v)/2)
    const diameter=parts[index][2]
    frame.scale.set(diameter,v-u,diameter)
    frame.quaternion.setFromUnitVectors(up,delta)
    frame.updateMatrix()
    units.setMatrixAt(index,frame.matrix)
  }
  let last
  return hinge=>{
    if(last===hinge.rotation.z)return
    last=hinge.rotation.z
    for(let i=0;i<anchors.length;i++){
      const z=anchors[i]
      base.set(p.axis-.75,p.hingeY-.055,z)
      eye.set(p.skin(.275)-p.axis-.12,-.275,z).applyQuaternion(hinge.quaternion).add(hinge.position)
      const distance=delta.subVectors(eye,base).length()
      delta.normalize()
      place(i*4,0,.463)
      place(i*4+1,.46,distance)
      place(i*4+2,.407,.471)
      place(i*4+3,distance-.068,distance)
    }
    units.instanceMatrix.needsUpdate=true
  }
}

export function cargoBay(root,plane,wide,mat){
  const p=cargoProfile(wide)
  const bay=group(root),hinge=group(bay,p.axis,p.hingeY)
  bay.name='Lower deck forward cargo bay'
  hinge.name='Forward cargo door'
  const rows=[0,.005,.017,.037,.067,.099,.132,.165]
  for(let i=1;i<=16;i++)rows.push(.165+i*(p.height-.33)/17)
  rows.push(...rows.slice(0,8).reverse().map(d=>p.height-d))
  const map=linerMap(),level={value:0}
  doorShell(hinge,plane.bodyPaint,p,rows,map,mat)
  const lamps=surround(bay,p,rows,map,mat,level)
  const drive=actuators(bay,p,wide)
  const sill=new T.Vector3()
  return open=>{
    plane.hold.value=open
    bay.visible=open>.01
    const frame=plane.root
    bay.rotation.set(frame.rotation.x,0,frame.rotation.z,'YXZ')
    bay.position.set(0,-5.5,holdZ).applyQuaternion(bay.quaternion)
    bay.position.y+=frame.position.y
    bay.position.z-=holdZ
    hinge.rotation.z=open*p.travel
    if(bay.visible)drive(hinge)
    level.value=T.MathUtils.smoothstep(open,.01,.25)
    lamps.color.setHex(0xffedc9).multiplyScalar(level.value)
    return sill.set(p.lip,cargoFloor,0).applyQuaternion(bay.quaternion).add(bay.position)
  }
}
