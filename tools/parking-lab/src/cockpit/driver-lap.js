// Local metres, +Z aft. Seats and pedals stay on the cockpit pass.
import * as T from 'three'
import {worldLight} from '../rendering/world-light.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const tau=2*Math.PI
function material(){
  return new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    uniforms:{outdoor:worldLight.outdoorEnv},
    vertexShader:`
      varying vec3 albedo,point,N;
      void main(){
        albedo=color;point=position;N=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float outdoor;
      varying vec3 albedo,point,N;
      float grain(vec3 p){
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z)-.5;
      }
      void main(){
        vec3 n=normalize(N);
        if(!gl_FrontFacing)n=-n;
        float light=.26+.50*max(n.y,0.)+.48*max(dot(n,vec3(-.85,.4,.35)),0.);
        vec3 c=albedo*light;
        c*=1.+grain(floor(point*620.))*.11;
        gl_FragColor=vec4(c*mix(1.,1.3,outdoor),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Make a fixed indexed mesh for each part. Only the transforms move.
function batch(){
  const xyz=[],tint=[],indices=[]
  const color=new T.Color()
  function loft(n,rows,vertex){
    const start=xyz.length/3
    for(let i=0;i<rows.length;i++)for(let j=0;j<=n;j++){
      const u=j/n
      const [x,y,z,hex,k=1]=vertex(rows[i],Math.cos(u*tau),Math.sin(u*tau),i)
      xyz.push(x,y,z)
      color.setHex(hex)
      tint.push(color.r*k,color.g*k,color.b*k)
      if(i&&j){
        const d=start+i*(n+1)+j,a=d-n-2
        indices.push(a,a+1,d,a,d,d-1)
      }
    }
  }
  // Rounded rectangular sections in the horizontal plane. Inclination
  // lifts the front of the footrest and pedal plates towards the fire wall.
  function pad(x,y,z,w,l,depth,hex,tilt=0,edge=hex){
    const c=Math.cos(tilt),s=Math.sin(tilt),r=Math.min(.009,depth*.4,w*.12,l*.12)
    const round=t=>Math.sign(t)*Math.abs(t)**.35
    loft(24,[[-depth,0,edge,.4],[-r,0,edge,.8],[-r*.24,r*.25,edge,1],[0,r,hex,1],[0,r*1.7,hex,.94],[0,Math.max(w,l),hex,.84]],
      ([h,d,col,k],a,b)=>{
        const dz=round(b)*Math.max(0,l/2-d)
        return [x+round(a)*Math.max(0,w/2-d),y+c*h-s*dz,z+c*dz+s*h,col,k]
      })
  }
  function geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return {pad,geometry}
}

function buildWell(zToe,span){
  const {pad,geometry}=batch()
  const length=-zToe+.12
  pad(0,.119,zToe/2,span*2+.018,length+.06,.018,0x17191d)
  pad(0,.125,zToe/2,span*2,length,.007,0x24272b,0,0x383b3e)
  // Reinforced heel area and transverse carpet ribs.
  pad(0,.128,zToe+.18,span*1.68,.245,.004,0x1a1d20)
  for(let i=0;i<19;i++)pad(0,.13,zToe+.079+i*.011,span*1.55,.004,.0025,0x303336)
  for(const s of [-1,1])pad(s*(span-.016),.129,zToe/2+.01,.004,length-.074,.004,0x414348)
  pad(0,.184,zToe-.024,span*2,.198,.03,0x191b1f,.98)
  return geometry()
}

function buildSeat(span){
  const {pad,geometry}=batch()
  const w=Math.min(.49,span*1.87)
  pad(0,-.014,0,w,.502,.134,0x292e34,.08,0x1e2226)
  pad(0,0,0,w*.78,.493,.052,0x252a30,.08,0x16191d)
  for(const s of [-1,1]){
    pad(s*w*.425,.026,0,w*.16,.48,.092,0x393d42,.08,0x1e2227)
    pad(s*w*.385,.026,0,.002,.428,.003,0x726d64,.08)
  }
  return geometry()
}

export function makeDriverLap(car){
  const group=new T.Group()
  group.name='Driver footwell'
  group.position.x=-.21*car.w
  const span=Math.min(.292,.21*car.w-.127)
  const scale=clamp(span/.256,.57,1)
  const zToe=Math.max(-.699,-.192*car.l+.297)
  const mat=material()
  function part(geometry,name){
    const mesh=new T.Mesh(geometry,mat)
    mesh.name=name;group.add(mesh)
    return mesh
  }
  part(buildWell(zToe,span),'Driver mat')
  const seat=part(buildSeat(span),'Driver cushion')
  function pedal(x,y,z,w,l,name){
    const {pad,geometry}=batch()
    const rest=name==='Footrest'
    pad(0,0,0,w,l,.021,rest?0x282b30:0x596064,0,0x22262a)
    if(rest){
      for(let i=-2;i<=2;i++)pad(i*w/6,.0035,0,.007,l-.012,.004,0x494d52)
    }else{
      const ribs=Math.round(l/.015)
      for(let i=0;i<ribs;i++)pad(0,.0035,(i-(ribs-1)/2)*.014,w-.01,.008,.004,0x202326)
      // Suspended pedal arm tucked into the toe board.
      pad(0,-.024,-.067,w*.31,.154,.020,0x282c32)
    }
    const obj=part(geometry(),name)
    obj.position.set(x,y,z)
    obj.rotation.x=.92
    return obj
  }
  pedal(-.171*scale,.21,zToe+.035,.087*scale,.177,'Footrest')
  const brake=pedal(.003,.254,zToe+.018,.105*scale,.074,'Brake pedal')
  const gas=pedal(.128*scale,.225,zToe,.052*scale,.138,'Accelerator pedal')
  if(car.id==='sealdmi'){brake.userData.cockpitControl='brake';gas.userData.cockpitControl='gas'}
  let last
  function update(s,cfg){
    const seatZ=(cfg.seat??0)/100,seatY=(cfg.height??0)/100
    const travel=x=>x===true?1:Number.isFinite(x)?clamp(x,0,1):0
    const pose=cfg.occupant?.show&&cfg.occupant.pose
    // Only the drawn plate follows the shoe's short flight. The motor
    // always receives the user's original, immediate brake demand.
    const brakeTravel=pose?pose.brake*T.MathUtils.smoothstep(pose.foot,.957,1):travel(s.braking)
    const gasTravel=pose?pose.gas*(1-T.MathUtils.smoothstep(pose.foot,0,.13)):brakeTravel?0:travel(s.gas)
    const key=[seatZ,seatY,brakeTravel,gasTravel].join('/')
    if(last===key)return
    last=key
    seat.position.set(0,clamp(.61*car.h-.546+seatY,.230,.61*car.h-.375),-.113-seatZ)
    brake.position.z=zToe+.018-.024*brakeTravel
    gas.position.z=zToe-.018*gasTravel
  }
  return {group,update}
}
