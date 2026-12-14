import * as T from 'three'
import {worldLight} from './world-light.js'
import {unpack,localCars} from './mod-mesh.js'
import {cnBody} from './cn-shell.js'
import {wheelLoad} from './tire-load.js'
import {tireWidth} from './footprint.js'

// One shared, surface-tagged body mesh plus independent steering knuckles.
// Distances, including plate recesses and tyre contact patches, are metres.
const PAINT=1, GLASS=2, METAL=3, LED=4, TAIL=5, RUBBER=6, DARK=7, PLATE=8
const GRILLE=9, LAMP=10, RIM=11, LENS=12, AMBER=13, VENT=14, BLACK=15
const cars = new Map(), wheels = new Map()
const envMode = worldLight.outdoorEnv
export function setOutdoorEnv(on){envMode.value=on?1:0}
const vertexShader = `
attribute float surface;
varying float kind;
varying vec3 n,p,eye,local;
#include <fog_pars_vertex>
void main(){
  vec4 mvPosition = modelViewMatrix * vec4(position,1.);
  p = (modelMatrix * vec4(position,1.)).xyz;
  if(p.y<0. && surface==6.) {
    p.y=0.;
    mvPosition=viewMatrix*vec4(p,1.);
  }
  gl_Position = projectionMatrix * mvPosition;
  local=position;
  n = normalize(normalMatrix * normal);
  eye = -mvPosition.xyz;
  kind = surface;
  #include <fog_vertex>
}`
const probeShader=`float band(float dist,float radius,float feather) {
  return 1.-smoothstep(radius,radius+feather,abs(dist));
}
// Analytic garage / physical Rayleigh+Mie daylight sky probe: crisp reflections without per-frame cubemap cost.
uniform float outdoorEnv;
uniform vec3 sunDirW;
vec3 probe(vec3 r, float rough){
  if(outdoorEnv>.5){
    vec3 rd=normalize(r);
    float h=clamp(rd.y,0.,1.);
    vec3 ground=mix(vec3(.16,.18,.19),vec3(.34,.33,.31),smoothstep(-.65,-.02,rd.y));
    vec3 horizon=vec3(.82,.89,.95);
    vec3 midSky=vec3(.36,.60,.87);
    vec3 zenith=vec3(.14,.38,.74);
    vec3 sky=mix(horizon,midSky,smoothstep(0.,.28,h));
    sky=mix(sky,zenith,smoothstep(.22,.85,h));
    // Soft afternoon cloud streaks in sky reflection
    float cl=smoothstep(.10,.45,h)*(1.-smoothstep(.55,.90,h));
    float cPat=smoothstep(.45,.82,sin(rd.x*7.5+rd.z*5.2)*.5+.5)*cl;
    sky=mix(sky,vec3(.96,.95,.92),cPat*(.36-rough*.22));
    // Golden Mie sun aureole + crisp solar highlight
    vec3 sDir=normalize(sunDirW);
    float sun=max(dot(rd,sDir),0.);
    sky+=vec3(1.,.90,.74)*(pow(sun,8.)*.38+pow(sun,mix(180.,22.,rough))*2.6+smoothstep(.992,.9985,sun)*(1.-rough)*3.5);
    // Sunlit neighborhood roofline/tree silhouette along low horizon
    float bldg=band(rd.y-.065,.095,.055+rough*.6);
    float ridge=.5+.5*sin(atan(rd.z,rd.x)*9.);
    vec3 urban=mix(vec3(.30,.33,.28),vec3(.56,.52,.47),ridge);
    sky=mix(sky,urban,bldg*.52);
    return mix(ground,sky,smoothstep(-.06,.04,rd.y));
  }

  float dy=max(.001,r.y);
  float distanceToWall=min((9.1-sign(r.z)*p.z)/max(abs(r.z),.001),
                           (23.-sign(r.x)*p.x)/max(abs(r.x),.001));
  vec3 hit=p+distanceToWall*r;
  vec3 wall=mix(vec3(.40,.46,.51),vec3(.021,.099,.081),band(hit.y-1.53,.52,.11+rough));
  wall*=.64+.36*smoothstep(.1,1.35,hit.y);
  vec3 floorCol=vec3(.106,.113,.12)+.064*band(r.y+.18,.025,.14);
  vec3 sky=mix(floorCol,wall,smoothstep(-.26,.12,hit.y));
  // The broad silhouettes are an approximation of the parked rows.
  float bays=band(mod(p.x+2.45*r.x+1.375,2.75)-1.375,.83,.24);
  sky*=1.-(.40+.47*bays)*band(r.y+.024,.086,.11);
  vec2 ceiling=p.xz+r.xz*(2.954-p.y)/dy;
  vec2 q=vec2(abs(mod(ceiling.x+2.5,5.)-2.5),abs(ceiling.y));
  float line=min(abs(q.y-2.35),abs(q.y-6.2));
  float glow=band(q.x,.748,.071+rough)*band(line,.066,.035+rough);
  float beam=max(band(q.x-2.5,.20,.085+rough),band(q.y-3.63,.27,.085+rough));
  vec3 roof=vec3(.146,.164,.18)+vec3(.08)*beam;
  float pipe=band(min(abs(ceiling.y+1.08),abs(ceiling.y+.77)),.05,.045+rough);
  roof=mix(roof,vec3(.22,.033,.016),pipe*.87);
  roof=mix(roof,vec3(.22,.25,.28),.91*band(ceiling.y-1.06,.39,.09+rough));
  roof*=1.-.74*band(ceiling.y+1.72,.17,.05+rough);
  roof+=vec3(.86,.95,1.)*(4.15*glow+.58*band(q.x,.84,.55)*band(line,.12,.42));
  return mix(sky,roof,smoothstep(2.68,3.23,hit.y));
}
`
// The bonnet is a dedicated occlusion mesh in cabin3d.js. Uses smooth Class-A
// vertex normals for photorealistic dual-layer metallic clearcoat reflections.
export function bonnetMaterial(car){
  return new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    uniforms:{paint:{value:new T.Color(car.color??0xf4f7fa)},outdoorEnv:envMode,sunDirW:worldLight.sunDirW},
    vertexShader:`varying vec3 p,albedo,nw;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        nw=normalize(mat3(modelMatrix)*normal);
        albedo=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 p,albedo,nw;
      uniform vec3 paint;
      #include <common>
      ${probeShader}
      void main(){
        vec3 eye=normalize(cameraPosition-p);
        vec3 normalW=normalize(nw);
        normalW*=dot(normalW,eye)<0.?-1.:1.;
        vec3 r=reflect(-eye,normalW);
        float ndv=clamp(dot(normalW,eye),0.,1.);
        float fresnel=.04+.96*pow(1.-ndv,5.);
        if(albedo.g<.02){
          gl_FragColor=vec4(vec3(.006,.007,.009),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float flake=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
        if(outdoorEnv>.5){
          vec3 sDir=normalize(sunDirW);
          float sunDiff=max(dot(normalW,sDir),0.);
          float nh=max(dot(normalW,normalize(eye+sDir)),0.);
          // Energy-conserved metallic basecoat flop + deep saturated clearcoat reflection
          vec3 baseCol=paint*albedo*(.56+.44*pow(ndv,.60));
          vec3 diff=baseCol*(1.-fresnel*.76)*(vec3(.22,.28,.36)+vec3(.92,.86,.76)*sunDiff*.58);
          vec3 metalSpec=mix(paint,vec3(1.),.38)*pow(nh,28.)*(.10+.05*flake);
          vec3 coatEnv=probe(r,.04)*(.035+.54*fresnel);
          vec3 coatSun=vec3(1.35,1.26,1.10)*pow(nh,200.)*(.30+.70*fresnel);
          vec3 c=diff+metalSpec+coatEnv+coatSun;
          gl_FragColor=vec4(c,1.);
        }else{
          vec3 specular=probe(r,.09)*(.12+.42*fresnel);
          vec3 c=paint*albedo*(.78+.08*cos(p.x*1.25664)+.014*flake)+specular;
          gl_FragColor=vec4(c,1.);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
const fragmentShader = `
uniform vec3 paint,dimensions;
uniform sampler2D plates;
uniform float id,panorama,mirrorView;
uniform vec2 signalState;
varying float kind;
varying vec3 n,p,eye,local;
#include <common>
#include <fog_pars_fragment>
${probeShader}
void main(){
  vec3 E=normalize(eye), N=normalize(n);
  N*=dot(E,N)<0.?-1.:1.;
  vec3 normalW=inverseTransformDirection(N,viewMatrix);
  vec3 R=inverseTransformDirection(reflect(-E,N),viewMatrix);
  float F=pow(1.-clamp(dot(E,N),0.,1.),4.);
  vec3 pos=local/dimensions;
  // Remove geometry in front of the physical glass from the side-view feed.
  if(mirrorView>.5 && pos.z<-.088 && pos.y>.56 && abs(pos.x)>.40)discard;
  float up=normalW.y;
  float overhead=cos(1.25664*p.x)+cos(1.56*abs(p.z)+2.60);
  vec3 sDir=outdoorEnv>.5?normalize(sunDirW):vec3(.49,.83,-.26);
  float direct=max(dot(normalW,sDir),0.);
  float L=outdoorEnv>.5?(.26+.28*max(up,0.)+.68*direct+.10*(1.-abs(up))):(.33+.35*up+.17*direct+.075*overhead);
  vec3 viewW=inverseTransformDirection(E,viewMatrix);
  float nh=max(dot(normalW,normalize(viewW+sDir)),0.);
  float ndv=clamp(dot(E,N),0.,1.);
  float F5=pow(1.-ndv,5.);
  vec3 base=paint;
  float gloss=.40, rough=.071;
  if(kind<1.5){
    // Small metallic clearcoat texture and extra contrast on the lower doors.
    float metallic=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    L+=.016*(metallic-.5);
    L*=.68+.32*smoothstep(.19,.52,pos.y);
    L*=1.-.13*band(pos.y-.34,.011,.11);
    if(panorama>.5&&pos.y>.91){
      float glassRoof=max(abs(pos.x)-.28,abs(pos.z-.092)-.104);
      if(glassRoof<0.){base=vec3(.006,.012,.017);gloss=.44;rough=.026;}
      if(abs(glassRoof)<.003 || (abs(pos.z-.115)<.002 && glassRoof<0.)){
        base=vec3(.004);gloss=.025;
      }
    }
  }
  else if(kind<2.5){
    float w=abs(pos.x);
    float windshield=1.-smoothstep(.31,.375,w);
    float shade=smoothstep(.58,.80,pos.y);
    base=mix(vec3(.006,.010,.016),vec3(.030,.050,.063),shade);
    // Headrests visible behind the tint and dark frit along windshield edges.
    float heads=1.-smoothstep(.035,.083,length(vec2(w-.192,max(pos.y-.717,0.)*1.5)));
    base*=1.-heads*windshield*.76;
    base*=1.-.72*band(pos.z+.212,.007,.009);
    base*=1.-.65*band(pos.z+.022,.004,.008);
    base*=1.-.72*band(w-.334,.009,.012)*windshield;
    gloss=.27+.27*shade;
    rough=.03;
    if(pos.z>.255&&windshield>.5){
      base+=.011*band(fract(pos.y*54.)-.5,.025,.04);
    }
  }
  else if(kind<3.5){base=vec3(.29,.33,.37);gloss=.88;rough=.048;}
  else if(kind<4.5){
    base=vec3(.87,.95,1.);gloss=.05;
    L=pos.z>.36?.32+signalState.x*1.35:1.;
  }
  else if(kind<5.5){
    base=vec3(.61,.007,.003);
    L=.44+.27*band(fract(local.x*48.)-.5,.185,.095);
    // The imported meshes group some red and reversing optics into
    // one surface. Illuminate a lateral segment, keeping reflectors dark.
    if(pos.y>.40 && pos.z>.35){
      float reverse=band(abs(pos.x)-.282,.042,.004)*signalState.x;
      L+=1.47*signalState.y;
      base=mix(base,vec3(1.97,2.12,2.22),reverse);
      if(signalState.y>.5)base+=vec3(.03,.016,.006);
    }
    gloss=.12;
  }
  else if(kind<6.5){base=vec3(.023,.025,.030);gloss=.014;}
  else if(kind<7.5){base=vec3(.005,.008,.012);gloss=.031;}
  else if(kind<8.5){
    float front=step(local.z,0.);
    vec2 q=vec2(sign(local.z)*local.x/.443+.5,(local.y-dimensions.y*mix(.396,.319,front))/.139+.5);
    base=texture2D(plates,vec2(clamp(q.x,.015,.985),(id+clamp(q.y,.02,.98))/64.)).rgb;
    gloss=.029;L=.94;
  } else if(kind<9.5){
    // Dark mesh with staggered apertures in the upper and lower intake.
    vec2 grid=local.xy*vec2(35.,55.);
    grid.x+=.5*mod(floor(grid.y),2.);
    float fish=length(fract(grid)-.5);
    base=vec3(.035,.042,.049)*smoothstep(.32,.50,fish);
    gloss=.015+.062*smoothstep(.32,.5,fish);
  } else if(kind<10.5){base=vec3(.014,.025,.043);gloss=.38;rough=.018;}
  else if(kind<11.5){base=vec3(.42,.44,.48);gloss=.51;L+=.25;}
  else if(kind<12.5){
    base=vec3(.06,.12,.18);gloss=.64;rough=.012;
  } else if(kind<13.5){base=vec3(.93,.204,.013);L=.67;gloss=.11;}
  else if(kind<14.5){base=vec3(.025,.028,.033)*step(.68,fract(local.y*38.));gloss=.06;}
  else{base=vec3(.012,.016,.019);gloss=.16;rough=.025;}
  vec3 env=probe(R,rough);
  vec3 reflected=outdoorEnv>.5?gloss*(.18+.84*F5)*env:gloss*(.27+.66*F)*env;
  vec3 c;
  if(outdoorEnv>.5){
    // Warm sunlit afternoon diffuse + soft hemisphere bounce + dual-layer clearcoat sun glint
    float wrapSun=clamp(direct*.84+.16,0.,1.);
    vec3 sunTint=mix(vec3(.74,.82,.94),vec3(1.05,.98,.88),smoothstep(0.,.70,direct));
    vec3 paintBase=(kind<1.5)?base*(.76+.28*pow(ndv,.65)):base;
    float sunGlint=(kind<1.5||kind>1.5&&kind<3.5||kind>9.5&&kind<12.5)?pow(nh,mix(200.,26.,rough))*gloss*1.55:0.;
    c=paintBase*max(.14,L*(.78+.22*wrapSun))*sunTint+reflected+vec3(1.32,1.24,1.08)*sunGlint;
    // Deep crisp grounding AO under rocker panels & wheel wells
    c*=.40+.60*smoothstep(.04,.44,p.y);
  }else{
    // Cool fluorescent edge light, dark below the rocker panels.
    c=base*max(.09,L)+reflected;
    c*=.44+.56*smoothstep(.045,.47,p.y);
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`
// Small atlas shared by the fleet. Synthetic labels are derived from stall
// positions; they remain stable across camera changes and scene restarts.
let plates
function plateSheet(){
  if(plates)return plates
  if(typeof document==='undefined'){
    plates=new T.DataTexture(new Uint8Array([12,39,147,255]),1,1)
  }else{
    const canvas=document.createElement('canvas')
    canvas.width=300;canvas.height=64*64
    const c=canvas.getContext('2d')
    for(let i=0;i<64;i++){
      c.save()
      c.translate(0,(63-i)*64);c.scale(1,64/96)
      const green=i>=32
      const grad=c.createLinearGradient(0,0,0,96)
      grad.addColorStop(0,green?'#f8ffff':'#0951bf')
      grad.addColorStop(1,green?'#67eb8b':'#092d99')
      c.fillStyle=grad;c.fillRect(0,0,300,96)
      c.strokeStyle=green?'#163634':'#dcecff';c.lineWidth=3;c.strokeRect(6,6,288,84)
      c.fillStyle=green?'#0c1922':'white';c.textAlign='center';c.textBaseline='middle'
      c.font='bold 47px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'
      c.fillText('沪',32,47,39)
      c.font='bold 60px Arial,sans-serif'
      c.fillText('A',70,49,36);c.fillText('·',96,46,19)
      const num=(green?'D':'')+('HCEGKSVR'[i%8])+String((1349+i*327)%10000).padStart(4,'0')
      for(let j=0;j<num.length;j++)c.fillText(num[j],107+(j+.5)*177/num.length,50,163/num.length)
      for(const x of [98,216])for(const y of [12,84]){
        c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fillStyle='#b5c6ce';c.fill()
      }
      c.restore()
    }
    plates=new T.CanvasTexture(canvas)
    plates.colorSpace=T.SRGBColorSpace
    plates.anisotropy=2
  }
  plates.needsUpdate=true;return plates
}
function material(color,w,h,l,id,suv){
  const uniforms={...T.UniformsUtils.clone(T.UniformsLib.fog),paint:{value:new T.Color(color)},
    dimensions:{value:new T.Vector3(w,h,l)},plates:{value:plateSheet()},outdoorEnv:envMode,sunDirW:worldLight.sunDirW,
    signalState:{value:new T.Vector2()},id:{value:id},mirrorView:{value:0},panorama:{value:+(suv||id%3===0)}}
  return new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,fog:true})
}

function shell(){
  const positions=[], surfaces=[]
  function tri(k,a,b,c){ positions.push(...a,...b,...c); surfaces.push(k,k,k) }
  function quad(k,a,b,c,d){ tri(k,a,b,c); tri(k,a,c,d) }
  function strip(k,a,b){for(let i=1;i<a.length;i++)quad(k,a[i-1],b[i-1],b[i],a[i])}
  function box(k,x,y,z,w,h,l){
    const a=[],b=[]
    for(const [u,v] of [[1,1],[-1,1],[-1,-1],[1,-1],[1,1]]){
      a.push([x+w*u/2,y+h*v/2,z-l/2]); b.push([x+w*u/2,y+h*v/2,z+l/2])
    }
    strip(k,a,b)
    quad(k,...a); quad(k,...b)
  }
  function build(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('surface',new T.Float32BufferAttribute(surfaces,1))
    g.computeVertexNormals()
    // Curved highlights on the panels, crisp edges at trim and paint joints.
    // The mirrored half has the opposite winding, so orient normals together.
    const normals=g.attributes.normal, joints=new Map()
    for(let i=0;i<surfaces.length;i++){
      if(surfaces[i]!==PAINT && surfaces[i]!==GLASS)continue
      const key=surfaces[i]+'/'+positions.slice(i*3,i*3+3).join('/')
      const n=new T.Vector3().fromBufferAttribute(normals,i)
      const cluster=joints.get(key)||[]
      cluster.push({i,n}); joints.set(key,cluster)
    }
    for(const cluster of joints.values())for(const {i,n} of cluster){
      const out=new T.Vector3()
      for(const {n:b} of cluster){
        const dot=n.dot(b)
        if(Math.abs(dot)>.83)out.addScaledVector(b,Math.sign(dot))
      }
      out.normalize()
      normals.setXYZ(i,out.x,out.y,out.z)
    }
    return g
  }
  return {tri,quad,strip,box,build}
}

function tyre(mesh,x,y,z,s,r,width){
  const {quad,tri,strip}=mesh
  const at=(a,rad,t)=>[x+(t-.025)*s*width/.67,y+Math.cos(a)*rad*r,z+Math.sin(a)*rad*r]
  const ring=(rad,t)=>Array.from({length:21},(_,i)=>at(i*Math.PI/10,rad,t))
  strip(RUBBER,ring(.70,-.31),ring(.97,-.31))
  strip(RUBBER,ring(.97,-.31),ring(1,.25))
  strip(RUBBER,ring(1,.25),ring(.93,.319))
  strip(RUBBER,ring(.93,.319),ring(.75,.33))
  strip(RIM,ring(.75,.33),ring(.69,.34))
  strip(DARK,ring(.69,.34),ring(.20,.318))
  strip(RIM,ring(.20,.346),ring(.135,.36))
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5
    quad(RIM,at(a-.22,.18,.35),at(a+.22,.18,.35),at(a+.19,.704,.345),at(a+.080,.704,.345))
    quad(METAL,at(a-.12,.24,.34),at(a+.06,.24,.34),at(a-.06,.704,.339),at(a-.142,.704,.34))
    tri(DARK,at(a,.14,.36),at(a+.629,.14,.36),at(0,0,.36))
  }
}
function build({w,l,wb,rear,h,suv,track,rearTrack=track,noHousing},r,width){
  const mesh=shell(), {tri,quad,strip,box}=mesh
  const front=l/2-rear-wb, back=l/2-rear, ax=w/2
  const stations = [
    // longitudinal fraction, half width, beltline height
    [-.5,.77,.46],[-.492,.87,.488],[-.47,.95,.518],[-.43,.988,.549],
    [-.32,1,.556],[-.206,1,.584],[-.18,1,.596],[.26,1,.637],
    [.36,1,.671],[.45,.987,.67],[.49,.91,.645],[.5,.792,.625]
  ]
  const profile=z=>{
    const t=z/l
    for(let j=1;j<stations.length;j++){
      const [u,x,y]=stations[j-1], [v,q,p]=stations[j]
      if(t<=v+1e-6){
        const f=(t-u)/(v-u)
        return [(x+(q-x)*f)*ax,(y+(p-y)*f)*h]
      }
    }
  }
  const arch=r+.042
  const nodes=stations.map(([z])=>z*l)
  for(const c of [front,back]) for(let i=0;i<=12;i++) nodes.push(c+arch*Math.cos(i*Math.PI/12))
  nodes.sort((a,b)=>a-b)
  const base=.16, shoulder=zz=>{const [x,y]=profile(zz);return [x*.908,y,zz]}
  const hood=zz=>{const [x,y]=profile(zz);return [x*.68,y+.032,zz]}
  const mid=zz=>[0,hood(zz)[1]+.012,zz]
  for(const s of [-1,1]){
    const side=([x,y,z])=>[s*x,y,z]
    let prev
    for (const z of nodes) {
      const [x,y]=profile(z)
      const dist=Math.min(Math.abs(z-front),Math.abs(z-back))
      const gap=dist<=arch+1e-6
      const bottom=gap?r+Math.sqrt(Math.max(0,arch*arch-dist*dist)):base
      const shellY=Math.max(bottom+.01,y-.14)
      const sec=[
        [x*.90,base,z],[x*.971,base+.032,z],[x*.973,base+.105,z],
        [x*.996,Math.max(base+.12,bottom),z],[x*.984,(shellY+Math.max(base+.12,bottom))*.5,z],[x,shellY,z],[x*.985,y-.065,z],
        shoulder(z),hood(z),mid(z)
      ].map(side)
      if (prev){
        if(!gap || !prev.gap){
          strip(DARK,prev.sec.slice(0,2),sec.slice(0,2))
          strip(PAINT,prev.sec.slice(1,4),sec.slice(1,4))
        } else {
          const inner=p=>[p[0]*.74,p[1],p[2]]
          quad(DARK,prev.sec[3],sec[3],inner(sec[3]),inner(prev.sec[3]))
          const edge=p=>[p[0]+s*.003,p[1]+.023,p[2]]
          quad(suv?RUBBER:PAINT,prev.sec[3],sec[3],edge(sec[3]),edge(prev.sec[3]))
        }
        strip(PAINT,prev.sec.slice(3),sec.slice(3))
      }
      if(z===nodes[0] || z===nodes.at(-1)){
        for(let j=1;j<sec.length;j++)tri(PAINT,[0,base,z],sec[j-1],sec[j])
      }
      prev={sec,gap}
    }
    // Upper greenhouse: shared vertices keep the body, roof and glazing flush.
    const overhead = [
      [-.230,.00,1],[-.219,.036,.998],[-.057,.823,.862],[-.019,.948,.844],
      [.046,.99,.822],[.186,1,.82],
      ...(suv||l<4.35?[[.354,.968,.818],[.407,.90,.835],[.461,.10,.992],[.466,0,1]]
             :[[.234,.944,.817],[.258,.86,.846],[.403,.054,.99],[.414,0,1]])
    ]
    let prior
    const rows=[]
    overhead.forEach(([u,f,xp],i)=>{
      const z=u*l, [x,y]=shoulder(z), top=y+f*(h-y-.052)
      const sx=x*xp, sy=y+.881*(top-y)
      const row=[
        [x,y,z],[x*.995+(sx-x)*.69,sy,z],[sx,top,z],
        [sx*.966,top+f*.02,z],[sx*.922,top+f*.034,z],
        [sx*.54,top+f*.049,z+f*(i<4?-.018:.018)],[0,top+.052*f,z+f*(i<4?-.023:.023)]
      ].map(side)
      if(prior){
        const k=i>=2 && i<=(suv||l<4.35?8:7)?GLASS:PAINT
        strip(k,prior.slice(0,2),row.slice(0,2))
        strip(PAINT,prior.slice(1,5),row.slice(1,5))
        strip([2,3,7,8].includes(i)?GLASS:PAINT,prior.slice(4),row.slice(4))
        const offset=(p,oy,ox)=>[p[0]+s*ox,p[1]+oy,p[2]]
        quad(METAL,offset(prior[0],0,.002),offset(row[0],0,.002),offset(row[0],.015,.002),offset(prior[0],.015,.002))
        quad(DARK,offset(prior[1],0,.004),offset(row[1],0,.004),offset(row[1],-.018,.012),offset(prior[1],-.018,.012))
      }
      prior=row; rows.push(row)
    })
    for(const i of [4,6]){
      const [a,b]=rows[i], width=i===4?.090:.040
      quad(DARK,[a[0]+.009*s,a[1],a[2]-width/2],[b[0]+.009*s,b[1],b[2]-width/2],
        [b[0]+.009*s,b[1],b[2]+width/2],[a[0]+.009*s,a[1],a[2]+width/2])
    }
    // Narrow nonreflective cowl trim under the windscreen.
    const low=rows[1].slice(4)
    const wiper=low.map(([x,y,z],i)=>[x,y+.015,z-.008])
    strip(DARK,wiper,wiper.map(([x,y,z],i)=>[x,y+.033,z+.044]))
    const glazed=rows[3].slice(4)
    strip(DARK,glazed,glazed.map(([x,y,z])=>[x,y+.004,z+.013]))
    for (const f of [-.143,.046,.236]){
      const z=f*l, y=profile(z)[1], line=[
        [ax*.912,y,z],[ax*.982,y-.065,z],[ax*1.002,y-.14,z],[ax*1.001,.48,z],[ax*.997,.27,z-.036]
      ].map(side)
      strip(RUBBER,line,line.map(([x,y,z])=>[x,y,z+.005]))
      if (f>0) box(METAL,s*ax*.997,y-.114,z-.14,.029,.03,.163)
    }
    // A softly rounded mirror housing. Its extremity is exactly .1355 m
    // beyond the nominal body and the mirror centre matches optics.js.
    if(!noHousing){
      const z=-.125*l, y=h*.674
      box(DARK,s*(ax-.064),y-.052,z,.175,.052,.063)
      const contour=(scale,depth,from=0)=>Array.from({length:9},(_,i)=>{
        const a=(i+from)*Math.PI/8
        return [s*(ax+.034+.1015*scale*Math.cos(a)),y+.067*scale*Math.sin(a),z+depth]
      })
      for(const top of [0,8]){
        const rim=contour(1,.032,top),end=contour(.95,.067,top)
        strip(DARK,rim,end)
        strip(top?DARK:PAINT,rim,contour(.77,-.047,top))
        strip(top?DARK:PAINT,contour(.77,-.047,top),contour(.07,-.066,top))
        strip(GLASS,end,contour(0,.061,top))
      }
      box(LED,s*(ax+.075),y-.005,z-.055,.092,.011,.004)
    }
    // Separate lens housings, projector modules, LED blades and reflectors.
    // All bumper details share the body recess, keeping the parking length.
    const panel=(k,pts,thickness=.012)=>{
      const upper=pts.map(([x,y,z])=>[x*s*ax,y*h,z*l])
      strip(k,upper,upper.map(([x,y,z])=>[x,y-thickness,z]))
    }
    function bezel(x,y,z,rad){
      const ring=(r,d)=>Array.from({length:11},(_,i)=>[
        s*(ax*x+Math.cos(i*Math.PI/5)*r),y*h+Math.sin(i*Math.PI/5)*r,z*l-d])
      strip(METAL,ring(rad,.003),ring(rad*.79,.006))
      strip(LENS,ring(rad*.79,.006),ring(.001,.012))
      strip(LED,ring(rad*.70,.008).slice(1,5),ring(rad*.54,.009).slice(1,5))
    }
    const grille=[
      [0,.435,-.503],[.317,.437,-.503],[.407,.402,-.503],
      [.425,.270,-.503],[.358,.228,-.503],[0,.228,-.503]
    ].map(([x,y,z])=>[s*ax*x,h*y,z*l])
    for(let i=1;i<grille.length;i++)
      tri(GRILLE,[s*ax*.18,h*.316,-.502*l],grille[i-1],grille[i])
    tri(GRILLE,[s*ax*.18,h*.316,-.502*l],grille.at(-1),grille[0])
    strip(METAL,grille,grille.map(([x,y,z])=>[x*.962,y*.932+h*.022,z-.001]))
    for(let i=1;i<6;i++){
      const x=s*(.067+i*.048)*ax
      if(suv)box(METAL,x,h*.332,-l*.504,.014,h*.175,.009)
      else box(DARK,s*.18*ax,h*(.236+i*.03),-l*.503,.36*ax,.009,.009)
    }
    panel(LAMP,[[.405,.457,-.502],[.773,.468,-.502],[.91,.49,-.487],[.977,.514,-.458]],.133)
    panel(LED,[[.411,.446,-.504],[.772,.458,-.504],[.91,.48,-.489],[.977,.504,-.46]],.016)
    panel(METAL,[[.437,.381,-.503],[.757,.390,-.503],[.886,.407,-.49]],.009)
    panel(AMBER,[[.879,.465,-.494],[.929,.476,-.485]],.039)
    for(const x of [.512,.636,.74])bezel(x,.417+(x-.51)*.032,-.503,x<.6?.037:.03)
    panel(VENT,[[.584,.318,-.502],[.774,.309,-.502],[.913,.333,-.489]],.154)
    panel(METAL,[[.591,.212,-.503],[.774,.218,-.503],[.913,.244,-.49]],.012)
    panel(LED,[[.694,.264,-.504],[.814,.267,-.501]],.016)
    panel(DARK,[[0,.193,-.502],[.755,.193,-.502],[.911,.219,-.491]],.086)
    panel(BLACK,[[0,.577,.502],[.796,.583,.502],[.929,.605,.49],[1,.610,.438]],.116)
    if(!suv)panel(TAIL,[[0,.565,.503],[.796,.571,.503],[.93,.593,.492],[1,.598,.44]],.022)
    else panel(TAIL,[[.48,.568,.503],[.796,.571,.503],[.93,.593,.492],[1,.598,.44]],.042)
    panel(TAIL,[[.505,.527,.504],[.806,.536,.504],[.93,.563,.493],[.993,.58,.452]],.029)
    panel(TAIL,[[.9,.57,.496],[.935,.575,.491]],.054)
    panel(LED,[[.456,.508,.504],[.678,.514,.504]],.012)
    panel(METAL,[[0,.489,.503],[.74,.499,.503]],.009)
    panel(TAIL,[[.615,.246,.503],[.775,.25,.503],[.912,.267,.49]],.026)
    panel(DARK,[[0,.203,.503],[.76,.203,.503],[.924,.245,.49]],.105)
    panel(METAL,[[.38,.204,.504],[.741,.204,.504]],.011)
    box(METAL,s*.53,.204,.50*l,.18,.049,.039)
    box(DARK,s*.53,.204,.505*l,.154,.03,.014)
    // Boot shut line, bonnet edge and stamped body ridges.
    for(const [a,b] of [[-.50,-.198],[.394,.50]]){
      if(a>0&&(suv||l<4.35))continue
      const seams=nodes.filter(t=>t>=a*l&&t<=b*l).map(t=>{
        const [x,y]=hood(t)
        return [s*x,y+.003,t]
      })
      strip(RUBBER,seams,seams.map(([x,y,z])=>[x+s*.004,y,z]))
    }
    if(suv||l<4.35){
      const rail=rows.slice(3,8).map(row=>row[4])
      const edge=rail.map(([x,y,z],i)=>[x,y+([0,.017,.017,.017,0][i]),z])
      const inner=edge.map(([x,y,z])=>[x-s*.049,y,z])
      if(suv){
        strip(DARK,rail,edge)
        strip(METAL,edge,inner)
        strip(DARK,inner,rail.map(([x,y,z])=>[x-s*.049,y,z]))
      }
      const [u,v,z]=rows[7][4]
      quad(BLACK,[0,v,z],[u,v,z],[u,v+.025,z+.126],[0,v+.025,z+.126])
      panel(TAIL,[[0,v/h+.014,z/l+.026],[.22,v/h+.014,z/l+.026]],.012)
    }
  }
  box(DARK,0,.236,0,w*.79,.20,l*.90)
  box(METAL,0,.213,-l*.5,w*.68,.018,.037)
  box(METAL,0,h*.446,-l*.504,.083,.039,.024)
  box(METAL,0,h*.615,l*.5,.107,.032,.03)
  for(const s of [-1,1]){
    const y=h*(s>0?.396:.319)
    box(DARK,0,y,s*(l*.5+.022),.473,.154,.025)
    box(PLATE,0,y,s*(l*.5+.037),.443,.139,.007)
  }
  const result=mesh.build()
  // Recess the end panels by 4 cm: badges, plates and bumper all stay
  // within the simulated footprint, including on shorter hatchbacks.
  const pos=result.attributes.position
  for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i), inset=Math.min(1,Math.max(0,(Math.abs(z)-.444*l)/(.056*l)))
    const cap=Math.min(1,Math.max(0,(Math.abs(pos.getX(i))/ax-.30)/.6))
    const bow=cap*cap*(z<0?.071:.049)
    pos.setZ(i,z-Math.sign(z)*inset*(.0405+bow))
  }
  return result
}

// Synthetic registrations. Slot 0 is the learner, rows 1–31 are assigned
// by the physical stall. The second half of the atlas is for EVs.
export function registrationIndex({ev,x,z}){
  const slot=z==null?0:8+Math.round(x/(Math.abs(z)>7?6.5:2.75))+(z>0?16:0)
  return (ev?32:0)+Math.max(0,Math.min(slot,31))
}
const contactGeometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
// Metric coordinates keep all four contact patches under their own wheel,
// despite front/rear track and overhang differences between models.
const contactMaterial=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{steering:{value:new T.Vector2()},axles:{value:new T.Vector4()},wheels:{value:new T.Vector4()}},
  vertexShader:`varying vec2 v;
    void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;
    uniform vec4 axles,wheels;
    uniform vec2 steering;
    float contactPatch(vec2 p,float angle,float width){
      float c=cos(angle),s=sin(angle);
      vec2 d=abs(mat2(c,s,-s,c)*p)-vec2(width*.43,.063);
      return 1.-smoothstep(0.,.18,length(max(d,0.)));
    }
    void main(){
      vec2 metric=v*wheels.zw;
      vec2 p=vec2(abs(metric.x),metric.y);
      float tyre=max(contactPatch(p-axles.xy,metric.x<0.?steering.x:-steering.y,wheels.x),contactPatch(p-axles.zw,0.,wheels.y));
      vec2 edge=abs(metric)-wheels.zw*vec2(.24,.331);
      float d=length(max(edge,0.));
      float shadow=.47*(1.-smoothstep(.02,.45,d))+.47*(1.-smoothstep(.06,.77,d));
      gl_FragColor=vec4(.002,.004,.006,max(tyre*.99,shadow));
      #include <colorspace_fragment>
    }`
})
const cloneMod=car=>{
  const src=localCars.get(car.id),out=new T.Group()
  for(const obj of src.children)out.add(obj.clone(true))
  const dim=src.userData.dimensions
  if(dim)out.scale.set(car.w/dim.w,car.h/dim.h,car.l/dim.l)
  const source=[],copies=[]
  src.traverse(o=>source.push(o))
  out.traverse(o=>copies.push(o))
  for(const name of ['left','right'])out.userData[name]=copies[source.indexOf(src.userData[name])]||new T.Group()
  return out
}
export function makeCar(car={}){
  const {id:kind,x=0,z=0,w=1.82,l=4.66,wb=2.74,rear=.94,h=1.48,color=0xeef3f6,suv=false,noHousing=false,track=w-(suv?.27:.25),rearTrack=track}=car
  const r=car.tireRadius||(suv?.355:.32), width=tireWidth(car), rearWidth=tireWidth(car,true)
  const key=[kind,w,l,wb,rear,h,suv,track,rearTrack,noHousing,r,rearWidth].join('/')
  if(!cars.has(key)){
    const mod=kind&&unpack(car)
    const body=mod||(kind?cnBody(car,r):build({w,l,wb,rear,h,suv,track,rearTrack,noHousing},r,rearWidth))
    cars.set(key,{body,imported:!!mod})
  }
  function wheelMesh(width) {
    const key=r+'/'+width
    if(!wheels.has(key)){
      const m=shell()
      tyre(m,0,0,0,1,r,width)
      wheels.set(key,m.build())
    }
    return wheels.get(key)
  }
  const id=registrationIndex(car)
  const group = new T.Group(), finish = material(color,w,h,l,id,suv)
  const {body,imported}=cars.get(key)
  const local=localCars.has(kind)
  if(local){
    const mod=cloneMod(car)
    group.add(mod)
    group.userData.left=mod.userData.left;group.userData.right=mod.userData.right
    finish.dispose()
  }else{
  group.userData.signal=(reverse,braking)=>{
    finish.uniforms.signalState.value.set(+!!reverse,+!!braking)
  }
  group.add(new T.Mesh(body,finish))
  if(imported){
    finish.uniforms.mirrorView.value=noHousing?1:0
    finish.uniforms.panorama.value=0
    const extra=shell()
    for(const dir of [-1,1]){
      const height=h*(dir<0?.319:.396)
      const z=dir*(l/2-.004)
      extra.box(7,0,height,z-dir*.022,.467,.164,.041)
      extra.box(8,0,height,z,.443,.139,.006)
    }
    group.add(new T.Mesh(extra.build(),finish))
  }
  for(const s of [-1,1]){
    const tire=new T.Mesh(wheelMesh(width),finish)
    tire.scale.x=s
    tire.position.set(s*track/2,wheelLoad(car).hub,l/2-rear-wb)
    group.userData[s<0?'left':'right']=tire
    group.add(tire)
    const rearWheel=new T.Mesh(wheelMesh(rearWidth),finish)
    rearWheel.scale.x=s
    rearWheel.position.set(s*rearTrack/2,wheelLoad(car,true).hub,l/2-rear)
    group.userData[s<0?'rearLeft':'rearRight']=rearWheel
    group.add(rearWheel)
  }
  }
  const contact=new T.Mesh(contactGeometry,contactMaterial)
  contact.scale.set(w*1.61,1,l*1.29)
  contact.position.y=.004
  contact.name='Wheel contact'
  contact.onBeforeRender=()=>{
    contactMaterial.uniforms.steering.value.set(-group.userData.left.rotation.y,-group.userData.right.rotation.y)
    contactMaterial.uniforms.axles.value.set(track/2,l/2-rear-wb,rearTrack/2,l/2-rear)
    contactMaterial.uniforms.wheels.value.set(width,rearWidth,contact.scale.x,contact.scale.z)
    contactMaterial.uniformsNeedUpdate=true
  }
  group.add(contact)
  return group
}
