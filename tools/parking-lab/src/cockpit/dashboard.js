import {makeMediaScreen} from './media-screen.js'
import {sealStalkRings} from './seal-stalk-rings.js'
import {drawBeamTelltale,drawRearFogTelltale} from './headlamp-telltale.js'
import * as T from 'three'
import {trafficDisplay} from '../scenes/highway/highway-monitor.js'
import {screenMount,screenPanes} from './monitor.js'
import {worldLight} from '../rendering/world-light.js'
import {displayCover} from './display-cover.js'
import {thumbControls} from './steering-detail.js'
import {wheelImage,wheelSkin} from '../controls/wheel-input.js'
import {litSignals,LEFT,RIGHT} from '../vehicles/turn-indicators.js'
import {blocked,drivingPace,movementText} from '../vehicles/drive-status.js'
import {dmiCluster,dmiFace,dmiStatus,dmiBands,dmiRoadPower} from '../vehicles/sealdmi-display.js'

export function gaugeText(s,cfg){
  if(s.highway)return s.highway.status
  const status=movementText(s)
  if(cfg.measure)return '测量中   ·   已驻停'
  if(cfg.quiz||!cfg.coach||cfg.unassisted)return status
  return '最近  '+Math.round(s.gap*100)+' cm     '+status
}

// Independent of the DOM so the visibility solver can use the exact same
// mount and opaque torus. The spokes are a separate alpha-tested layer.
export function columnY(car,cfg={}){
  // Maintain thigh clearance with the height-adjustable column. This is
  // a seat setting, independent of braking, steering or the current view.
  const height=cfg.height||0
  const raise=T.MathUtils.clamp((height+.48*(cfg.seat||0)-2)*.0032,0,.054)*T.MathUtils.clamp(height/4,0,1)
  return .61*car.h-.104+(car.id==='golf'?-.016:0)+raise
}
export function wheelMount(car,cfg){
  const {w,l}=car,mount=new T.Group()
  mount.position.set(-.21*w,columnY(car,cfg),Math.min(-.456,-.192*l+.30+.175))
  mount.rotation.x=-.297
  return mount
}
export const rotorAngle=wheel=>-wheel*Math.PI/180
const faceWidth=.366, cutoff=.43
const masks={}
const sport=car=>car?.id==='su7'
// Keep a single alpha channel, sampled at texel centres. The same cutout
// governs pointer picking and visibility. At a transparent gap a ray may
// still hit the physical rim, hub or shaft behind the cutout.
function readMask(img,car){
  const variant=wheelSkin(car)
  if(masks[variant])return
  const w=img.naturalWidth,h=img.naturalHeight
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.drawImage(img,0,0)
  const bytes=ctx.getImageData(0,0,w,h).data
  const alpha=new Uint8Array(w*h)
  for(let i=0;i<alpha.length;i++)alpha[i]=bytes[4*i+3]
  masks[variant]={w,h,alpha}
}
function opaqueUV(u,v,car){
  // No texture is available in the DOM-free mathematical tests.
  const mask=masks[wheelSkin(car)]
  if(!mask)return false
  const {w,h,alpha}=mask
  const x=Math.min(w-1,Math.max(0,u*w-.5)),y=Math.min(h-1,Math.max(0,(1-v)*h-.5))
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const k=i+j*w,l=Math.min(i+1,w-1)+j*w,m=j<h-1?w:0
  return (1-b)*((1-a)*alpha[k]+a*alpha[l])+b*((1-a)*alpha[k+m]+a*alpha[l+m])>=cutoff*255
}
// Cross sections (mm) of the sport wheel at 4.5° intervals from 12 to
// 6 o'clock. The palm swells and the short straight lower grip are part
// of the rim itself. Both the textured relief and the wrap on its back
// follow the same inner and outer radii.
const outer=[181,181,181,181,180,179,179,178,178,177,177,177,177,177,177,178,178,179,179,179,180,
  180,181,182,182,182,182,183,183,184,185,185,187,188,189,187,184,181,179,177,177]
const inner=[150,150,150,150,150,149,149,148,148,147,147,146,144,142,142,145,148,148,148,147,147,
  147,147,148,150,152,153,153,154,155,156,157,158,159,159,156,153,150,148,147,146]
function gripSection(x,y,table){
  const a=Math.atan2(Math.abs(x),y)*40/Math.PI,i=Math.min(39,Math.floor(a))
  return (table[i]+(table[i+1]-table[i])*(a-i))*.001
}
// Measured on the isolated DM-i wheel at the same 4.5 degree intervals.
// Continue under the four solid spoke joints. There is no circular hoop
// behind the flat lower grip, including while the wheel turns past 180°.
const dmiOuter=[179,179,179,179,179,178,178,178,177,177,176,176,176,176,176,176,177,178,178,178,179,
  179,180,181,181,182,183,183,184,185,185,186,187,187,186,183,179,176,173,172,171]
const dmiInner=[150,150,150,150,149,149,149,148,148,147,147,146,145,143,141,141,144,147,146,144,143,
  143,143,144,145,149,149,150,150,151,151,152,153,153,151,149,146,143,141,139,139]
function dmiBacking(g){
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y)
    const a=gripSection(x,y,dmiInner),b=gripSection(x,y,dmiOuter)
    const f=((a+b)*.5+(r-.163)*(b-a-.001)/.038)/r
    p.setXYZ(i,x*f,y*f,p.getZ(i)*.89)
  }
  g.computeVertexNormals()
}
function dmiRelief(x,y,band){
  const r=Math.hypot(x,y),a=gripSection(x,y,dmiInner),b=gripSection(x,y,dmiOuter)
  const arc=.0009+.016*Math.sqrt(Math.max(0,1-((2*r-a-b)/(b-a+.0015))**2))
  const u=(y+.012)/.069
  const pad=Math.pow(Math.abs(u)**4+(x/(.065+.011*u))**4,.25)
  const cushion=.015+.013*Math.max(0,1-pad*pad)+.0014*band(pad,.87,.934,.034)
  const rack=band(x,.061,.153,.011)*band(y,-.032,.017,.006)
  const rim=band(y+.15*(x-.105),-.037,.022,.004)*band(x,.062,.153,.008)
  const rollers=band(x,.100,.112,.0018)*Math.sqrt(Math.max(0,.006**2-(y+.004)**2))
  const keys=.005+.003*rim+.004*rack+rollers-.0015*band(y,-.014,-.01,.001)
  const z=T.MathUtils.lerp(cushion,keys,T.MathUtils.smoothstep(pad,.92,1.04))
  return T.MathUtils.lerp(z,arc,T.MathUtils.smoothstep(r,a-.009,a+.002))
}
const lowerGrip=x=>.0131*(1-T.MathUtils.smoothstep(Math.abs(x),.118,.168))
function raiseGrip(geometry){
  const p=geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y<-.077)p.setY(i,y+lowerGrip(p.getX(i))*Math.min(1,(-.077-y)/.050))
  }
  geometry.computeVertexNormals()
}
function gripBacking(geometry){
  const p=geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y)
    const a=gripSection(x,y,inner),b=gripSection(x,y,outer)
    const scale=((a+b)*.5+(r-.163)*(b-a-.001)/.038)/r
    p.setXYZ(i,x*scale,y*scale,p.getZ(i)*.89)
  }
  raiseGrip(geometry)
}
// Interpolate the texture on the triangle actually hit. The transition to
// the flat bottom of the rim can fall between two rows of the texture.
const weights=new T.Vector3()
export function opaqueSpoke(point,{a,b,c},car){
  if(!T.Triangle.getBarycoord(point,a,b,c,weights))return false
  const {x,y,z}=weights
  return opaqueUV(a.u*x+b.u*y+c.u*z,a.v*x+b.v*y+c.v*z,car)
}
// Thin screens sit only 0.4 mm above the bezel. Match the frame's CPU-combined
// model-view transform even kilometres from the origin, then rotate the eye
// vector back into world space for reflections without subtracting large floats.
const cockpitVertex=`
        vec4 eye=modelViewMatrix*vec4(position,1.);
        nw=normalize(mat3(modelMatrix)*normal);
        vw=-eye.xyz*mat3(viewMatrix);
        gl_Position=projectionMatrix*eye;`
const cockpitSun=`
        float key=cabinLight.x;
        #ifdef STREET_SUN
          if(key>.001)key*=streetSunAt(cameraPosition-vw,1.38);
        #endif
`
function wheelLeatherMat(color,rough=0.52,tinted=false){
  return new T.ShaderMaterial({
    vertexColors:tinted,
    uniforms:{
      base:{value:new T.Color(color)},
      rough:{value:rough},
      outdoorEnv:worldLight.outdoorEnv,
      sunDirW:worldLight.sunDirW,
      alleyShade:worldLight.alleyShade,cabinLight:worldLight.cabinLight,
    },
    vertexShader:`varying vec3 nw,vw,wp,pigment;
      void main(){
        pigment=${tinted?'color':'vec3(1.)'};
        wp=position;${cockpitVertex}
      }`,
    fragmentShader:`uniform vec3 base,sunDirW,cabinLight; uniform float rough,outdoorEnv,alleyShade;
      varying vec3 nw,vw,wp,pigment;
      float hash(vec3 p){ p=fract(p*vec3(.1031,.11369,.13787)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z)-.5; }
      void main(){
        vec3 N=normalize(nw), V=normalize(vw);
        N*=dot(N,V)<0.?-1.:1.;
        float grain=hash(floor(wp*650.))*.06;
        float ndv=clamp(dot(N,V),0.,1.);
        float fres=.04+.96*pow(1.-ndv,4.5);
        vec3 c=base*pigment*(.78+.22*max(N.y,0.)+grain);
        if(outdoorEnv>.5){
          vec3 sDir=normalize(sunDirW);
          ${cockpitSun}
          float sDiff=key*max(dot(N,sDir),0.)*(1.-alleyShade*.40);
          float nh=max(dot(N,normalize(V+sDir)),0.);
          c=base*pigment*(.48+.30*max(N.y,0.)+.68*sDiff+grain);
          c+=vec3(.68,.78,.92)*fres*(.16-rough*.10)+vec3(1.,.94,.82)*key*pow(nh,mix(64.,16.,rough))*(.12+.22*sDiff);
        }else{
          c+=vec3(.55,.62,.70)*fres*.10;
          float brushed=smoothstep(.05,.36,pigment.r*base.r);
          vec3 R=reflect(-V,N);
          c+=vec3(.50,.53,.58)*brushed*pow(1.-abs(R.y-.61)*.56,14.)*.41;
        }
        ${tinted?`
        // A soft reflection of the top of the windscreen on the thumb
        // pads, concentrated on the inclined return of the satin rim.
        vec3 bounced=reflect(-V,N);
        float satin=smoothstep(.033,.142,dot(pigment,vec3(.22,.66,.12)));
        float lightBand=pow(max(0.,1.-abs(bounced.y-.42)*.79),6.);
        float shelf=smoothstep(.13,.69,bounced.y);
        c+=vec3(.86,.93,1.)*(.0023+.0056*shelf+.012*lightBand)*(.65+.5*satin);
        `:''}
        gl_FragColor=vec4(c*cabinLight.y,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
function wheelFaceMat(tex,isSport){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{
      map:{value:tex},
      cutoff:{value:cutoff},
      outdoorEnv:worldLight.outdoorEnv,
      sunDirW:worldLight.sunDirW,
      alleyShade:worldLight.alleyShade,cabinLight:worldLight.cabinLight,
    },
    vertexShader:`varying vec2 vUv; varying vec3 nw,vw;
      void main(){
        vUv=uv;
        ${cockpitVertex}
      }`,
    fragmentShader:`uniform sampler2D map; uniform vec3 sunDirW,cabinLight; uniform float cutoff,outdoorEnv,alleyShade;
      varying vec2 vUv; varying vec3 nw,vw;
      void main(){
        vec4 samp=texture2D(map,vUv);
        if(samp.a<cutoff)discard;
        vec3 texLin=samp.rgb;
        ${isSport?`
        // The centre inlay is real geometry. Use unprinted leather from
        // above it for the recessed portion of the pad underneath.
        float centre=max(abs(vUv.x-.5)*.78,abs(vUv.y-.493));
        float inlay=1.-smoothstep(.026,.041,centre);
        texLin=mix(texLin,texture2D(map,vUv+vec2(0.,.059)).rgb,inlay);
        // The wheel texture includes a bright border around each button.
        // Suppress it under the separate 3D switches. Fit the recess to the
        // same tapered, rounded housing, in the rotating wheel's local mm.
        vec2 button=(vUv-.5)*366.;
        button=vec2(abs(button.x)-115.,button.y+7.63);
        float taper=pow(clamp(button.x/34.1,0.,1.),2.);
        button.y/=1.-.122*taper;
        button.x+=taper*(button.y+6.)*.22;
        vec2 delta=abs(button)-vec2(27.2,12.6);
        float edge=length(max(delta,0.))+min(0.,max(delta.x,delta.y))-6.9;
        float bed=1.-smoothstep(1.8,3.3,edge);
        texLin=mix(texLin,vec3(.008,.009,.011)+.192*min(texLin,vec3(.026)),bed);`:''}
        vec3 N=normalize(nw), V=normalize(vw);
        N*=dot(N,V)<0.?-1.:1.;
        float ndv=clamp(dot(N,V),0.,1.);
        float fres=.04+.96*pow(1.-ndv,4.5);
        // Distinguish brushed metallic spoke trim from dark leather rim/airbag via luminance
        float luma=dot(texLin,vec3(.299,.587,.114));
        float metal=smoothstep(.16,.44,luma);
        vec3 c;
        if(outdoorEnv>.5){
          vec3 sDir=normalize(sunDirW);
          ${cockpitSun}
          float sDiff=key*max(dot(N,sDir),0.)*(1.-alleyShade*.42);
          float nh=max(dot(N,normalize(V+sDir)),0.);
          // Subtle sky reflection + crisp sunlit sheen on leather rim and brushed aluminum spokes
          float topLit=.68+.32*max(N.y,0.);
          c=texLin*(.62*topLit+.58*sDiff);
          vec3 specCol=mix(vec3(.88,.93,1.),vec3(1.,.95,.86),metal);
          c+=specCol*(key*pow(nh,mix(24.,72.,metal))*(.10+.30*metal)*(.4+.6*sDiff)+fres*vec3(.55,.68,.84)*(.07+.10*metal));
        }else{
          // Keep indoor B2 garage wheel brightness faithful while adding gentle 3D rim relief
          c=texLin*(.92+.14*max(N.y,0.))+vec3(.35,.40,.46)*fres*(.03+.04*metal);
        }
        gl_FragColor=vec4(c*cabinLight.y,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
export function wheelColumn(seal=false){
  const stalk=new T.Mesh(new T.CylinderGeometry(.039,.041,.32,32),wheelLeatherMat(0x14171b,.65))
  stalk.position.set(0,-.03,-.16)
  stalk.rotation.x=Math.PI/2-.17
  // Fixed column switchgear. The complete wheel column stays behind the rim
  // when the driver turns. Reuse these meshes for visibility queries.
  const column=new T.Group()
  column.name='Steering column'
  column.add(stalk)
  for(const sign of [-1,1]){
    const lever=new T.Group()
    lever.userData.cockpitControl=sign<0?'leftStalk':'rightStalk'
    lever.position.set(sign*.025,-.023,-.081)
    lever.rotation.order='YXZ'
    lever.rotation.z=sign<0?Math.PI-.214:.214
    lever.rotation.y=-sign*.086
    column.add(lever)
    const sealLeft=seal&&sign<0
    // Expose the photographed second ring past the wheel rim without
    // stealing a ray through the wheel. Only lengthen the plain shaft.
    const extension=sealLeft?.027:0
    const section=[[0,.012],[.057,.0105],[.119,.0095],[.126,.015],[.132,.0158],[.142,.0164],
      [.143,.014],[.145,.014],[.146,.0166],[.169,.017],[.171,.0147],[.173,.0147],[.174,.017],
      [.195,.017],[.198,.015],[.200,.009],[.200,.0001]]
    const shell=new T.LatheGeometry(section.map(([z,r])=>new T.Vector2(r,z+(z>.06?extension:0))),28)
    shell.rotateZ(-Math.PI/2)
    lever.add(new T.Mesh(shell,wheelLeatherMat(0x202226,.56)))
    if(sealLeft){
      const grip=new T.Group();grip.position.x=extension;lever.add(grip)
      column.userData.rings=sealStalkRings(grip,wheelLeatherMat(0x393a3b,.55))
    }
    for(const x of [.143,.172,.191]){
      const ring=new T.Mesh(new T.TorusGeometry(.0161,.00083,6,28),wheelLeatherMat(x===(sealLeft?.172:.191)?0x9b9fa0:0x42474d,.32))
      ring.position.x=x+extension;ring.rotation.y=Math.PI/2
      lever.add(ring)
    }
  }
  return column
}
// Two physical rotary controls under the spokes. A single coloured mesh
// includes the mounting necks, knurling, enamelled bezels and index marks.
function rotorSwitches(){
  const geom=new T.BufferGeometry(),xyz=[],rgb=[],tri=[]
  function vertex(x,y,z,color){
    const index=xyz.length/3
    xyz.push(x,y,z)
    rgb.push(color.r,color.g,color.b)
    return index
  }
  for(const sign of [-1,1]){
    const cx=sign*.082,cy=-.064
    let prior
    const accent=sign===1?0xb73528:0xa6a9ad
    for(const [radius,z,colour,flute=0,bend=0] of [
      [.010,-.019,0x26282b,0,.034],[.013,-.017,0x15171c,0,.027],
      [.0141,-.012,0x24262b,0,.008],[.0156,-.010,0x282b2e],
      [.0156,-.004,0x17191c],[.0164,-.002,0x27292c],[.0167,0,0x565658,.00039],
      [.0167,.009,0x383a3d,.00045],[.0164,.011,0x22252a],
      [.0167,.012,accent],[.0164,.014,accent],[.0155,.015,accent],
      [.0146,.0152,accent],[.0139,.0149,0x181c20],[.0136,.0137,0x0f1112],
      [.013,.0143,0x353939],[.0117,.0151,0x202126],[.0001,.0158,0x121519]
    ]){
      const ring=[],c=new T.Color(colour)
      for(let i=0;i<72;i++){
        const a=i*Math.PI/36,r=radius+(i%2)*flute
        ring.push(vertex(cx-sign*.62*bend+r*Math.cos(a),cy+bend+r*Math.sin(a),z,c))
      }
      if(prior)for(let i=0;i<72;i++){
        const j=(i+1)%72
        tri.push(prior[i],prior[j],ring[i],ring[i],prior[j],ring[j])
      }
      prior=ring
    }
    const ink=new T.Color(0xe0e4e6)
    const glyph=(u,v)=>vertex(cx+u*.001,cy+v*.001,.01591,ink)
    if(sign===1){
      for(const [a,b,c] of [[[.4,6],[-4,-.8],[.6,0]],[[.4,6],[.6,0],[3.7,6]],
        [[-4,-.8],[4,1],[.3,1.8]],[[-2,-6],[4,1],[.4,0]]])tri.push(glyph(...a),glyph(...b),glyph(...c))
    }else for(let i=0;i<3;i++){
      const y=3.8*(i-1),x=2-i*2
      const a=glyph(-5,y-.53),b=glyph(5,y-.53),c=glyph(5,y+.53),d=glyph(-5,y+.53)
      tri.push(a,b,c,a,c,d)
      for(let j=0;j<8;j++){
        const arc=k=>glyph(x+1.6*Math.cos(k*.7854),y+1.6*Math.sin(k*.7854))
        tri.push(glyph(x,y),arc(j),arc(j+1))
      }
    }
  }
  thumbControls(vertex,tri)
  geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geom.setIndex(tri);geom.computeVertexNormals()
  const material=wheelLeatherMat(0xffffff,.33,true)
  material.side=T.DoubleSide
  const switches=new T.Mesh(geom,material)
  switches.name='Steering switches'
  return switches
}
export function wheelRotor(tex=null,car=null){
  const rotor=new T.Group()
  const isSport=sport(car),dmi=car?.id==='sealdmi'
  const hub=new T.Mesh(new T.CylinderGeometry(dmi?.043:isSport?.061:.074,dmi?.044:.066,.065,48),wheelLeatherMat(dmi?0x513236:0x20242a,.58))
  hub.position.z=-.029
  if(dmi)hub.position.y=-.01
  hub.rotation.x=Math.PI/2
  const rim=new T.Mesh(new T.TorusGeometry(.163,.019,16,isSport||dmi?160:100),wheelLeatherMat(dmi?0x814d49:0x191c20,.48))
  rim.position.z=isSport||dmi?-.0045:-.007
  // Denser sampling at the horizontal controls gives each rocker and
  // knurled thumbwheel its own curved surface even at an oblique gaze.
  const face=new T.PlaneGeometry(faceWidth,faceWidth,132,132),p=face.attributes.position
  for(let i=0;i<p.count;i++){
    if(dmi)p.setXY(i,p.getX(i)+.00117,p.getY(i)+.00146)
    const x=Math.abs(p.getX(i)),y=p.getY(i),r=Math.hypot(x,y)
    let d=r<.141?.005+.019*Math.max(0,1-r*r/.009):.002+Math.sqrt(Math.max(0,.020**2-(r-.163)**2))
    const band=(v,lo,hi,b)=>T.MathUtils.smoothstep(v,lo-b,lo+b)*(1-T.MathUtils.smoothstep(v,hi-b,hi+b))
    if(x>.063&&x<.164&&Math.abs(y)<.055){
      const pad=band(x,.070,.146,.005)*band(y,-.032,.019,.004)
      const metal=band(x,.064,.155,.005)*band(y,-.039,.026,.006)
      const split=1-band(Math.abs(y+.008),.0065,.0105,.0025)
      const rocker=band(x,.1,.118,.0027)*Math.sqrt(Math.max(0,.000059-(y+.0084)**2))
      d+=.0078*metal+pad*(.0024*split-.0013+.86*rocker)
    }
    if(dmi)d=dmiRelief(x,y,band)
    else if(isSport){
      // Three pairs of flats on the airbag cover, gently blended into
      // the horn seam. The rockers sit below the hub centreline.
      const u=Math.abs(y+.006)
      const pad=Math.pow((u/.065)**7+((.856*x+.515*u)/.071)**7+(x/.083)**7,1/7)
      const cap=1-T.MathUtils.smoothstep(pad,.98,1.18)
      const centre=.015+.012*Math.max(0,1-pad**2)+.0025*band(pad,.84,.91,.026)
      const controls=band(x,.081,.155,.007)*band(y,-.026,.011,.005)
      const spoke=.006+.006*controls
      const a=gripSection(x,y,inner),b=gripSection(x,y,outer)
      const arc=.002+.0165*Math.sqrt(Math.max(0,1-((2*r-a-b)/(b-a+.002))**2))
      const leather=1-T.MathUtils.smoothstep(a-r,.0,.01)
      d=T.MathUtils.lerp(T.MathUtils.lerp(spoke,centre,cap),arc,leather)
    }else{
      if(r<.084)d+=.003*band(r,.060,.066,.003)
      if(r>.137&&r<.18)d+=.003*band(Math.abs(y),.037,.064,.016)
    }
    p.setZ(i,d)
  }
  if(car?.id==='su7'){
    raiseGrip(face);gripBacking(rim.geometry)
    rotor.add(rotorSwitches())
  }else{
    if(dmi)dmiBacking(rim.geometry)
    face.computeVertexNormals()
  }
  const spokes=new T.Mesh(face,tex?wheelFaceMat(tex,isSport):new T.MeshBasicMaterial({map:tex,alphaTest:cutoff,side:T.DoubleSide}))
  spokes.userData.wheelFace=true
  const original=spokes.raycast
  spokes.raycast=function(ray,hits){
    const found=[]
    original.call(this,ray,found)
    for(const h of found)if(opaqueUV(h.uv.x,h.uv.y,car))hits.push(h)
  }
  if(dmi){
    hub.userData.cockpitControl='horn'
    spokes.userData.controlAt=p=>{
      // DM-i wheel skin: the two knurled wheels and their small +/- labels
      // rotate with the spokes. Do not reassign the neighbouring track,
      // phone or assistance icons to functions the simulation does not have.
      const x=Math.abs(p.x),kind=p.x>0?'volume':'cruise'
      if(x>=.099&&x<=.112&&p.y>=-.014&&p.y<=.005)return {id:kind}
      if(x>=.091&&x<.099&&p.y>=-.012&&p.y<=.006)return {id:kind+(p.y>-.003?'Up':'Down')}
      const v=(p.y+.012)/.064
      return (p.x/(.063+.010*v))**4+v**4<=1?{id:'horn'}:null
    }
  }
  rotor.add(hub,rim,spokes)
  return {rotor,rim,spokes}
}

// Car coordinates in metres. Inclined display planes face the seated driver.
// Keep the solid display frames in the same object space in the renderer
// and in direct sight queries, including the previous generation of screens.
export function instrumentFrames(car){
  const group=new T.Group(),{w,l,h}=car
  const base=.61*h,front=-.192*l+.30,dx=-.21*w
  const tint=c=>new T.MeshBasicMaterial({color:c})
  const attach=(parent,geometry,material,x=0,y=0,z=0)=>{
    const o=new T.Mesh(geometry,material)
    parent.add(o);o.position.set(x,y,z)
    return o
  }
  function frame(parent,w,h,r,depth,z,color){
    const shape=new T.Shape()
    const x=w/2,y=h/2
    shape.moveTo(-x+r,-y);shape.lineTo(x-r,-y)
    shape.quadraticCurveTo(x,-y,x,-y+r);shape.lineTo(x,y-r)
    shape.quadraticCurveTo(x,y,x-r,y);shape.lineTo(-x+r,y)
    shape.quadraticCurveTo(-x,y,-x,y-r);shape.lineTo(-x,-y+r)
    shape.quadraticCurveTo(-x,-y,-x+r,-y)
    return attach(parent,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:5}),tint(color),0,0,z-depth)
  }
  const cluster=new T.Group(),center=new T.Group()
  group.add(cluster,center)
  const dmi=car.id==='sealdmi'
  const lift=car.id==='golf'?.029:dmi?-.006:0
  // The top of the inclined panel tucks just behind the overhanging lip.
  cluster.position.set(dx,base-.066+lift,front+(dmi?.069:.022))
  cluster.rotation.x=-.30
  const {width,height,videoHeight,x,y,z:frontZ,tilt,yaw}=screenMount(car)
  center.position.set(x,y,frontZ)
  center.rotation.set(tilt,yaw,0,'YXZ')
  function screen(root,w,h){
    frame(root,w+.026,h+.026,.014,.058,-.0055,0x101418)
    frame(root,w+.025,h+.025,.014,.003,-.003,0x737e84)
    frame(root,w+.023,h+.023,.013,.003,-.001,0x363c42)
    frame(root,w+.021,h+.021,.012,.003,0,0x07090b)
    attach(root,new T.BoxGeometry(w-.016,.0008,.001),tint(0x525861),0,h/2+.009,.0002)
  }
  // The trip computer is a separate, hooded 10.25-inch 8:3 display.
  const clusterWidth=dmi?10.25*.0254*8/Math.hypot(8,3):car.id==='su7'?.246:.296
  const clusterHeight=dmi?clusterWidth*3/8:car.id==='su7'?.076:.082
  screen(cluster,clusterWidth,clusterHeight)
  screen(center,width,height)
  return {group,center,cluster,clusterWidth,clusterHeight,width,height,videoHeight,attach}
}
export function makeDashboard(car,feeds,highway=false,prepareWheel){
  const {group,center,cluster,clusterWidth,clusterHeight,width,height,videoHeight,attach}=instrumentFrames(car)
  displayCover(cluster,car,clusterWidth,clusterHeight,true)
  displayCover(center,car,width,height,false)
  const dmi=car.id==='sealdmi'
  const backlight=new T.Color()
  const bands=height>videoHeight?screenBands(attach,center,width,height,videoHeight,dmi,backlight):null
  const monitor=[]
  for(const [i,span,x] of screenPanes(car)){
    const mat=new T.ShaderMaterial({
      uniforms:{picture:{value:feeds[i].texture},flipped:{value:i===3}},
      vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform sampler2D picture; uniform bool flipped; varying vec2 v;
        void main(){
          vec3 c=texture2D(picture,vec2(flipped ? 1.-v.x : v.x,v.y)).rgb;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })
    monitor.push(attach(center,new T.PlaneGeometry(width*span/864-.001,videoHeight),mat,width*x/864,0,.001))
  }
  // The centre screen stays readable when the spokes cross the cluster.
  // Capture this car once before it is placed in traffic. No extra world
  // render on steering, no extra camera feed or distance aids.
  // layout.highway is immutable for this dashboard lifetime. Its right
  // pane always samples laneMap, never the standby portrait. Parking and
  // showroom dashboards still own and capture their usual full-size target.
  const portrait=highway?null:new T.WebGLRenderTarget(480,270,{samples:2})
  function captureCar(renderer,player){
    if(!portrait)return
    const stage=new T.Scene(),view=new T.PerspectiveCamera(22,16/9,.1,30)
    const key=new T.DirectionalLight(0xfff9ef,2)
    key.position.set(-3,6,-4)
    stage.add(player,key,new T.HemisphereLight(0xe1f1ff,0x747980,1.5))
    view.position.set(-1.45*car.l,.72*car.l,-.94*car.l)
    view.lookAt(0,car.h*.45,0)
    const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
    renderer.setRenderTarget(portrait)
    renderer.setClearAlpha(0)
    renderer.clear()
    renderer.render(stage,view)
    renderer.setClearAlpha(alpha)
    renderer.setRenderTarget(old)
    stage.remove(player)
  }
  const dial=document.createElement('canvas')
  dial.width=360;dial.height=330
  // Frequently uploaded CanvasTextures avoid a GPU-to-CPU round trip.
  const dc=dial.getContext('2d',{willReadFrequently:true}),statusMap=new T.CanvasTexture(dial)
  statusMap.colorSpace=T.SRGBColorSpace
  const laneMap={value:null}
  function traffic(s,signals){
    if(!laneMap.value){
      const sprite=document.createElement('canvas')
      sprite.width=504;sprite.height=330
      laneMap.value=new T.CanvasTexture(sprite)
      laneMap.value.colorSpace=T.SRGBColorSpace
    }
    // Read back by the WebGL texture upload at dashboard cadence. Keep
    // this small canvas beside the dial in system memory to avoid a GPU
    // canvas-to-texture synchronisation during the main paint.
    trafficDisplay(laneMap.value.image.getContext('2d',{willReadFrequently:true}),s.highway,signals)
    laneMap.value.needsUpdate=true
  }
  function status(s,speed){
    if(dmi&&dc.roundRect){
      dmiStatus(dc,s,speed)
      statusMap.needsUpdate=true
      return
    }
    dc.clearRect(0,0,360,330)
    dc.textAlign='center'
    if(dc.createLinearGradient&&dc.roundRect){
      const band=dc.createLinearGradient(0,0,0,330)
      band.addColorStop(0,'#132430');band.addColorStop(1,'#060e14')
      dc.fillStyle=band;dc.fillRect(0,0,360,330)
      dc.fillStyle='#123c41';dc.beginPath();dc.roundRect(52+68*'PRND'.indexOf(s.gear),30,52,58,11);dc.fill()
      dc.fillStyle='#304453';dc.fillRect(34,229,294,1.6)
    }
    for(const [i,g] of [...'PRND'].entries()){
      dc.fillStyle=g===s.gear?'#8ff7d9':'#819599'
      dc.font=(g===s.gear?'bold ':'')+'38px Arial'
      dc.fillText(g,78+68*i,73)
    }
    dc.font=s.highway?'bold 96px Arial':'96px Arial';dc.fillStyle='#e1edef'
    dc.fillText(speed,144,207,204)
    dc.font='30px Arial';dc.fillStyle='#a6babe'
    dc.fillText('km/h',291,205)
    dc.font='30px Arial,"Noto Sans CJK SC",sans-serif'
    dc.fillStyle=s.hold?'#90ebce':'#c1d0d4'
    if(s.highway){
      dc.fillStyle='#92f9da'
      dc.strokeStyle='#85dfca';dc.lineWidth=4
      dc.beginPath();dc.arc(66,273,20,.82*Math.PI,2.18*Math.PI);dc.stroke()
      dc.beginPath();dc.moveTo(66,276);dc.lineTo(80,261);dc.stroke()
      dc.fillText(s.highway.city?'限速   '+s.highway.target:s.highway.mode==='manual'?'手动驾驶':'巡航设定   '+s.highway.target,207,283)
    }else{
      dc.fillText(s.braking?'制动':s.hold?'驻停':blocked(s)?'受阻':s.gear==='R'?'倒车':'行驶中',92,283)
      dc.font='bold 26px Arial'
      dc.fillStyle=s.hold?'#8dddc5':'#a8bcca'
      dc.fillText(s.hold?'AUTO HOLD':'READY',247,282)
    }
    statusMap.needsUpdate=true
  }
  const standbyGlass=attach(center,new T.PlaneGeometry(width-.002,videoHeight-.001),new T.ShaderMaterial({
    uniforms:{laneMap,cabinLight:worldLight.cabinLight,cruising:{value:false},portrait:{value:portrait?.texture??null},digits:{value:statusMap},outdoorEnv:worldLight.outdoorEnv,sunDirW:worldLight.sunDirW},
    vertexShader:`varying vec2 vUv; varying vec3 nw,vw;
      void main(){
        vUv=uv;
        ${cockpitVertex}
      }`,
    fragmentShader:`uniform sampler2D portrait,digits,laneMap; uniform bool cruising; uniform float outdoorEnv; uniform vec3 sunDirW,cabinLight;
      varying vec2 vUv; varying vec3 nw,vw;
      void main(){
        vec3 N=normalize(nw), V=normalize(vw), R=reflect(-V,N);
        float ndv=clamp(dot(N,V),0.,1.);
        float fres=.03+.97*pow(1.-ndv,4.5);
        // Deep anti-reflective OLED obsidian glass catching subtle diagonal sky/window reflection
        vec3 base=vec3(.009,.012,.016);
        ${dmi?`if(!cruising){
          base=mix(vec3(.80,.856,.89),vec3(.653,.781,.836),.44+.51*vUv.x);
          base+=vec3(.101,.017,.018)*smoothstep(.0,.29,vUv.y-.191*vUv.x);
          base+=vec3(.037,.042,.06)*cos(7.*vUv.x+2.*vUv.y);
          base-=.09*smoothstep(.0,.6,vUv.y);
        }`:''}
        float streak=smoothstep(.15,.85,vUv.y*.75+vUv.x*.35);
        vec3 env=outdoorEnv>.5?mix(vec3(.08,.12,.17),vec3(.42,.56,.72),smoothstep(.0,.75,R.y)):vec3(.07,.09,.11);
        vec3 c=base+env*cabinLight.y*(.05+.32*fres)*(0.6+0.4*streak);
        if(outdoorEnv>.5){
          float nh=max(dot(N,normalize(V+normalize(sunDirW))),0.);
          ${cockpitSun}
          c+=vec3(.9,.88,.84)*key*pow(nh,90.)*.18;
        }
        if(cruising){
          float glare=smoothstep(.20,.86,R.y)*smoothstep(.30,.79,vUv.y+.3*vUv.x);
          float rim=1.-smoothstep(.001,.017,min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)));
          c=c*.68+vec3(.052,.064,.073)*glare+.014*rim;
        }
        vec2 px=vUv*vec2(864.,330.);
        vec2 uv=(px-vec2(374.,32.))/vec2(480.,270.);
        if(px.x<360.){
          ${dmi?'c*=.056;':''}
          c+=texture2D(digits,px/vec2(360.,330.),-.31).rgb*.82;
        }else if(cruising){
          c+=texture2D(laneMap,(px-vec2(360.,0.))/vec2(504.,330.)).rgb*.88;
        }else{
          c+=vec3(.022,.044,.053)*max(0.,1.-length((uv-.5)*vec2(1.4,2.)));
          c*=1.-.64*exp(-pow(abs(uv.y-.183)*11.,2.)-pow(abs(uv.x-.51)*2.85,2.));
          vec4 car=texture2D(portrait,clamp(uv,0.,1.));
          c=mix(c,car.rgb*.77+.009,car.a);
          if(abs(px.x-362.)<1.3&&abs(px.y-165.)<110.)c+=vec3(.044,.078,.088);
        }
        gl_FragColor=vec4(c*cabinLight.z,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }),0,0,.0004)
  if(dmi)standbyGlass.userData.cockpitControl='media'
  standbyGlass.material.addEventListener('dispose',()=>{
    portrait?.dispose()
    statusMap.dispose()
    laneMap.value?.dispose()
  })
  const canvas=document.createElement('canvas')
  canvas.width=900;canvas.height=dmi?338:250
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const panel=attach(cluster,new T.PlaneGeometry(clusterWidth,clusterHeight),new T.MeshBasicMaterial({map}),0,0,.001)
  panel.material.color=backlight
  let last,lastStatus,lastCluster,face
  function gauges(s,cfg){
    const speed=(Math.abs(s.v)*3.6).toFixed(s.highway?0:1)
    const info=gaugeText(s,cfg),signals=litSignals(s),power=dmi?dmiRoadPower(s):null
    // Preserve the original combined invalidation for the moving traffic
    // map: controls/power can change it even within the same 12 Hz bucket.
    const key=s.gear+speed+info+!!s.braking+'/'+signals+'/'+(info.includes('cm')&&s.gap<.4)+(s.highway?s.highway.mode+'/'+s.highway.target+'/'+s.blink+'/'+Math.floor(s.highway.time*12):'')
      +(dmi?'/'+power+'/'+Math.round(s.wheel||0)+'/'+!!s.hold+'/'+(s.headlampMode||'off')+'/'+!!s.rearFog:car.id==='golf'&&!s.highway?'/'+(s.headlampMode||'off'):'')
    const split=dmi&&s.highway&&dc.roundRect&&ctx.roundRect
    // The DM-i standby card has no wheel angle, power gauge or lamps.
    // Check this independent key even when the cluster didn't change:
    // switching off the camera must reveal the latest hidden value.
    const statusKey=split?'highway/'+s.highway.mode+'/'+s.gear+'/'+speed+'/'+s.highway.target:
      dmi&&!s.highway&&dc.roundRect?[s.gear,speed,!!s.hold,!!s.braking,blocked(s)].join('/'):key
    if((!dmi||s.highway||standbyGlass.visible)&&lastStatus!==statusKey){
      status(s,speed)
      lastStatus=statusKey
    }
    if(last===key)return
    last=key
    if(s.highway)traffic(s,signals)
    standbyGlass.material.uniforms.cruising.value=!!s.highway
    // Manual mode shows steering angle in place of cruise speed.
    const clusterKey=split?['highway',s.highway.mode,s.gear,speed,info,!!s.braking,signals,s.highway.target,power,
      s.highway.mode==='manual'?Math.round(s.wheel||0):0,
      !!s.hold,s.headlampMode||'off',!!s.rearFog,info.includes('cm')&&s.gap<.4].join('/'):key
    if(clusterKey===lastCluster)return
    lastCluster=clusterKey
    if(dmi&&ctx.roundRect){
      if(!face){
        face=document.createElement('canvas')
        face.width=canvas.width;face.height=canvas.height
        dmiFace(face.getContext('2d',{willReadFrequently:true}))
      }
      dmiCluster(ctx,s,speed,info,face)
      drawBeamTelltale(ctx,s.headlampMode,395,40,.55,true)
      if(s.rearFog)drawRearFogTelltale(ctx,505,40,1.18)
      panel.material.map.needsUpdate=true
      return
    }
    const sky=ctx.createRadialGradient(450,225,0,450,160,406)
    sky.addColorStop(0,'#163342');sky.addColorStop(.85,'#07141b');sky.addColorStop(1,'#05090b')
    ctx.fillStyle=sky;ctx.fillRect(0,0,900,250)
    for(let i=-20;i<=20;i++){
      ctx.fillStyle=Math.abs(i)<=4?'#8af4df':'#446e79'
      ctx.fillRect(449+i*15,12,2,i%4?5:11)
    }
    function text(str,x,y,size,color){
      ctx.textAlign='center';ctx.font='500 '+size+'px Arial,"Noto Sans CJK SC",sans-serif'
      ctx.fillStyle=color;ctx.fillText(str,x,y)
    }
    const compact=car.id==='golf'
    // Golf has no upper band on its centre display. Leave the camera
    // and both indicator arrows clear by using the cluster above the unit.
    if(compact&&!s.highway)drawBeamTelltale(ctx,s.headlampMode,631,55,.95)
    text(s.gear,245,compact?118:128,77,'#8df3ce')
    text(speed,436,compact?125:138,compact?105:116,'#f5ffff')
    text('km/h',622,compact?116:126,44,'#cadddf')
    text(info,450,compact?177:205,compact?39:44,info.includes('cm')&&s.gap<.4?'#ffd68a':'#b4d7e6')
    for(const sign of [-1,1])if(litSignals(s)&(sign<0?LEFT:RIGHT)){
      ctx.save();ctx.translate(450+sign*316,106);ctx.scale(sign,1)
      ctx.fillStyle='#75ffb9'
      ctx.beginPath();ctx.moveTo(-24,-10);ctx.lineTo(-1,-10);ctx.lineTo(-1,-25)
      ctx.lineTo(29,0);ctx.lineTo(-1,25);ctx.lineTo(-1,10);ctx.lineTo(-24,10)
      ctx.closePath();ctx.fill();ctx.restore()
    }
    panel.material.map.needsUpdate=true
  }

  // Physical rim, hub, steering column and textured relief of the spokes.
  const mount=wheelMount(car)
  const img=wheelImage(wheelSkin(car))
  readMask(img,car)
  const tex=new T.Texture(img)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  tex.needsUpdate=true
  const {rotor,rim,spokes}=wheelRotor(tex,car)
  spokes.material.addEventListener('dispose',()=>tex.dispose())
  const column=wheelColumn(dmi)
  prepareWheel?.(car,column,rotor)
  mount.add(column,rotor)
  group.add(mount)
  // The centre marker rotates with the rim.
  const stitch=new T.Mesh(new T.TorusGeometry(.163,.0209,20,6,.05),wheelLeatherMat(0x75dbc3,.62))
  stitch.rotation.z=Math.PI/2-.025
  stitch.position.z=.002
  rotor.add(stitch)
  const media=dmi?makeMediaScreen(attach,center,width,height):null
  let covers,climate
  const power=off=>{
    if(!off&&!covers)return
    if(!covers){
      const dark=new T.MeshBasicMaterial({color:0x0b1014})
      covers=[[center,width,height],[cluster,clusterWidth,clusterHeight]].map(([root,w,h])=>{
        const o=attach(root,new T.PlaneGeometry(w+.002,h+.002),dark,0,0,.005)
        o.raycast=()=>{}
        return o
      })
    }
    for(const m of covers)m.visible=off
  }
  // The windscreen renders the cabin alone into a linear target. Link both
  // screen programs while loading, before the first speed-based switch.
  function prepareScreens(renderer,cabin,eye,target){
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    try{
      renderer.setRenderTarget(target)
      renderer.compile(standbyGlass,eye,cabin)
      renderer.compile(monitor[0],eye,cabin)
    }finally{
      renderer.setRenderTarget(previous,face,mip)
    }
  }
  return {group,monitor,rim,spokes,captureCar,prepareScreens,mediaFace:media?.mesh,update(s,cfg,reuseDigits=false){
    backlight.setScalar(worldLight.cabinLight.value.z)
    mount.position.y=columnY(car,cfg)
    const opt=cfg.occupant
    power(opt?.power===false)
    if(!bands&&opt?.ac&&!climate){
      const canvas=document.createElement('canvas')
      canvas.width=464;canvas.height=88
      const map=new T.CanvasTexture(canvas)
      map.colorSpace=T.SRGBColorSpace
      const face=attach(center,new T.PlaneGeometry(width*.501,width*.095),new T.MeshBasicMaterial({map}),
        -.027,-height*.358,.003)
      face.raycast=()=>{}
      const c=canvas.getContext('2d')
      let last
      climate=on=>{
        face.visible=!!on
        if(!on||on===last)return
        last=on
        c.fillStyle='#122a35';c.fillRect(0,0,464,88)
        c.fillStyle='#93f2d8';c.font='600 55px Arial';c.textAlign='center'
        c.fillText('A/C   −   '+on+'°   +',232,63)
        map.needsUpdate=true
      }
    }
    climate?.(opt?.power&&opt.ac&&!cfg.camera&&!cfg.cockpitMedia&&s.gear!=='R'&&opt.temperature)
    media?.update(cfg.cockpitMedia)
    if(!reuseDigits)bands?.(s,cfg)
    column.userData.rings?.(s.headlampMode==='low'||s.headlampMode==='high',!!s.rearFog)
    rotor.rotation.z=rotorAngle(s.wheel)
    stitch.visible=!s.highway&&!!cfg.assist
    for(const m of monitor)m.visible=!!cfg.camera
    standbyGlass.visible=!cfg.camera
    if(!reuseDigits)gauges(s,cfg)
  }}
}

// The top and bottom of the physical screen are reserved for vehicle
// status. No invented range, charge, temperature or navigation map.
function screenBands(attach,group,w,h,picture,dmi,backlight){
  const band=(h-picture)*.5
  const rows=[1,-1].map(sign=>{
    const c=document.createElement('canvas')
    c.width=864;c.height=105
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    const mat=new T.MeshBasicMaterial({map})
    mat.color=backlight
    const bandMesh=attach(group,new T.PlaneGeometry(w-.002,band),mat,0,sign*(picture+band)*.5,.00045)
    if(dmi&&sign===1)bandMesh.userData.controlAt=(_p,hit)=>hit.uv?.x<.32?{id:'media'}:null
    return {ctx:c.getContext('2d',{willReadFrequently:true}),map}
  })
  if(dmi)return dmiBands(rows)
  // The front edge of the screen and the knurled centre rocker below it
  // catch the same cabin light as the steering-column switches.
  const bar=wheelLeatherMat(0x383a3d,.39)
  const steel=wheelLeatherMat(0x9fa2a6,.31)
  const edge=-h/2-.013
  attach(group,new T.BoxGeometry(.284,.016,.026),bar,0,edge,-.009)
  for(const sign of [-1,1])for(let i=0;i<4;i++){
    const x=sign*(.031+.030*i)
    attach(group,new T.BoxGeometry(.027,.007,.018),steel,x,edge-.001,.006)
    attach(group,new T.BoxGeometry(.017,.001,.001),bar,x,edge-.001,.015)
  }
  const dial=attach(group,new T.CylinderGeometry(.010,.010,.026,32),bar,0,edge,.005)
  dial.rotation.z=Math.PI/2
  for(let i=-6;i<=6;i++){
    const rib=attach(group,new T.CylinderGeometry(.0102,.0102,.00067,28),steel,.002*i,edge,.005)
    rib.rotation.z=Math.PI/2
  }
  let last
  return (s,cfg)=>{
    const turn=Math.round(s.wheel||0)
    const freeway=s.highway
    const trip=freeway?(freeway.ego.s/1000).toFixed(1):''
    const beam=!freeway?s.headlampMode:'off'
    const climate=cfg.occupant?.ac&&cfg.occupant.temperature
    const pace=freeway||cfg.camera?null:drivingPace(s)
    const key=[pace,turn,climate,!!s.braking,!!s.gas,s.gear,!!cfg.camera,trip,!!s.hold,blocked(s),freeway?.mode,freeway?.target,freeway?.guidance,beam].join('/')
    if(last===key)return
    last=key
    for(const [i,{ctx:c,map}] of rows.entries()){
      c.fillStyle=i?'#08131c':'#14252f';c.fillRect(0,0,864,105)
      if(!c.beginPath)continue
      c.fillStyle='#344450';c.fillRect(18,i?0:103,828,2)
      const label=(msg,x,size=31,color='#d8e3e8',align='left')=>{
        c.fillStyle=color;c.font='500 '+size+'px Arial,"Noto Sans CJK SC",sans-serif'
        c.textAlign=align;c.fillText(msg,x,65)
      }
      const line=(xy,tint='#99ebdf',width=3.7)=>{
        c.beginPath();for(const [x,y] of xy)c.lineTo(x,y)
        c.strokeStyle=tint;c.lineWidth=width;c.stroke()
      }
      if(!i){
        drawBeamTelltale(c,beam)
        line([[36,75],[45,30],[66,30],[76,75]])
        line([[56,38],[56,48]]);line([[56,56],[56,67]])
        label(freeway?.city?'综合训练':freeway?(freeway.mode==='manual'?'手动驾驶':freeway.mode==='assist'?'辅助巡航':'自动巡航'):cfg.camera?'泊车影像':'驾驶状态',99,36)
        if(freeway?.guidance)label(freeway.guidance,470,34,'#92eed8','center')
        label(freeway?(freeway.city?'已行 ':'')+trip+' km':cfg.camera?'后方    |    俯视':s.hold?'驻车保持':blocked(s)?'受阻':pace,821,30,'#a0c1d4','right')
      }else{
        c.save();c.translate(102,54);c.rotate(turn*Math.PI/180)
        c.beginPath();c.arc(0,0,23,0,Math.PI*2)
        c.strokeStyle='#dbe9f2';c.lineWidth=4;c.stroke()
        line([[-21,-2],[0,4],[21,-2]],'#dbe9f2');line([[0,4],[0,23]],'#dbe9f2')
        line([[0,-27],[0,-16]],'#67e9c1',5)
        c.restore()
        label((turn<0?'左 ':turn>0?'右 ':'')+Math.abs(turn)+'°',142,36)
        const brake=s.braking||s.hold
        const tint=brake?'#ffb89e':s.gas?'#93f3de':'#8ca3b4'
        if(climate)label('A/C   −   '+climate+'°   +',427,39,'#8ff7d9','center')
        else for(let j=0;j<23;j++){
          c.fillStyle=j<11&&brake||j>11&&s.gas?tint:j===11?'#f1f6fb':'#334957'
          c.fillRect(316+11*j,j===11?37:43,7,j===11?31:19)
        }
        label(brake?s.hold?'AUTO HOLD':'制动':blocked(s)?'受阻':s.gas?'加速':'滑行',821,32,tint,'right')
      }
      map.needsUpdate=true
    }
  }
}
