import {mirrorRainGLSL} from '../scenes/free/glass-film.js'
// The carrier and stems stay on the vehicle. Glass coordinates are in the
// tangent frame of mirrorGeometry, in metres, with +Z towards the driver.
import * as T from 'three'
import {mirrorGeometry} from './optics.js'
import {rearOpening} from '../cockpit/rear-opening.js'
import {windscreenDepth} from '../vehicles/front-shell.js'
import {carrierRim,housingFront,doorMirrorPose} from '../physics/footprint.js'
import {dmiPedestalRows} from '../vehicles/sealdmi-mirror-pedestal.js'

const identity={x:0,z:0,yaw:0}
const V=T.Vector3
const neutral={height:0,side:0,seat:0,convex:true,radius:120,mirror:[[0,0],[0,0],[0,0]]}

// The same fourth-order aperture as feedInside(), sampled radially to avoid
// slivers at the four corners. The pole is always an exact vertex.
const perimeter=Array.from({length:64},(_,i)=>{
  const a=i*Math.PI/32,x=Math.cos(a),y=Math.sin(a),r=(x**4+y**4)**.25
  return [x/r,y/r]
})
function strip(index,offset,count){
  for(let i=0;i<count;i++){
    const a=offset+i,b=offset+(i+1)%count
    index.push(a,a+count,b+count,a,b+count,b)
  }
}

function pane(g,feed,side){
  const verts=[0,0,0],uv=[.5,.5],index=[]
  const n=perimeter.length
  for(let layer=1;layer<=(side?12:1);layer++){
    const t=side?layer/12:1
    if(layer>1)strip(index,verts.length/3-n,n)
    for(const [u,v] of perimeter){
      if(layer===1)index.push(0,verts.length/3,verts.length/3%n+1)
      verts.push(u*t*g.w/2,v*t*g.h/2,0)
      // Render targets have a bottom-left origin. Mirroring the horizontal
      // coordinate here matches the optical pass and the enlarged view.
      uv.push((1-u*t)/2,(1+v*t)/2)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  const material=new T.ShaderMaterial({
    uniforms:{reflection:{value:feed.texture},directOnly:{value:false},mirrorSide:{value:side},mirrorWet:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`uniform sampler2D reflection;uniform bool directOnly;
      varying vec2 v;
      ${mirrorRainGLSL}
      void main(){
        gl_FragColor=vec4(directOnly?vec3(.009):mirrorSample(reflection,v),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  return new T.Mesh(geometry,material)
}

// Sweep a rounded section between consecutive rings. Vertex colours pick out
// the edges of the gasket, painted shell and several finishes on the stems.
function sweep(group,name,lines){
  const positions=[],colors=[],indices=[]
  for(const ring of lines){
    const offset=positions.length/3
    if(offset)strip(indices,offset-ring.length,ring.length)
    for(const [point,tint] of ring){
      positions.push(point.x,point.y,point.z)
      colors.push(...new T.Color(tint).toArray())
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.36,metalness:.14
  }))
  mesh.name=name;group.add(mesh)
  return mesh
}

function stem(group,car,g,side,highway){
  // Side stalks end inside the door capping. The centre ball joint is
  // suspended from the roof header at the windscreen.
  const {h,l,w}=car
  if(side&&car.id==='sealdmi'){
    const rows=dmiPedestalRows(w/2,side,doorMirrorPose(car))
    return sweep(group,'Door pedestal',rows.map(row=>row.map((p,i)=>[
      new V(...p),Math.cos(i*Math.PI/12)>.26?0x202529:0x111418
    ])))
  }
  const {crown}=rearOpening(car)
  const lines=side?[
    // x from door centreline, y above sill, z from mirror, fore-aft and
    // vertical half extents of the stalk's elliptic cross-section.
    [-.161,-.005,-.116,.076,.012,0x0c0f13],
    [-.142,.009,-.109,.082,.020,0x191d20],
    [-.126,.010,-.105,.081,.021,0x292c31],
    [-.122,.013,-.104,.072,.019,0x08090b],
    [-.113,.017,-.101,.065,.018,0x1a1f24],
    [-.091,.021,-.094,.044,.016,0x31363c],
    [-.072,.032,-.085,.033,.015,0x1f252a],
    [-.054,.041,-.074,.030,.017,0x191c22],
    [-.043,.045,-.071,.033,.019,0x080a0c],
    [-.042,.046,-.070,.033,.019,0x4b535a],
    [-.039,.047,-.069,.033,.019,0x111418],
    [-.013,.057,-.065,.038,.021,0x15181c],
    [ .012,.064,-.062,.036,.019,0x0f1014]
  ]:[
    // Height above mirror, horizontal offset from mirror, width and depth.
    [crown-g.center.y+.007,-.051*l-g.center.z,.094,.065,0x111418],
    [crown-g.center.y-.010,-.051*l-g.center.z,.092,.064,0x292c31],
    [crown-g.center.y-.016,-.051*l-g.center.z,.086,.060,0x0b0e10],
    [crown-g.center.y-.025,-.054*l-g.center.z,.062,.044,0x131619],
    [crown-g.center.y-.026,-.054*l-g.center.z,.018,.016,0x090c0d],
    [.069,.062,.012,.013,0x35393e],
    [.061,.025,.011,.012,0x202429],
    [.054,-.014,.011,.012,0x292d31],
    [.041,-.035,.012,.011,0x1b2026],
    [.022,-.038,.014,.012,0x131517],
    [.002,-.024,.015,.016,0x0b0d0e]
  ]
  if(car.id==='sealdmi'&&!side){
    // The wedge-shaped camera cover follows the upper glass. Its narrow
    // foot stays on the laminate as the ball joint is adjusted.
    for(const [i,[down,x,r,clearance]] of [
      [.03,.084,.032,0],[.044,.086,.042,0],[.068,.077,.037,0],
      [.076,.057,.03,.002],[.078,.017,.011,.024]
    ].entries()){
      const y=crown-down
      lines[i]=[y-g.center.y,windscreenDepth(car,0,y)+r+clearance-g.center.z,x,r,lines[i][4]]
    }
    lines[5][1]=.004
    lines[6][1]=-.018
    lines[7][1]=-.028
  }else if(highway&&!side){
    // Compact base recessed into the header, with a narrower swivel arm.
    // The first five sections belong to the roof, not the moving carrier.
    for(const row of lines.slice(0,5)){
      row[2]*=.537;row[3]*=.76
      row[1]-=.035
    }
    lines[5][1]=.054
    lines[6][1]=.014
    lines[7][1]=-.021
  }
  return sweep(group,side?'Door pedestal':'Roof console and swivel',lines.map(row=>
    Array.from({length:24},(_,i)=>{
      const a=i*Math.PI/12,x=Math.cos(a),y=Math.sin(a)
      if(side){
        const [u,v,z,rx,ry,c]=row
        // Keep the last two cross sections within the fixed housing depth.
        // The inboard sections run inside the door and taper to the pillar.
        const depth=z+.78*rx*x-.044
        const rise=car.id==='sealdmi'?.03*h*Math.min(1,(u+.161)/.103):0
        return [new V(side*(w/2+u+.08*(v+.005)+Math.max(0,-u-.04)*.42),.62*h+v+ry*y-.014+rise,
          g.center.z+(u>=-.013?Math.max(depth,-housingFront):depth)),c]
      }
      const [u,z,rx,ry,c]=row
      return [new V(rx*x,u+g.center.y,z+g.center.z+ry*y),c]
    })
  ))
}
const sag=(r,x,y)=>r?Math.sqrt(r*r-x*x-y*y)-r:0
function contour(g,gap,z,r,c){
  return perimeter.map(([a,b])=>{
    const x=(g.w/2+gap)*a,y=(g.h/2+gap)*b
    return [new V(x,y,z+sag(r,x,y)),c]
  })
}
function rim(group,g,side){
  const profile=[
    [0,-.0004,0x06090b],[.0006,-.0001,0x62696c],[.001,0,0xa0a6aa],
    [.0015,.0001,0x272b30],[.002,.0001,0x0a0b0e],[.003,.0004,0x080a0d],
    [.0035,.0008,0x272c33],[.0045,.001,0x30353a],[.006,.0008,0x0e1114],
    [.007,-.0005,0x14171a],[.0075,-.003,0x1c2025]
  ]
  if(!side)profile.push([.0075,-.015,0x191b1f],[.005,-.019,0x0b0e10],
    [-.002,-.022,0x13161b],[-.012,-.024,0x111417])
  // The side carrier rotates. Its fourth-order aperture has maximum radius
  // (a^4+b^4)^.25 with a,b the half extents. Including 9 mm of depth for
  // the backing and spherical sag leaves it inside the 101.5 mm reach.
  const lines=profile.map(([gap,z,c])=>contour(g,side?gap*carrierRim/.0075:gap,z,0,c))
  if(!side)lines.push(perimeter.map(()=>[new V(0,0,-.025),0x13161b]))
  return sweep(group,'Glass edge and carrier',lines)
}

// Rear shell is fixed in the car frame. A dark articulated seal behind the
// glass closes the gap as the two electric adjusters change the plate angle.
function shell(group,g,car,side){
  const shape=[
    [.094,.064,.042,0x1b1e20],[.096,.066,.044,0x373a3f],
    [.097,.067,.047,0x171a1d],[.097,.067,.054,0x0b0c0e],
    [.096,.066,.055,0x08090a],[.096,.066,.057,car.color],
    [.094,.065,.061,car.color],[.087,.061,.071,car.color],
    [.073,.053,.084,car.color],[.050,.038,.093,car.color],
    [.024,.019,.097,car.color],[0,0,.098,car.color]
  ]
  const rings=shape.map(([w,h,depth,c])=>perimeter.map(([a,b])=>{
    // Taper the inboard half towards the door. On the passenger side
    // the eye sees the flank of the fixed shell at a particularly low angle.
    const inner=.5*(1-side*a)
    const p=new V((a+side*.46*inner)*w,b*h*(1-.12*inner),0)
    p.z=Math.max(-housingFront,(-depth*.87-p.x*g.n.x-p.y*g.n.y)/g.n.z)
    return [p,b<-.25?0x171a1d:c??0x151719]
  }))
  sweep(group,'Painted fixed housing',rings)
  return sweep(group,'Weather seal',[rings[0],rings[0]])
}

function bend(mesh,r){
  const xyz=mesh.geometry.attributes.position
  for(let j=0;j<xyz.count;j++){
    xyz.setZ(j,sag(r,xyz.getX(j),xyz.getY(j)))
  }
  xyz.needsUpdate=true
  mesh.geometry.computeBoundingSphere()
}

export function makeMirrors(car,feeds,highway=false){
  const group=new T.Group(),glasses=[]
  group.name='Driver mirrors'
  const mounts=[0,1,2].map(i=>{
    const side=i-1,g=mirrorGeometry(identity,car,neutral,i)
    const mount=new T.Group(),carrier=new T.Group()
    mount.position.copy(g.center)
    group.add(mount);mount.add(carrier)
    const support=stem(group,car,g,side,highway)
    // The centre mirror slides on its swivel. Keep the ceiling fitting
    // anchored and translate only the joint that meets the carrier.
    const arm=side?null:support.geometry.attributes.position
    const rest=arm?.array.slice(),shift=new V()
    const glass=pane(g,feeds[i],side)
    glass.name=['Left mirror','Centre mirror','Right mirror'][i]
    glass.userData.mirror=i
    glass.userData.edgeCount=perimeter.length
    carrier.add(glass);glasses.push(glass)
    const bezel=rim(carrier,g,side),seal=side&&shell(mount,g,car,side)
    const orientation=new T.Matrix4(),q=new T.Quaternion()
    let lastRadius
    return cfg=>{
      const k=mirrorGeometry(identity,car,cfg,i)
      const r=k.radius
      shift.subVectors(k.center,g.center)
      q.setFromRotationMatrix(orientation.makeBasis(k.right,k.up,k.n))
      if(r===lastRadius&&q.equals(carrier.quaternion)&&shift.equals(carrier.position))return
      if(arm&&!shift.equals(carrier.position)){
        for(let j=24*5;j<arm.count;j++){
          arm.setXYZ(j,rest[3*j]+shift.x,rest[3*j+1]+shift.y,rest[3*j+2]+shift.z)
        }
        arm.needsUpdate=true
        support.geometry.computeVertexNormals()
        support.geometry.computeBoundingSphere()
      }
      carrier.position.copy(shift)
      carrier.quaternion.copy(q)
      if(!side){lastRadius=0;return}
      if(lastRadius!==r){
        bend(glass,r)
        const xyz=bezel.geometry.attributes.position
        for(let j=0;j<xyz.count;j++){
          const x=xyz.getX(j),y=xyz.getY(j)
          xyz.setZ(j,xyz.getZ(j)-sag(lastRadius,x,y)+sag(r,x,y))
        }
        xyz.needsUpdate=true
        bezel.geometry.computeVertexNormals()
        bezel.geometry.computeBoundingSphere()
        lastRadius=r
      }
      const n=perimeter.length,v=new V()
      const edge=bezel.geometry.attributes.position,ring=seal.geometry.attributes.position
      for(let j=0;j<n;j++){
        v.fromBufferAttribute(edge,edge.count-n+j).applyQuaternion(q).add(shift)
        ring.setXYZ(j,v.x,v.y,v.z)
      }
      ring.needsUpdate=true
      seal.geometry.computeVertexNormals()
      seal.geometry.computeBoundingSphere()
    }
  })
  function update(cfg){
    for(const move of mounts)move(cfg)
    for(const glass of glasses)glass.material.uniforms.mirrorWet.value=cfg.mirrorWet||0
  }
  update(neutral)
  return {group,glasses,update}
}
