// Local metres, +Z aft. Keep the lower cabin on the cockpit pass only.
// The heel rests on the mat, the toe follows its pedal, the knee and hip
// follow the seat. The lateral control is upper-body lean, not seat travel.
import * as T from 'three'
import {worldLight} from '../rendering/world-light.js'

const mix=(a,b,t)=>a+(b-a)*t
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const tau=2*Math.PI
function material(){
  return new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    uniforms:{outdoor:worldLight.outdoorEnv},
    vertexShader:`
      attribute float fabric;
      varying vec3 albedo,point,N;
      varying vec2 cloth;
      varying float textile;
      void main(){
        albedo=color;point=position;N=normal;cloth=uv;textile=fabric;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float outdoor;
      varying vec3 albedo,point,N;
      varying vec2 cloth;
      varying float textile;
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
        if(textile>1.5){
          float welt=smoothstep(.21,.26,cloth.y);
          float rib=cloth.x*740.;
          c*=.85+.18*sin(rib)*(1.-smoothstep(1.,4.,fwidth(rib)))+.34*grain(floor(point*640.));
          c*=mix(.8,1.,welt);
        }else if(textile>.5){
          // Woven twill, two lines of topstitch, soft abrasion over the knee.
          float f=cloth.x*1256.6+cloth.y*1963.;
          float stitch=abs(cloth.x-(point.x>0.?.412:.088));
          float aa=max(.001,fwidth(cloth.x));
          float thread=1.-smoothstep(.001,.003+aa,abs(stitch-.008));
          thread*=.7+.3*sin(1256.*cloth.y);
          float seam=1.-smoothstep(.003,.022+aa,stitch);
          c*=1.+grain(floor(point*860.))*.48+sin(f)*.20*(1.-smoothstep(.9,3.5,fwidth(f)));
          c*=1.+.19*grain(floor(point*290.));
          float side=sign(point.x);
          float pleat=cloth.y+.05*side*sin(cloth.x*6.28)+.016*sin(13.*cloth.x+cloth.y*7.)+.01*side;
          float folds=pow(.5+.5*sin(133.*pleat+2.*sin(53.*pleat)),5.);
          c*=1.-.42*folds*(1.-smoothstep(.29,.43,cloth.y));
          c*=.45+.55*smoothstep(.012,.13,abs(point.x));
          c*=1.-.66*seam+1.04*thread;
          c+=vec3(.002,.002,.003)*pow(1.-abs(n.y),3.);
        }else c*=1.+grain(floor(point*620.))*.11;
        gl_FragColor=vec4(c*mix(1.,1.3,outdoor),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// One indexed batch per moving part. Loft cross sections with a common
// perimeter so a cuff, a bent knee and a shoe can share continuous normals.
function batch(){
  const xyz=[],tint=[],uv=[],textile=[],indices=[]
  const color=new T.Color()
  function loft(n,rows,vertex,cloth=false){
    const start=xyz.length/3
    for(let i=0;i<rows.length;i++)for(let j=0;j<=n;j++){
      const u=j/n
      const [x,y,z,hex,k=1,v=0]=vertex(rows[i],Math.cos(u*tau),Math.sin(u*tau),i)
      xyz.push(x,y,z);uv.push(u,v);textile.push(+cloth)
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
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('fabric',new T.Float32BufferAttribute(textile,1))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return {loft,pad,geometry}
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

// At the lower edge of a portrait view the camera can look almost straight
// down. Continue the thighs into the lap and the hem of the driver's knit.
function buildWaist(scale){
  const {loft,geometry}=batch()
  const rows=[
    [-.056,.137,.076,.4],[-.037,.168,.117,.5],[0,.173,.14,.6],
    [.041,.174,.145,.73],[.055,.173,.146,.65],[.06,.17,.144,.49],
    [.064,.176,.151,1],[.076,.179,.155,.93],[.089,.178,.152,1],
    [.104,.172,.142,.86],[.119,.173,.147,.99],[.132,.18,.151,1.1],
    [.149,.176,.144,1],[.17,.173,.14,.88],[.195,.174,.139,.98],
    [.243,.18,.133,1],[.304,.184,.128,1],[.37,.185,.12,1],
    [.414,.19,.108,.87],[.451,.178,.083,.78],[.468,.125,.052,.6],[.47,0,0,.47]
  ]
  loft(64,rows,([y,w,r,light],a,b)=>{
    const crease=.004*Math.sin(8*a+y*37)+.003*Math.sin(19*a-y*15)
    const lift=crease+.016*(1-a*a)
    const hem=y>=.064
    return [a*w*scale,y+lift,b*(r+crease)+y*.109-.022,
      hem?0x35383b:0x344053,light*(.77-.28*b),y]
  },2)
  return geometry()
}

function buildLegs(hip,knee,foot,scale){
  const {loft,geometry}=batch()
  for(const side of [-1,1]){
    const shoe=side<0?foot.left:foot.right
    const x0=side*.096*scale,x1=side*(side<0?.143:.129)*scale+(side>0?(shoe.x-.13*scale)*.22:0)
    const z1=knee.z+(side<0?-.012:.009)
    const ankle={x:mix(side*.129*scale,shoe.x,.55),y:.212,z:shoe.z+.145}
    // Rubber outsole, curved welt and a soft dark leather upper.
    const shoeShape=[
      [-.065,.01,.012],[-.050,.038,.038],[-.025,.043,.045],[.021,.046,.058],
      [.054,.047,.060],[.099,.049,.049],[.143,.050,.038],[.172,.047,.032],
      [.188,.034,.022],[.196,.006,.004],[.196,0,0]
    ]
    loft(28,shoeShape,([t,w,h],a,b)=>{
      const k=clamp((t+.042)/.233,0,1)
      const y=.168+k*(shoe.y-.136)
      const py=Math.max(.13,y+h*b)
      // The outsole cannot cross the rotated pedal face or the heel mat.
      const stop=shoe.z+(.0035-(py-shoe.y)*Math.cos(.92))/Math.sin(.92)
      const pz=Math.max(stop,ankle.z+.018-t*.866+h*b*.42)
      return [mix(ankle.x,shoe.x,k)+w*a,py,pz,
        b<-.43?0x45494c:0x25282c,.86+.3*b]
    })
    const rows=[]
    // Upper leg. Keep folds irregular across the knee instead of using
    // identical rings on both sides.
    for(let j=0;j<=50;j++){
      const t=j/50
      rows.push([mix(x0,x1,t),mix(hip.y,knee.y,t),mix(hip.z,z1,t),
        scale*(.089-.025*t+.005*Math.sin(Math.PI*t)),.081-.021*t,0,.52+.58*t,.4*t])
    }
    for(let j=1;j<=12;j++){
      const t=j/12
      rows.push([x1,knee.y,z1,.064*scale,.06,t*1.31,.96-.22*t,.4+.079*t])
    }
    for(let j=1;j<=20;j++){
      const t=j/20
      rows.push([mix(x1,ankle.x,t),mix(knee.y,ankle.y,t),mix(z1,ankle.z,t),
        scale*(.064-.021*t),.060-.018*t,1.31,.74-.37*t,.479+.32*t])
    }
    loft(40,rows,([x,y,z,w,r,phi,light,v],a,b)=>{
      const t=v+.015*side
      const crease=Math.max(0,1-Math.abs(v-.265)/.15)
      const wrinkles=(.028+.036*crease)*Math.sin(t*84+a*3*side)+.026*Math.cos(t*125+a*5+b*2)
      const fold=1+wrinkles+.025*Math.sin(t*32+a*4+b*7)
      const h=b*r*fold
      return [x+a*w*fold,y+h*Math.cos(phi),z-h*Math.sin(phi),
        0x3f4c60,light*(.50+.50*b+3.3*wrinkles),v]
    },true)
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
  const legs=part(new T.BufferGeometry(),'Driver legs')
  const waist=part(buildWaist(scale),'Driver waist')
  waist.matrixAutoUpdate=false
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
  const rest=pedal(-.171*scale,.21,zToe+.035,.087*scale,.177,'Footrest')
  const brake=pedal(.003,.254,zToe+.018,.105*scale,.074,'Brake pedal')
  const gas=pedal(.128*scale,.225,zToe,.052*scale,.138,'Accelerator pedal')
  let last
  function update(s,cfg){
    const seatZ=(cfg.seat??0)/100,seatY=(cfg.height??0)/100
    const hip={y:clamp(.61*car.h-.546+seatY,.230,.61*car.h-.375)+.07,z:.054-seatZ}
    // The belt line stays anchored to the cushion while the driver leans.
    const rise=clamp((car.eye+seatY-.188-hip.y)/.45,.6,1.12)
    waist.matrix.set(1,(cfg.side??0)/150/.45,0,0, 0,rise,0,hip.y, 0,0,1,hip.z, 0,0,0,1)
    waist.matrixWorldNeedsUpdate=true
    const active=s.braking?'brake':s.gas?'gas':'rest'
    const key=[seatZ,seatY,active,cfg.legs].join('/')
    if(last===key)return
    last=key
    seat.position.set(0,hip.y-.07,-.113-seatZ)
    brake.position.z=zToe+.018-(active==='brake'?.024:0)
    gas.position.z=zToe-(active==='gas'?.018:0)
    waist.visible=legs.visible=cfg.legs!==false
    if(!legs.visible)return
    const knee={y:.61*car.h-.404+seatY*.26,z:Math.max(zToe+.186,-.402-seatZ*.54)}
    const foot={left:rest.position,right:(active==='brake'?brake:gas).position}
    legs.geometry.dispose()
    legs.geometry=buildLegs(hip,knee,foot,scale)
  }
  return {group,update}
}
