import {crown,gateHumps,hump,rampDrains} from './road-features.js'
import {rampLintel} from './valley.js'
import {rampLamps} from './ramp-light.js'
import {cell} from '../city/geom.js'

const dark=0x464740,amber=0xe7ae3c
export const rampConcrete=0xb0afaa
// The exposed side wall has a single descending cap. Interpolate both
// endpoints of each section, including at the mouth of the covered ramp.
export function retainingWall(b,r,s,t,side){
  const point=(d,x,y)=>{
    const p=r.pose(d,side*x)
    return [p.x,p.y+y,p.z]
  }
  // The top-down view hides the canopy. Keep lane paint and inlets with
  // the road slice instead, so those references remain on the ground.
  if(s===14||s===33||s===55)rampArrow(b,r,s,side)
  for(const [start,lo,hi] of rampDrains)if(s===start){
    for(let i=0;i<6;i++){
      const a=i*.593,c=(i+1)*.593
      b.quad('grate',point(lo,a,.014),point(lo,c,.014),point(hi,c,.014),point(hi,a,.014),s===0?0xffffff:0xe0ddd2)
    }
  }
  const band=(id,x,h,H,col,scale=3)=>{
    const y=(f,d)=>typeof f==='function'?f(d):f
    const a=y(h,s),c=y(h,t),u=y(H,s),v=y(H,t)
    b.quad(id,point(s,x,a),point(t,x,c),point(t,x,v),point(s,x,u),col,
      [s/scale,a/scale,t/scale,c/scale,t/scale,v/scale,s/scale,u/scale])
  }
  const top=(id,x,w,h,c)=>{
    const a=typeof h==='function'?h(s):h,z=typeof h==='function'?h(t):h
    b.quad(id,point(s,x,a),point(s,x+w,a),point(t,x+w,z),point(t,x,z),c,
      [x/4,s/4,(x+w)/4,s/4,(x+w)/4,t/4,x/4,t/4])
  }
  if(s>=67){
    band('stone',3.7,-.02,.122,0x8c847b)
    top('pavers',3.7,12.5,.12,0xece9e3)
    top('stone',3.7,.21,.124,0xb9b8b0)
    top('pave',4, .13,.124,0x5f5a51)
    return
  }
  const cap=d=>d<42?3.59:.122+3.468*(67-d)/25
  band('pave',3.7,-.06,cap,0xe4dfd0)
  band('pave',4.07,-.46,cap,0x9d988e)
  band('stone',3.663,d=>cap(d)-.119,cap,0x686864)
  top('pave',3.66,.45,cap,0xc2b9a9)
  if(s>60){
    const a=point(s,4.07,0),d=point(t,4.07,0),e=point(s,12.47,0),f=point(t,12.47,0)
    a[1]=d[1]=e[1]=f[1]=.12
    b.quad('pave',a,e,f,d,0xbcb7ad,[1,s/4,3,s/4,3,t/4,1,t/4])
  }
  if(s>=42){
    const edge=(d,x)=>{const p=point(d,x,0);p[1]=.01;return p}
    b.quad('pave',edge(s,4.07),edge(s,18),edge(t,18),edge(t,4.07),0x8a9775)
    if(!(s%4)&&s<62){
      const p=r.pose(s,side*4.64)
      b.cuboid({...p,y:.28},.92,.56,3.9,0x676e4e,'pave')
      const a=point(s-2,4.43,0),v=point(s+2,4.43,0)
      a[1]=v[1]=.23
      b.quad('blockLeaf',a,v,[v[0],1.29,v[2]],[a[0],1.29,a[2]],0xbabf96,[.503,.252,.747,.252,.747,.497,.503,.497])
    }
  }
  if(s>=66)return
  band('rubber',3.598,0,.14,dark)
  top('rubber',3.598,.1,.14,0xaaa295)
  band('enamel',3.682,.14,.198,amber)
  if(s<59){
    band('enamel',3.682,.205,.56,0x364949)
    band('enamel',3.684,.56,.825,0x157664)
    band('enamel',3.684,.884,.92,0x287668)
    if(s%7===2||s%11===3){
      // Broken rubbing marks follow the tyre-side strip, above the kerb.
      const p=(d,h)=>point(s+d,3.678,h)
      for(let i=0;i<3;i++){
        const y=.29+.033*i+.057*Math.sin(s*.94)
        const a=.1+i*.13,z=.94-i*.07
        b.quad('rubber',p(a,y),p(z,y+.023),p(z,y+.026),p(a+.21,y+.012),i===1?0x212625:0x32332e)
      }
    }
    if(s%3===1){
      const q=(d,y)=>point(d,3.671,y)
      b.quad('enamel',q(s,.195),q(s+.22,.195),q(s+.434,.554),q(s+.214,.554),amber)
      b.quad('foil',q(s+.35,.649),q(s+.63,.649),q(s+.63,.762),q(s+.35,.762),0xffde8a)
    }
    if(s<42){
      // Back of the cable tray meets the wall. Its lip casts a narrow
      // shadow above the pipe even when dynamic shadows are disabled.
      band('metal',3.642,2.895,2.963,0x768282)
      top('metal',3.642,.058,2.895,0x4b5153)
      if(s%6===0){
        const p=r.pose(s+.18,side*3.62)
        b.cuboid({...p,y:p.y+2.758},.155,.26,.048,0x4e5657,'metal')
      }
    }
  }
  if(s%4===0&&s<56){
    const q=(d,y)=>point(d,3.679,y)
    b.quad('solid',q(s,.94),q(s+.018,.94),q(s+.018,cap(s)-.13),q(s,cap(s)-.13),0x8c8981)
    // Shadows in the tie recesses of each cast lift. Stop at the sloping cap.
    for(const h of [1.28,2.22])if(h+.2<cap(s+.32)){
      const x=s+.26
      b.quad('stone',q(x-.028,h),q(x,h-.028),q(x+.028,h),q(x,h+.028),0x74726d)
    }
  }
}

// The service runs turn back into the wall before the open-air section.
// Cross sections are perpendicular to the pipe in plan. Sample the grade
// at two-metre intervals between the return elbows.
function wallPipe(b,r,side){
  const ring=(d,z,turn,radius)=>{
    const p=r.pose(d,z*side)
    return Array.from({length:8},(_,i)=>{
      const t=(i+.5)*Math.PI/4,x=radius*Math.cos(t)
      return [p.x-x*Math.sin(turn),p.y+2.738+radius*Math.sin(t),p.z+side*x*Math.cos(turn)]
    })
  }
  function join(a,c,tint){
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      b.quad('metal',a[i],c[i],c[j],a[j],tint)
    }
  }
  const path=[[.18,3.725,-Math.PI/2],[.18,3.603,-Math.PI/2],[.226,3.49,-Math.PI/4]]
  for(let d=.34;d<41;d+=2)path.push([d,3.443,0])
  path.push([41.4,3.443,0],[41.514,3.49,Math.PI/4],[41.56,3.603,Math.PI/2],[41.56,3.725,Math.PI/2])
  let last
  for(const [d,z,angle] of path){
    const row=ring(d,z,angle,.066)
    if(last)join(last,row,side>0?0xb74132:0x9a9e97)
    last=row
  }
  for(let d=4;d<42;d+=6){
    const p=r.pose(d,side*3.55)
    b.cuboid({...p,y:p.y+2.656},.31,.035,.062,0x485456,'metal')
    join(ring(d-.044,3.443,0,.08),ring(d+.044,3.443,0,.08),0x697578)
  }
}

// Short trapezoids follow the grade break at each metre. The arrows sit
// over the anti-slip grooves without touching either painted edge.
function rampArrow(b,r,d,side){
  const at=(s,x)=>{
    const p=r.pose(d+s*side,side*(1.8+x))
    return [p.x,p.y+.012,p.z]
  }
  for(const [a,c,w,W] of [[-2,-1,.095,.095],[-1,0,.095,.095],[0,1,.463,.017]]){
    b.quad('paint',at(a,-w),at(a,w),at(c,W),at(c,-W),0xe6e3d7)
  }
}

export function rampEquipment(b,r){
  const pos=(s,z,h)=>{
    const p=r.pose(s,z)
    return {...p,y:p.y+h}
  }
  const part=(s,z,y,w,h,l,c,id)=>b.cuboid(pos(s,z,y),w,h,l,c,id)
  const {stations,lanes,lip,drop,halfLength}=rampLamps
  for(const d of stations){
    for(const z of lanes){
      part(d,z,lip+.072,1.87,.144,.272,0x656865,'metal')
      // The housing is level even on the 12% grade. Both diffusers sit
      // below its lip; sampling the slope separately would bury one lamp.
      const p=pos(d,z,lip)
      for(const offset of [-.065,.065]){
        const lamp=(x,z,h)=>[p.x+offset+x,p.y+h,p.z+z]
        const face=(x,h,X,H,tint)=>b.quad('lamps',lamp(x,-halfLength,h),lamp(x,halfLength,h),
          lamp(X,halfLength,H),lamp(X,-halfLength,H),tint)
        face(-.045,0,-.033,-drop,0xd9dacf)
        face(-.033,-drop,.033,-drop,0xfff9eb)
        face(.033,-drop,.045,0,0xd9dacf)
      }
    }
    for(const z of [-3.33,3.33])part(d,z,3.17,.424,.37,.279,rampConcrete,'pave')
  }
  part(rampLintel.s,0,rampLintel.y,8.2,rampLintel.height,rampLintel.depth,0x9b9b8f,'pave')
  // Both panels are recessed into the lintel, centred over the divider.
  // The two faces read the same local destinations as the lower entrance.
  part(42,0,2.964,1.93,1.014,.508,0x515d5b,'metal')
  for(const side of [-1,1]){
    const face=pos(42,0,2.964)
    face.x+=side*.259
    face.yaw=-side*Math.PI/2
    b.plane('signs',face,1.83,.915,0xffffff,0,cell(side>0?1:0,4,10,.003))
    wallPipe(b,r,side)
    part(42,side*3.9,1.77,.398,3.68,.49,0xada699,'pave')
    // The protection wraps the exposed corner, including the side seen
    // from inside the ramp. Slanted reflective bands share the same pitch.
    part(42.07,side*3.875,1.14,.398,2.23,.444,dark,'rubber')
    for(let i=0;i<6;i++){
      const q=(d,x,y)=>{const p=pos(42.07,side*x,.125+i*.34+y);return [p.x+d,p.y,p.z]}
      b.quad('foil',q(.225,3.676,0),q(.225,4.074,.195),q(.225,4.074,.353),q(.225,3.676,.158),amber)
      b.quad('foil',q(.225,3.674,0),q(-.222,3.674,.195),q(-.222,3.674,.353),q(.225,3.674,.158),amber)
    }
  }
}

// Bolt-down modules have a rounded approach, tapered shoulder pieces and
// countersunk fixings. Use the actual tyre profile for each transverse rib.
export function speedHumps(b,r,a,z){
  for(const {s,x} of gateHumps){
    if(s<a||s>=z)continue
    const unit=hump.width/11
    function point(u,t,h=0){
      const p=r.pose(s+t*hump.length/2,x+u*unit)
      const lip=Math.min(1,Math.max(0,5.5-Math.abs(u)))
      return [p.x,p.y+.002+hump.height*crown(t)*lip+h,p.z]
    }
    for(let i=-5;i<=5;i++){
      const lo=i-.5,hi=i+.5,black=i%2!==0
      for(let j=-4;j<4;j++){
        const u=j/4,v=(j+1)/4
        b.quad('rubber',point(lo,u),point(hi,u),point(hi,v),point(lo,v),black?0x353536:0xd8a13a)
      }
      if(Math.abs(i)<5)for(const t of [-.42,.42]){
        b.quad('metal',point(i-.047,t-.05,.002),point(i+.047,t-.05,.002),
          point(i+.047,t+.05,.002),point(i-.047,t+.05,.002),0x4d4946)
      }
    }
  }
}
