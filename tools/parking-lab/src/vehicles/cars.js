import * as T from 'three'
import {worldLight} from '../rendering/world-light.js'
import {bindDamage,panelDent,paintScuff} from './paint-damage.js'
import {unpack,localCars} from './mod-mesh.js'
import {addFrontLiners} from './front-liners.js'
import {doorGradient,fairPaint} from '../cockpit/door-finish.js'
import {indexStockShell,shareStockDmiShell,stockDmiShell} from './stock-dmi-index.js'
import {cnBody,plateHeight,frontPlateHeight} from './cn-shell.js'
import {wheelLoad} from '../physics/tire-load.js'
import {suspensionFor} from '../physics/suspension.js'
import {hump} from '../physics/speed-hump.js'
import {tireWidth} from '../physics/footprint.js'
import {roadWheel,wheelFinish,wheelSpec,sealSidewall,alloyAtlas,machinedArea} from './alloys.js'
import {isRoadCar} from './road-fleet.js'
import {parkedGlass} from '../scenes/garage/parked-glass.js'
import {turnOpticsGLSL} from './turn-optics.js'
import {lampSampling} from './vehicle-optics.js'
import {su7OpticalGLSL} from './su7-headlamps.js'
import {sealHeadlampGLSL} from './sealdmi-control-lamps.js'
import {dmiShutGLSL} from './sealdmi-panels.js'
import {dmiFritU,dmiFritV,dmiArmTag,dmiPivot} from './sealdmi.js'

// One shared, surface-tagged body mesh plus independent steering knuckles.
// Distances, including plate recesses and tyre contact patches, are metres.
const PAINT=1, GLASS=2, METAL=3, LED=4, TAIL=5, RUBBER=6, DARK=7, PLATE=8
const GRILLE=9, LAMP=10, LENS=12, AMBER=13, VENT=14, BLACK=15
const cars = new Map(), wheels = new Map(), plateGeometry = new Map()
// Like the other entries in cars, these immutable, module-owned bodies
// stay resident for the renderer lifetime. Scene consumers dispose their
// own materials, never either member's shared attributes.
let activeStockDmi

const alloy={value:null},lampMap={value:null},sealLamps={value:null}
const lampFamilies={su7:1,golf:2,b17:3,et5:5,m03:7,sealdmi:8,qinplus:9,yuanplus:10,seagull:11,songplus:12,magotan:13,g28:14,xtrail:15}
export function wheelTexture(wheels,lights,dmi){
  for(const [uniform,image] of [[alloy,wheels],[lampMap,lights],[sealLamps,dmi]]){
    if(!image||uniform.value?.userData.original===image)continue
    uniform.value?.dispose()
    const tex=new T.Texture(uniform===alloy?alloyAtlas(image):image)
    tex.userData.original=image
    tex.colorSpace=T.SRGBColorSpace
    tex.anisotropy=8;tex.needsUpdate=true
    uniform.value=tex
  }
}
const envMode = worldLight.outdoorEnv
export function setOutdoorEnv(on){envMode.value=on?1:0}
const vertexShader = `
${panelDent}
#if defined(SEAL_LAMPS) && defined(SHOWROOM)
varying vec3 panelNormal;
#endif
#ifdef SEAL_LAMPS
varying vec2 lampUV;
#endif
attribute float surface;
uniform vec4 contactPlane;
#ifdef TYRE_CONTACT
uniform vec4 axlePlane,roadLift,deflection,tyreSize;
#ifdef SEAL_LAMPS
uniform vec4 armSine;
#endif
uniform vec4 humpOrigin,humpBasis;
float gateSurface(vec3 point,float road){
  if(humpOrigin.w==0.)return road;
  vec2 d=point.xz-humpOrigin.xz;
  float x=dot(d,humpBasis.yx)*humpBasis.w;
  float t=dot(d,humpBasis.xy*vec2(1.,-1.))*humpBasis.z;
  const float endBlock=${hump.blocks/2},sections=${hump.halfSegments}.;
  if(abs(t)>2.5||abs(x)>endBlock+1.)return road;
  if(abs(t)>=1.||abs(x)>endBlock)
    return dot(contactPlane,vec4(point.x,humpOrigin.y,point.z,1.));
  // Same diagonal and drawing offset as the rubber module mesh.
  float k=t*sections,lip=min(1.,endBlock-abs(x));
  vec2 u=(floor(k)+vec2(0.,1.))/sections;
  vec2 y=1.-u*u;
  float w=x>0.?max(0.,fract(k)+lip-1.):min(fract(k),lip);
  float rise=dot(y*y,vec2(lip-w,w));
  float level=humpOrigin.y+humpOrigin.w*rise+${hump.lift};
  return dot(contactPlane,vec4(point.x,level,point.z,1.));
}
// Translate the lower shoulder along the road normal. Flatten the crown,
// not each individual vertex: drainage grooves keep their original depth.
vec3 loadedTyre(vec3 p,float axle,float hand){
  int i=(axle>0.?2:0)+(hand>0.?1:0);
  vec3 origin=modelMatrix[3].xyz,up=contactPlane.xyz;
  float centre=dot(contactPlane,modelMatrix[3]),height=centre-roadLift[i];
  float r=tyreSize.z,rho=length(position.yz);
  float down=-dot(up,p-origin)/max(.001,rho);
  float weight=smoothstep(.64,.965,down)*smoothstep(tyreSize.w,.953,rho/r);
  // Negative compression means the tyre has lost contact. Preserve the
  // gap instead of stretching an unloaded tyre all the way to the ground.
  float h=height+min(0.,deflection[i]),load=max(0.,deflection[i]);
  float clearance=centre-gateSurface(p,roadLift[i]);
  float crown=min(clearance,down*(h+.26*load));
  // On a short ramp a sloping facet can meet the leading edge of the
  // contact patch before the shoulder blend reaches its full weight.
  float lift=(down*r-crown)*weight;
  if(humpOrigin.w>0.)lift=max(lift,down*rho-clearance);
  p+=up*lift;
  float shoulder=smoothstep(tyreSize.w,.86,rho/r)*(1.-smoothstep(.89,.99,rho/r));
  float bulge=.19*load*shoulder*smoothstep(.66,.985,down);
  return p+sign(position.x)*bulge*modelMatrix[0].xyz;
}
#endif
varying float kind;
varying vec3 eyeLocal;
varying vec3 n,p,eye,local;
#include <fog_pars_vertex>
void main(){
  vec3 vertex=position,axis=normal;
  // Compensate for reflected wheel meshes on lettering only.
  float hand=1.;
  if(surface==16.||surface==17.||surface==20.||surface==6.)
    hand=sign(dot(cross(modelMatrix[0].xyz,modelMatrix[1].xyz),modelMatrix[2].xyz));
  #ifdef SEAL_LAMPS
  lampUV=uv;
  #ifdef TYRE_CONTACT
  // A lower arm pivots about the inboard bushing in the sprung frame.
  // Wheel spin and steering happen independently at the outboard joint.
  if(surface>=6.&&uv.x==0.&&abs(uv.y-${dmiArmTag}./65535.)<.000004){
    int corner=(position.z>0.?2:0)+(position.x>0.?1:0);
    float side=sign(position.x),s=side*armSine[corner],c=sqrt(1.-s*s);
    vec2 origin=vec2(side*${dmiPivot.x},${dmiPivot.y});
    mat2 joint=mat2(c,s,-s,c);
    vertex.xy=origin+joint*(position.xy-origin);
    axis.xy=joint*axis.xy;
  }
  #endif
  if(surface==20.&&length(position.yz)<.031){
    vertex.z*=-hand;
    axis.z*=-hand;
  }
  #endif
  if(surface==22.){
    // Express the road normal in wheel coordinates. Its rotation cancels
    // spin, keeping the bracket fixed to the steered upright on a bank.
    vec2 up=normalize(vec2(dot(contactPlane.xyz,modelMatrix[1].xyz),
                           dot(contactPlane.xyz,modelMatrix[2].xyz)));
    mat2 carrier=mat2(up,vec2(-up.y,up.x));
    vertex.yz=carrier*vertex.yz;axis.yz=carrier*axis.yz;
  }
  #ifdef BODY_DAMAGE
  dentPanel(vertex,axis,surface);
  #endif
  vec4 mvPosition = modelViewMatrix * vec4(vertex,1.);
  p = (modelMatrix * vec4(vertex,1.)).xyz;
  if(surface==6.||surface==16.){
    #ifdef TYRE_CONTACT
    // Rubber trim shares this shader. Its origin is between the axles.
    float axle=dot(axlePlane,modelMatrix[3]);
    if(abs(axle)>.5)p=loadedTyre(p,axle,hand);
    else
    #endif
    p-=contactPlane.xyz*min(0.,dot(contactPlane,vec4(p,1.)));
    mvPosition=viewMatrix*vec4(p,1.);
  }
  gl_Position = projectionMatrix * mvPosition;
  local=position;
  #if defined(SEAL_LAMPS) && defined(SHOWROOM)
  panelNormal=normal;
  #endif
  if(surface==16.||surface==17.)local.z*=hand;
  n = normalize(normalMatrix * axis);
  eye = -mvPosition.xyz;
  eyeLocal=(vec4(cameraPosition-p,0.)*modelMatrix).xyz;
  kind = surface;
  #ifdef SEAL_LAMPS
  // The seal at a door cut is resolved over its painted substrate.
  // Unmarked rubber on tyres, handles, glass and trim stays opaque.
  if(surface==6.&&uv.x>.9999&&uv.y>.9999)kind=1.;
  #endif
  #ifndef SEAL_LAMPS
  if(surface==6.&&uv.y>.99){
    kind=23.;
    local.x=uv.x-.5;
  }
  #endif
  #include <fog_vertex>
}`
const probeShader=`float band(float dist,float radius,float feather) {
  return 1.-smoothstep(radius,radius+feather,abs(dist));
}
// Analytic garage / physical Rayleigh+Mie daylight sky probe: crisp reflections without per-frame cubemap cost.
uniform float outdoorEnv;
uniform float vehicleCloud;
uniform vec3 sunDirW;
#ifdef SHOWROOM
uniform sampler2D location;
#ifdef CABIN_PASS
uniform sampler2D passImage,passBack;
uniform vec2 passSize,passScale;
uniform vec3 passCrop;
#endif
uniform bool outdoorStage;
vec3 courtProbe(vec3 r,float rough){
  // Parallax-corrected equirectangular forecourt. Sample the eye direction
  // projected from the surface, with an ellipsoidal sky and a wider ground.
  vec3 d=normalize(r);
  float t=10.9/max(.001,length(d.xz));
  vec3 hit=p+t*d;
  float az=atan(hit.x,hit.z);
  float elevation=atan((hit.y-1.)*1.29,length(hit.xz));
  vec2 uv=vec2(fract(.203+az*.15915494),.438+elevation*.357);
  float level=.264+9.2*rough;
  vec3 env=textureLod(location,uv,level).rgb;
  float gap=min(uv.x,1.-uv.x);
  if(gap<.038){
    vec3 edge=textureLod(location,vec2(1.-uv.x,uv.y),level).rgb;
    env=mix(env,edge,.5*(1.-smoothstep(0.,.038,gap)));
  }
  env=mix(env,vec3(.81,.887,.911),smoothstep(.867,1.,uv.y));
  env=mix(vec3(.282,.254,.214),env,smoothstep(.003,.167,uv.y));
  float value=dot(env,vec3(.2126,.7152,.0722));
  float high=smoothstep(.16,.812,value);
  float sky=smoothstep(.536,.707,uv.y);
  env=mix(env,vec3(value),.398-.226*sky*high);
  // Reconstruct the high sky / low ground illuminance ratio from the
  // tone-mapped plate, without brightening the darker trees and hedges.
  vec3 daylight=vec3(.98,1.023,1.13);
  env*=mix(vec3(.893,.85,.824),daylight*(1.038+.948*high),sky);
  return env;
}
#endif
vec3 probe(vec3 r, float rough){
  #ifdef SHOWROOM
  if(outdoorStage)return courtProbe(r,rough);
  {
  // Large curved light banks above the turntable and narrow black flags
  // below them. Reflect their position in world space on each curved panel.
  vec3 d=normalize(r);
  float t=min((5.8-sign(d.x)*p.x)/max(abs(d.x),.001),
              (8.6-sign(d.z)*p.z)/max(abs(d.z),.001));
  vec3 q=p+t*d;
  float blur=rough*(t+1.8);
  float flank=band(abs(q.x)-5.8,.025,.16+blur);
  vec3 room=mix(vec3(.039,.045,.051),vec3(.43,.46,.49),smoothstep(1.03,4.6,q.y));
  float skirt=band(q.y-1.53,.074,.035+.29*blur);
  room+=vec3(.44,.49,.54)*skirt*(.15+.85*flank);
  float edge=band(q.y-(2.88+.075*q.z),.58,.068+blur)*band(q.z+1.,5.6,.33+blur);
  room+=mix(vec3(1.,.92,.83),vec3(.84,.95,1.),step(0.,q.x))*flank*edge*1.65;
  room+=vec3(.62,.72,.86)*(1.-flank)*band(q.y-3.12,.82,.31+blur)*band(q.x+1.2,3.31,.33+blur);
  vec2 uv=p.xz+d.xz*(4.3-p.y)/max(.001,d.y);
  float key=band(uv.x+.87,1.95,.26+blur)*band(uv.y+.63,3.76,.42+blur);
  float strip=band(uv.x-2.93,.28,.112+blur)*band(uv.y-.3,4.23,.34+blur);
  vec3 ceiling=vec3(.076,.089,.11)+vec3(1.72,1.76,1.81)*key+vec3(2.3,2.65,2.93)*strip;
  room=mix(room,ceiling,smoothstep(4.1,4.47,q.y));
  vec3 floorCol=mix(vec3(.195,.207,.22),vec3(.473,.49,.515),smoothstep(-.72,-.05,d.y));
  return mix(floorCol,room,smoothstep(-.54,.394,q.y));
  }
  #endif
  if(outdoorEnv>.5){
    vec3 rd=normalize(r);
    #ifdef JOURNEY_SKY
      return streetRadiance(rd,rough,vehicleCloud);
    #else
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
    #endif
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
    vertexShader:`centroid varying vec3 p,albedo,nw;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        nw=normalize(mat3(modelMatrix)*(normal.y<0.?-normal:normal));
        albedo=color;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
      }`,
    fragmentShader:`centroid varying vec3 p,albedo,nw;
      uniform vec3 paint;
      #include <common>
      ${probeShader}
      void main(){
        vec3 eye=normalize(cameraPosition-p);
        vec3 normalW=normalize(nw);
        vec3 r=reflect(-eye,normalW);
        float ndv=clamp(abs(dot(normalW,eye)),0.,1.);
        float fresnel=.04+.96*pow(1.-ndv,5.);
        if(albedo.g<.02){
          float light=.67+.27*max(0.,normalW.y)+.35*fresnel;
          gl_FragColor=vec4((vec3(.005,.006,.007)+.69*albedo)*light,1.);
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
${paintScuff}
#if defined(SEAL_LAMPS) || defined(JOURNEY_LAMPS)
// Share the journey exposure by reference. The garage and the separate
// highway renderer keep their original calibration at fill=1.
uniform vec2 lensExposure;
float lensGain(vec3 view){
  float night=1.-smoothstep(.21,.77,lensExposure.y);
  return night*(.21+.79*smoothstep(.22,.94,-normalize(view).z));
}
#endif
#ifdef SEAL_LAMPS
uniform sampler2D sealLamps;
${sealHeadlampGLSL}
varying vec2 lampUV;
#ifdef SHOWROOM
varying vec3 panelNormal;
#endif
#endif
#ifdef JOURNEY_LAMPS
uniform float journeyBeam;
#endif
uniform vec3 paint,dimensions;
${parkedGlass}
${lampSampling}
#ifdef FAIR_PAINT
${su7OpticalGLSL}
#endif
uniform vec4 contactPlane;
uniform sampler2D plates;
uniform float id,panorama;
uniform vec2 signalState,indicatorState;
${turnOpticsGLSL}
varying float kind;
varying vec3 n,p,eye,local;
#include <common>
#include <fog_pars_fragment>
${probeShader}
${wheelFinish}
${fairPaint}
#ifdef SEAL_LAMPS
${dmiShutGLSL}
#endif
// Millimetres on the original body, scaled with each custom vehicle.
// The scan has raised edges on either side of the door cut and both
// semi-recessed pulls, but no paint masks inside the narrow cavities.
vec3 doorReturns(vec3 c,vec3 pos){
  vec2 zy=pos.zy*vec2(4997.,1440.);
  float bow=max(0.,zy.y-705.);
  float seam=201.+.00104*bow*bow+.126*max(0.,386.-zy.y);
  float gap=abs(zy.x-seam);
  float pixel=clamp(fwidth(zy.x-seam),.32,9.);
  float body=smoothstep(.445,.464,abs(pos.x))*smoothstep(272.,301.,zy.y)*(1.-smoothstep(865.,891.,zy.y));
  float edge=1.-smoothstep(1.35-pixel*.52,2.28+pixel*.52,gap);
  vec3 shaded=c*(1.-.91*edge);
  shaded+=vec3(.022,.021,.019)*exp(-abs(gap-3.8)*.93);
  vec2 q=zy-(zy.x<510.?vec2(22.,794.):vec2(1019.,830.));
  q.y-=.046*q.x;
  vec2 r=abs(q)-vec2(89.,12.);
  float d=length(max(r,0.))+min(0.,max(r.x,r.y))-16.;
  float aa=clamp(fwidth(d)*.51,.48,7.);
  float recess=1.-smoothstep(-.8-aa,.8+aa,d);
  float inside=(1.-smoothstep(-6.-aa,-2.7+aa,d))*smoothstep(1.-aa,4.+aa,-q.y);
  float strip=(1.-smoothstep(-3.8-aa,-1.8+aa,d))*smoothstep(-4.-aa,-2.+aa,q.y);
  float bounce=smoothstep(4.,25.,-q.y);
  vec3 shade=vec3(.004,.007,.009)+c*(.068+.34*bounce+.14*smoothstep(33.,101.,abs(q.x)));
  vec3 pocket=mix(c*.21,shade,inside);
  pocket=mix(pocket,c*(.93+.16*smoothstep(-2.,11.,q.y))+.083*exp(-abs(q.y+.7)*.62),strip);
  pocket+=c*.37*smoothstep(-6.,-2.,d)*smoothstep(3.,21.,-q.y);
  shaded=mix(shaded,pocket,recess);
  return mix(c,shaded,body);
}
void main(){
  vec3 E=normalize(eye), N=normalize(n);
  #ifdef FAIR_PAINT
    N=panelNormal(N,local/dimensions);
  #endif
  N*=dot(E,N)<0.?-1.:1.;
  vec3 normalW=inverseTransformDirection(N,viewMatrix);
  vec3 R=inverseTransformDirection(reflect(-E,N),viewMatrix);
  float F=pow(1.-clamp(dot(E,N),0.,1.),4.);
  vec3 pos=local/dimensions;
  // Only the imported wing-mirror copy needs cutouts. Keep the ordinary
  // opaque vehicle shaders free of discard for early depth rejection.
  #ifdef MIRROR_CUTOUT
  if(pos.z<-.088 && pos.y>.56 && abs(pos.x)>.40)discard;
  #endif
  float up=normalW.y;
  float overhead=cos(1.25664*p.x)+cos(1.56*abs(p.z)+2.60);
  vec3 sDir=outdoorEnv>.5?normalize(sunDirW):vec3(.49,.83,-.26);
  float direct=max(dot(normalW,sDir),0.);
  float L=outdoorEnv>.5?(.26+.28*max(up,0.)+.68*direct+.10*(1.-abs(up))):(.33+.35*up+.17*direct+.075*overhead);
  #ifdef SHOWROOM
  direct=max(dot(normalW,normalize(vec3(-.55,.81,-.51))),0.);
  L=.395+.316*up+.435*direct+.174*pow(abs(normalW.x),2.);
  if(outdoorStage){
    direct=max(dot(normalW,normalize(vec3(.54,.817,-.287))),0.);
    L=.338+.25*up+.322*direct+.182*abs(normalW.x);
  }
  #endif
  vec3 viewW=inverseTransformDirection(E,viewMatrix);
  float nh=max(dot(normalW,normalize(viewW+sDir)),0.);
  float ndv=clamp(dot(E,N),0.,1.);
  float F5=pow(1.-ndv,5.);
  #ifdef SEAL_LAMPS
  const float fritU=${dmiFritU/dmiFritV};
  // A black ceramic print behind glass reflects the same outside light,
  // but never transmits the background or the cabin pass.
  bool dmiTopFrit=abs(kind-15.)<.25&&abs(lampUV.x-fritU)<.0001&&lampUV.y>.9999;
  #else
  const bool dmiTopFrit=false;
  #endif
  vec3 base=paint;
  float gloss=.40, rough=.071;
  // The joint draw contains only metal, rubber, dark trim and grilles.
  // Keep their original lighting; exclude paint, glazing and active optics.
  #ifndef PANEL_TRIM
  if(kind<1.5){
    #ifdef SHOWROOM
    float metallic=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    L+=.016*(metallic-.5);
    #else
    // Anchor flecks to the panel and fade them as the pixel footprint
    // grows. Screen-space glitter would slide along cars in the mirror.
    vec3 span=fwidth(local);
    float nearFlake=1.-smoothstep(.0014,.007,max(span.x,max(span.y,span.z)));
    float metallic=fract(52.982*fract(dot(local,vec3(123.61,87.484,154.03))));
    L+=.018*(metallic-.5)*nearFlake;
    // Resolve the live surroundings along the belt and rolled shoulder.
    // Lower panels stay broad where they reflect the road and rocker.
    float sidePanel=smoothstep(.35,.477,abs(pos.x))*smoothstep(.18,.49,pos.y);
    rough-=.034*sidePanel;
    #endif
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
  else if(kind<2.5||dmiTopFrit){
    float w=abs(pos.x);
    float windshield=1.-smoothstep(.31,.375,w);
    float shade=smoothstep(.58,.80,pos.y);
    if(w>.50){
      base=vec3(.059,.065,.069);gloss=.89;
    }else{
      vec3 opposite=probe(-viewW,.09);
      base=dmiTopFrit?vec3(0.):throughGlass(pos,dimensions,opposite,shade);
      gloss=.72+.21*shade;
      #ifdef SHOWROOM
      gloss*=outdoorStage?.63:.40;
      #endif
    }
    if(lampFamily==8.){
      // The DM-i B pillar and the raked quarter post are solid geometry.
      // Its glass has a gradual density change behind the front seats.
      float side=smoothstep(.31,.40,w);
      float tint=mix(.81,.215,smoothstep(.008,.042,pos.z));
      base*=mix(.92,tint,side);
      base+=vec3(.012,.018,.022)*shade;
      #ifdef CABIN_PASS
      if(cameraPosition.y>0.&&!dmiTopFrit){
        vec2 film=gl_FragCoord.xy/passSize;
        vec4 cabin=texture2D(passImage,film);
        vec2 uv=((film-.5)*passCrop.z+passCrop.xy)*passScale+.5;
        // A ray through both windscreens crosses the tinted rear glass.
        // Only a view square to the front side windows is clear across.
        float across=side*smoothstep(.64,.97,abs(normalize(eyeLocal).x));
        vec3 through=outdoorStage?textureLod(passBack,uv,4.26-2.93*across).rgb:vec3(.43,.49,.535);
        float rear=smoothstep(.018,.042,pos.z);
        float solar=mix(.647,.195,rear)*mix(.71,1.,side);
        through=mix(vec3(.093,.115,.132),through,.314+.686*across);
        through*=mix(.461,1.23,across)*(1.-.705*rear);
        base=vec3(.008,.011,.014)+solar*(cabin.rgb*.93+through*(1.-cabin.a))*vec3(.83,.965,.957);
      }
      #endif
      #ifdef SEAL_LAMPS
      // A-pillar-side frit and the windshield camera, just under the header.
      float fore=(1.-smoothstep(-.035,-.002,pos.z))*(1.-smoothstep(.38,.433,w));
      float shoe=(1.-smoothstep(.059,.067,w+.30*(pos.y-.87)))*
        smoothstep(.875,.881,pos.y+.077*w);
      float edge=smoothstep(.891,.951,pos.y);
      base=mix(base,vec3(.006,.008,.01),max(.73*shoe,.24*edge)*fore);
      #endif
      if(dmiTopFrit)base=vec3(0.);
      gloss*=.73-.26*side;
    }else{
      base*=1.-.72*band(pos.z+.212,.007,.009);
      base*=1.-.65*band(pos.z+.022,.004,.008);
      base*=1.-.72*band(w-.334,.009,.012)*windshield;
    }
    L=.78+.26*max(0.,up);
    rough=.03;
    if(pos.z>.255&&windshield>.5){
      float heater=pos.y*54.;
      base+=.011*band(fract(heater)-.5,.025,.04)*(1.-smoothstep(.16,.57,fwidth(heater)));
    }
  }
  else
  #endif
  if(kind<3.5){
    base=vec3(.29,.33,.37);gloss=.88;rough=.048;
    if(lampFamily==8.&&pos.y>.42&&abs(pos.z)>.44){
      base=vec3(.66,.72,.75);L=.71+.25*direct;
    }
  }
  #ifndef PANEL_TRIM
  else if(kind<4.5){
    base=vec3(.57,.66,.747);gloss=.22;
    // The Golf's silver lower trim runs all the way to the outer lens.
    // Only the recessed cell on the red assembly emits in reverse.
    L=pos.z>.36?.32+(lampFamily==2.?0.:signalState.x*1.35):.49+direct*.26+.11*band(fract(local.x*121.)-.5,.126,.058);
    #ifdef SEAL_LAMPS
    if(pos.z>.35&&pos.y<.41){
      // Body coordinates: +X is vehicle right. Its clear bumper insert
      // alone carries white reversing light; the left is the rear fog.
      L=.32+(pos.x>0.?signalState.x*1.35:0.);
      // Five stepped facets in the clear insert of the bumper lamp.
      vec2 cell=vec2(abs(local.x)-local.y*.16,local.y)*vec2(38.5,221.);
      float cover=1.-smoothstep(.3,.92,fwidth(cell.x));
      float cut=abs(fract(cell.x)-.5);
      float stepLight=cos(6.283*cell.y);
      L+=cover*(.12+.19*cut+.052*stepLight-.23*smoothstep(.415,.497,cut));
      base=vec3(.823,.872,.89);
    }
    #endif
  }
  else if(kind<5.5){
    base=vec3(.61,.007,.003);
    L=.44+.27*band(fract(local.x*48.)-.5,.185,.095);
    #ifdef SEAL_LAMPS
    if(pos.z>.35&&pos.y<.4){
      // Diagonally staggered microprisms. Integrate them into a dark red
      // lens when a cell projects to less than two pixels.
      vec2 facet=vec2(abs(local.x)-local.y,abs(local.x)+local.y)*231.;
      vec2 grad=fwidth(facet);
      float cover=1.-smoothstep(.26,.93,max(grad.x,grad.y));
      vec2 pulse=cos(6.283*facet);
      float flare=pow(max(.0,pulse.x*pulse.y),2.);
      L=.542+.126*direct+.074*cos(34.*local.x)
        +cover*(.108*(pulse.x-pulse.y)+.294*flare-.036);
      base=vec3(.559,.0078,.011);
    }
    #endif
    // The imported meshes group some red and reversing optics into
    // one surface. Keep bumper reflectors dark.
    if(pos.y>.40 && pos.z>.35){
      if(lampFamily>0.&&pos.y<.74){
        base=tailOptics(pos,normalize(eyeLocal),signalState.y);
        L=.81+.29*direct;gloss=.238;rough=.037;
      }else L+=1.47*signalState.y;
      if(lampFamily==1.||lampFamily==2.){
        base=reverseOptics(pos,base,signalState.x);
      }else if(lampFamily!=8.){
        float reverse=band(abs(pos.x)-.282,.042,.004)*signalState.x;
        base=mix(base,vec3(1.97,2.12,2.22),reverse);
      }
      if(signalState.y>.5&&lampFamily!=8.)base+=vec3(.03,.016,.006);
    }
    else gloss=.12;
  }
  #endif
  else if(kind<6.5){base=vec3(.023,.025,.030);gloss=.014;}
  else if(kind<7.5){
    base=vec3(.005,.008,.012);gloss=.031;
    #ifdef SEAL_LAMPS
    if(pos.z<-.45&&abs(pos.x)<.27&&pos.y>.12&&pos.y<.401){
      float slat=band(fract(local.y*105.)-.5,.048,.106);
      float joist=band(fract(local.x*5.18)-.5,.015,.012);
      base+=vec3(.044,.042,.044)*(slat+.43*joist);
      gloss+=.079*slat;
    }
    #endif
  }
  #ifndef PANEL_TRIM
  else if(kind<8.5){
    float front=step(local.z,0.);
    float rear=lampFamily==13.?.274:lampFamily==14.?.473:lampFamily==15.?.418:
      lampFamily==9.?.254:lampFamily==10.?.322:lampFamily==11.?.310:lampFamily==12.?.414:lampFamily==7.?${plateHeight('m03')}:
      lampFamily==8.?${plateHeight('sealdmi')}:.396;
    vec2 q=vec2(sign(local.z)*local.x,local.y-dimensions.y*mix(rear,lampFamily==8.?${frontPlateHeight('sealdmi')}:.319,front));
    q=q/((lampFamily>=8.&&lampFamily<=12.)?vec2(.480,.140):vec2(.443,.139))+.5;
    float row=id+clamp(q.y,.02,.98);
    float t=lampFamily==8.?(id==32.?q.y:(row-32.)/32.):(lampFamily==9.||lampFamily==12.)?(row-32.)/32.:row/64.;
    // Select the province and letter separately. Two models assigned
    // the same sequence can use different prefixes without a larger atlas.
    // Explicit derivatives prevent a dark mip seam at the separator dot.
    vec2 uvPlate=vec2(clamp(q.x,.003,.997),t);
    vec2 plateDx=dFdx(uvPlate),plateDy=dFdy(uvPlate);
    float seq=mod(id,32.);
    if(q.x<.316&&seq>.5){
      float offset=mod(seq-1.+lampFamily*7.,31.)+1.-seq;
      uvPlate.y+=offset/((lampFamily==8.||lampFamily==9.||lampFamily==12.)?32.:64.);
    }
    base=textureGrad(plates,uvPlate,plateDx,plateDy).rgb;
    gloss=.029;L=.94;
  }
  #endif
  else if(kind<9.5){
    // Dark mesh with staggered apertures in the upper and lower intake.
    vec2 grid=local.xy*vec2(35.,55.);
    grid.x+=.5*mod(floor(grid.y),2.);
    float fish=length(fract(grid)-.5);
    base=vec3(.035,.042,.049)*smoothstep(.32,.50,fish);
    gloss=.015+.062*smoothstep(.32,.5,fish);
    #ifdef SEAL_LAMPS
    if(pos.z<-.43&&abs(pos.x)<.391){
      base=vec3(.061,.073,.091);gloss=.37;rough=.146;
    }
    #endif
  }
  #ifndef PANEL_TRIM
  else if(kind<10.5){
    float rib=.5+.5*cos(607.*local.x+114.*local.y);
    float reflector=pow(max(0.,normalW.y),3.);
    base=vec3(.009,.016,.025)+vec3(.055,.062,.078)*(rib*.31+.69*reflector);
    gloss=.23+.08*rib;rough=.042;
    if(lampFamily>=4.&&pos.z>.37){
      float wing=smoothstep(.212,.365,abs(pos.x));
      float optic=pow(.5+.5*cos(483.*local.x+73.*local.z+11.*local.y),4.);
      base=vec3(.008,.009,.015)+vec3(.036,.009,.012)*(.27+optic*.57+reflector*.44)*(.45+.55*wing);
      gloss=.327+.19*reflector;
      rough=.019;
    }
  }
  else if(kind<11.5){base=vec3(.42,.44,.48);gloss=.51;L+=.25;}
  else if(kind<12.5){
    base=vec3(.015,.038,.052)+vec3(.13,.17,.198)*pow(nh,21.);
    gloss=.76;rough=.012;
  } else if(kind<13.5){base=vec3(.93,.204,.013);L=.67;gloss=.11;}
  else if(kind<14.5){
    float blade=fract(local.y*46.+.147*abs(local.x));
    float returnLip=smoothstep(.49,.69,blade)*(1.-smoothstep(.75,.96,blade));
    base=vec3(.004,.005,.006)+vec3(.051,.057,.063)*returnLip;
    gloss=.025+.17*returnLip;
  }
  #endif
  else if(kind<15.5){base=vec3(.012,.016,.019);gloss=.16;rough=.025;}
  #ifndef PANEL_TRIM
  else {
    // Tyre and disc lighting stays aligned with the road as the UVs roll.
    float upright=0.;
    #ifdef SEAL_LAMPS
    upright=clamp((dot(contactPlane,vec4(p,1.))-tyreSize.z)/max(.01,length(local.yz)),-1.,1.);
    #endif
    wheelSurface(kind,local,upright,base,gloss,rough,L);
  }
  if(lampFamily>0.&&pos.z<-.32&&abs(pos.x)>.208&&pos.y>.26&&
      ((kind>9.5&&kind<10.5)||(kind>10.5&&kind<11.5&&(lampFamily==1.||lampFamily==3.)))){
    vec3 optics=lightProjector(pos,normalize(eyeLocal));
    base=mix(base,vec3(.009,.015,.021)+optics*.71,kind<10.5?.70:.91);
    gloss=.369;rough=.027;
  }
  #ifdef SEAL_LAMPS
  if(lampUV.x>.0001&&kind>=9.5&&kind<10.5){
    vec3 view=normalize(eyeLocal);
    float front=step(pos.z,0.);
    vec2 shift=vec2(view.x*sign(pos.x),view.y)*vec2(.005,-.008);
    vec3 lens=texture2D(sealLamps,lampUV-shift).rgb;
    if(front<.5){
      float wing=smoothstep(.093,.265,abs(pos.x));
      float lower=1.-smoothstep(.289,.352,lampUV.y);
      vec3 resin=vec3(.316,.369,.402)*(.13+.68*wing);
      lens=mix(lens,resin,.366*lower);
      lens*=.829+.198*wing;
    }else{
      float edge=smoothstep(.732,.918,lampUV.x)*smoothstep(.491,.641,lampUV.y);
      lens=mix(lens,vec3(dot(lens,vec3(.28,.595,.125))),.89*edge);
      lens*=1.-.202*edge;
    }
    base=lens*(.823+.102*front)+vec3(.006,.009,.013);
    if(front>.5)base=base*(.905+.135*smoothstep(.314,.747,lens.g));
    base+=(.027+.057*front)*pow(nh,28.);
    gloss=.281+.018*front;rough=.047-.012*front;L=.838+.185*direct;
  }
  #endif
  #if defined(SEAL_LAMPS) && defined(SHOWROOM)
    if(outdoorStage&&kind<1.5){
      float hood=smoothstep(.419,.867,up);
      rough+=.165*hood+.096*smoothstep(.398,.482,abs(pos.z));
      rough+=.21*smoothstep(.409,.484,-pos.z)*(1.-smoothstep(.419,.489,pos.y));
      float hip=smoothstep(.185,.401,pos.z)*smoothstep(.218,.352,abs(pos.x));
      rough+=.135*hip+.052*smoothstep(.39,.479,abs(pos.x));
      float drawn=smoothstep(.436,.485,abs(pos.x))*band(pos.y-.391,.142,.123);
      float wings=smoothstep(.118,.221,abs(pos.z));
      rough+=drawn*(.018+.052*wings);
    }
    if(outdoorStage&&kind>=1.5&&kind<2.5){
      // Filter distant overhead lines by the reflected footprint on the curved screen.
      float screen=(1.-smoothstep(-.045,.0,pos.z))*(1.-smoothstep(.326,.402,abs(pos.x)));
      rough+=.133*smoothstep(.143,.307,pos.z)+screen*(.117+.217*smoothstep(.002,.018,length(fwidth(R))));
    }
  #endif
  #if defined(SHOWROOM) && !defined(SEAL_LAMPS)
  if(outdoorStage&&kind<1.5&&gloss>.06){
    // Broaden reflections on tight radii of the decimated wings.
    // The painted panel still carries a sharper edge at a grazing view.
    float spread=smoothstep(.016,.21,length(fwidth(R)));
    rough+=(.084+.146*spread)*(1.-.43*F);
  }
  #endif
  // The reduced Golf shell has long facets across the lower doors
  // and bumper corners. Broaden only their existing reflection sample.
  if(lampFamily==2.&&kind<1.5)rough+=.086*(1.-smoothstep(.47,.62,pos.y));
  // The lacquer follows the SU7 rear haunch through several tight
  // changes of radius. Filter the reflected footprint across the lip.
  if(lampFamily==1.&&kind<1.5){
    float rear=smoothstep(.338,.455,pos.z)*(1.-smoothstep(.702,.795,pos.y));
    rough+=rear*(.15+.057*smoothstep(.26,.47,abs(pos.x)))*(1.-.29*F);
  }
  #endif
  vec3 env=probe(R,rough);
  #ifndef SHOWROOM
  if(outdoorEnv>.5){
    // The street HDR sky peaks at 1.8. An isolated over-range cube
    // texel can stretch across an entire crease. Reconstruct its broad
    // ground/sky contribution; the direct glint is evaluated below.
    float peak=max(env.r,max(env.g,env.b));
    vec3 ambient=mix(vec3(.116,.123,.137),vec3(.52,.586,.673),smoothstep(.03,.67,R.y));
    float threshold=mix(.83,1.85,smoothstep(-.1,.27,R.y));
    // A non-finite texel also poisons arithmetic mix at weight one.
    if(any(isnan(env))||any(isinf(env)))env=ambient;
    else env=mix(env,ambient,smoothstep(threshold,threshold*1.75,peak));
  }
  #endif
  #if defined(SEAL_LAMPS) && defined(SHOWROOM)
  if(dmiTopFrit&&!outdoorStage&&R.z>.001){
    // The opaque print scatters part of the rear studio light bank.
    // Convolve the same room probe towards that bank, rather than
    // adding a glow or allowing the cabin to show through the border.
    float wallX=p.x+R.x*(8.6-p.z)/R.z;
    float bank=band(wallX,2.6,1.);
    if(bank>0.)env=mix(env,probe(R,.16),.48*bank);
  }
  #endif
  float coat=kind<1.5?.149:(kind<2.5||dmiTopFrit)?.187:.085;
  vec3 reflected=outdoorEnv>.5?gloss*(coat+.11+.84*F5)*env:gloss*(.21+.70*F)*env;
  #if !defined(SHOWROOM) && !defined(PANEL_TRIM)
  // Two layers share the existing reflection sample. The clear varnish
  // reflects the incident light; the broader flake response follows the
  // pigment. Preserve the garage's narrow reflected strip lights.
  if(kind<1.5&&gloss>.06){
    float crown=smoothstep(-.19,.46,up);
    float shoulder=smoothstep(.31,.48,abs(pos.x))*smoothstep(.31,.63,pos.y);
    float scatter=(.048+.055*crown+.025*shoulder)*(1.-.39*F);
    vec3 flake=scatter*mix(vec3(1.),sqrt(base),.58);
    vec3 clear=vec3(.052+.656*F5);
    if(outdoorEnv>.5){
      float beltCoat=shoulder*(.036+.052*F)*(1.-.58*crown);
      reflected=env*(clear+flake+beltCoat)*(.58+.82*gloss);
      L*=(.86+.104*crown+.05*shoulder)*(1.-.38*F5-.47*beltCoat);
      L*=1.-vehicleCloud*(.041+.27*direct);
    }else{
      reflected=env*(clear+flake)*(.53+.58*gloss);
      L*=.881+.096*crown+.055*shoulder;
    }
  }else if(kind>=1.5&&kind<2.5&&!dmiTopFrit){
    // The sky strengthens towards grazing incidence as the far window
    // and seat backs recede. Weight the reflected light independently
    // of the transmitted interior, especially along the upper edge.
    float edge=smoothstep(.606,.922,pos.y);
    float grazing=.61*F5+.23*F;
    base*=vec3(.87,.942,.949)*(.98-.74*grazing-.085*edge);
    float sidePane=smoothstep(.312,.405,abs(pos.x))*(1.-smoothstep(.48,.51,abs(pos.x)));
    float outer=outdoorEnv>.5?sidePane*(.033+.032*edge):0.;
    reflected=env*vec3(.893,.964,1.)*((.109+.098*edge)*gloss+outer+grazing*(.44+.43*gloss));
  }
  #endif
  vec3 c;
  if(outdoorEnv>.5){
    // Warm sunlit afternoon diffuse + soft hemisphere bounce + dual-layer clearcoat sun glint
    float wrapSun=clamp(direct*.84+.16,0.,1.);
    vec3 sunTint=mix(vec3(.74,.82,.94),vec3(1.05,.98,.88),smoothstep(0.,.70,direct));
    vec3 paintBase=(kind<1.5)?base*(.76+.28*pow(ndv,.65)):base;
    float sunGlint=(kind<1.5||kind>1.5&&kind<3.5||kind>9.5&&kind<12.5||dmiTopFrit)?pow(nh,mix(200.,26.,rough))*gloss*1.55:0.;
    #ifndef SHOWROOM
    if(kind<2.5){
      sunGlint*=(kind<1.5?.64:.38)*(1.-.93*vehicleCloud);
      #ifdef JOURNEY_SKY
        sunGlint*=smoothstep(.19,.82,vehicleExposure);
      #endif
      sunTint=mix(sunTint,vec3(.895,.931,.956),vehicleCloud*.78);
    }
    #endif
    c=paintBase*max(.16,L*(.78+.22*wrapSun))*sunTint+reflected+vec3(1.32,1.24,1.08)*sunGlint;
    if(kind<1.5)c+=vec3(.014,.017,.019)*(.37+.61*smoothstep(.07,.73,pos.y));
    // Deep crisp grounding AO under rocker panels & wheel wells
    c*=.40+.60*smoothstep(.04,.44,dot(contactPlane,vec4(p,1.)));
  }else{
    // Cool fluorescent edge light, dark below the rocker panels.
    c=base*max(.09,L)+reflected;
    c*=.44+.56*smoothstep(.045,.47,dot(contactPlane,vec4(p,1.)));
  }
  #ifndef PANEL_TRIM
  #ifndef SHOWROOM
  // Compress only paint and glass highlights. Signals, brake lamps,
  // reflectors and retroreflective registrations keep their full output.
  if(kind<2.5)c/=1.+max(c-.66,vec3(0.))*.72;
  #endif
  #ifdef SEAL_LAMPS
  if(kind>15.5){
    float ground=dot(contactPlane,vec4(p,1.));
    float arch=smoothstep(.358,.692,ground)*smoothstep(.213,.307,length(local.yz));
    float inset=1.-smoothstep(-.027,.092,local.x);
    c*=(1.-.57*arch)*(1.-.385*inset);
  }
  #endif
  #ifdef SHOWROOM
  if(kind<1.5){
    float soft=pow(max(0.,dot(normalW,normalize(viewW+vec3(-.466,.836,-.313)))),18.);
    c+=paint*(.24*soft-.12*F)+max(vec3(0.),env-.52)*(.058+.11*F);
    c*=1.-.16*band(pos.y-.195,.08,.115);
  }
  if(outdoorStage){
    float ao=.54+.46*smoothstep(.036,.54,p.y);
    if(kind<1.5){
      float flake=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
      float upper=smoothstep(-.28,.84,up);
      float lower=1.-smoothstep(.11,.472,pos.y);
      float spec=.114+.079*upper+.363*F;
      vec3 diffuse=paint*(.68+.44*upper-.15*F)*L;
      vec3 bloom=max(vec3(0.),env-.52)*.08;
      c=(diffuse+spec*env+bloom)*ao*(1.-.264*lower);
      #ifdef SEAL_LAMPS
        // Pigment darkens at a grazing angle. The clear layer above it
        // catches the horizon even when the basecoat faces away from sun.
        float facing=pow(1.-ndv,2.74);
        float hood=smoothstep(.417,.869,up);
        float rolloff=smoothstep(-.082,.233,up);
        float shoulder=smoothstep(.049,.482,up);
        float flank=smoothstep(.363,.476,abs(pos.x));
        float depth=1.-.56*facing-.103*hood;
        float skirt=1.-smoothstep(-.191,-.047,up);
        float light=mix(.765+.42*rolloff,.34+.714*rolloff+.113*skirt,flank);
        float belt=flank*(1.-smoothstep(.467,.62,pos.y));
        float shadow=.21*belt*(1.-rolloff)*smoothstep(-.19,.01,up);
        vec3 basecoat=paint*light*depth*(.444+.211*direct+.14*abs(normalW.x))*(1.-shadow);
        float reflection=.129+.169*rolloff+.359*facing-.139*hood;
        reflection*=1.-.172*flank*(1.-shoulder);
        // A broad pearlescent layer and a narrow clear reflection.
        vec3 broad=mix(env,vec3(.891,.965,1.03),hood*.394);
        broad=mix(broad,vec3(.765,.84,.926),rolloff*(1.-flank)*.205);
        c=(basecoat+reflection*broad+vec3(.014,.018,.026)*upper)*(.864+.136*ao)*(1.-.196*lower);
        c+=vec3(.051,.062,.075)*shoulder*(1.-hood);
        c*=1.-.154*belt*rolloff;
        c+=vec3(.064,.078,.1)*flank*smoothstep(.51,.628,pos.y)*(1.-rolloff);
        float nose=smoothstep(.421,.478,-pos.z);
        float grille=nose*band(pos.y-.326,.115,.083);
        // The painted strip in the return of the running light is
        // shielded by its projecting lens at grazing angles.
        float inset=band(pos.y-.444-.208*(abs(pos.x)-.248),.021,.034)
          *smoothstep(.222,.307,abs(pos.x))*(1.-smoothstep(.425,.465,abs(pos.x)))
          *smoothstep(.309,.394,-pos.z);
        c+=vec3(.04,.052,.065)*nose*smoothstep(.15,.31,pos.y)*(1.-hood);
        c=mix(c,paint*vec3(.50,.511,.529)+vec3(.019,.021,.024)*upper,.679*grille);
        c=mix(c,paint*vec3(.616,.633,.673)+env*.068+.023*direct,.74*inset);
        // The metallic layer scatters over a wider solid angle than the
        // polished clear coat. Sky light rolls over the shoulder, and the
        // pressed panel beneath it reflects the ground at oblique angles.
        float doors=flank*(1.-smoothstep(.28,.415,abs(pos.z)));
        float beltY=.524+.094*pos.z;
        float wingTop=smoothstep(beltY-.069,beltY+.073,pos.y);
        float skirtLight=smoothstep(.062,.169,up)*(1.-smoothstep(.314,.43,pos.y));
        float grazing=smoothstep(.085,.545,1.-ndv);
        float metallicRim=flank*wingTop*(1.-hood);
        vec3 glacial=vec3(.584,.724,.87);
        c+=glacial*metallicRim*(.131+.139*rolloff);
        c+=glacial*.129*skirtLight*doors;
        c*=1.-.339*doors*grazing*band(pos.y-beltY+.061,.048,.089);
        // Cool metallic roll-off around the belt and warm bounce below.
        // The lower crease catches the ground through the clear layer.
        float depthAlong=1.-smoothstep(.14,.254,abs(pos.z));
        float doorPanel=flank*depthAlong*band(pos.y-.388,.078,.152);
        float pressHeight=.224+.142*(pos.z+.2);
        float depression=band(pos.y-pressHeight,.021,.078);
        float relief=smoothstep(.067,.147,up);
        float flankMetal=band(pos.y-beltY+.058,.017,.123);
        float bounce=depression*relief*(1.-flankMetal);
        vec3 reflectionDoor=clamp(env,vec3(.052),vec3(.417));
        vec3 blue=glacial*(.041+.041*rolloff);
        c=mix(c,c*.681+reflectionDoor*.128+blue*.72,doorPanel);
        c+=glacial*(.075*bounce+.016*relief)*doors;
        c*=1.-.15*doorPanel*flankMetal;
        c+=vec3(.078,.066,.064)*doors*grazing*band(pos.y-.336,.04,.096);
        // Vary the clear reflection by grazing angle and slope. A sharp
        // horizon can be seen through the broader layer at shallow angles.
        float lowerDoor=doors*band(pos.y-.359,.108,.127);
        float rimLight=band(R.y+.24,.025,.156);
        float rake=band(R.y+.012,.041,.157);
        vec3 sheets=mix(env,vec3(.119,.155,.194),.61);
        float pearl=1.-smoothstep(.013,.083,abs(R.y+.049+.12*pos.z));
        c=mix(c,c*.726+sheets*.149+.028*glacial+.018*rimLight,lowerDoor*.52);
        c+=glacial*(.029*pearl+.012*rake)*lowerDoor*grazing;
        c+=glacial*(.137*rolloff+.057*upper)*(1.-flank)*(1.-hood);
        c+=glacial*nose*(1.-flank)*.047;
        // Resolve the sky along the two raised swages using the actual
        // slope across the hood. Follow the panel when the car turns.
        float deck=smoothstep(.215,.257,-pos.z)*smoothstep(.05,.586,up)*
          (1.-smoothstep(.267,.413,abs(pos.x)))*smoothstep(.444,.487,pos.y);
        vec3 sheet=normalize(panelNormal);
        float lateral=sheet.x*sign(pos.x*sheet.y);
        float section=clamp(lateral*4.68,-1.,1.);
        float fall=abs(sheet.z);
        float crest=(.121*section+.042*abs(section))*(1.-smoothstep(.33,.641,fall));
        // Sky exposed above the cowl, diminishing toward the nose. At
        // near-grazing angles use a broad reflection of the sky. Preserve
        // the painted front edge as the reflected sky sweeps across it.
        float cowl=1.-smoothstep(.263,.471,-pos.z);
        vec3 silver=paint*(.644+.103*direct)+vec3(.044,.05,.057);
        silver+=vec3(.82,.884,.944)*(.247*cowl+.052*facing);
        silver+=glacial*crest+.021*env+.014*direct;
        c=mix(c,silver,.951*deck);
        // Light from the horizon is reflected at the edge of the wheel
        // arch and the corners of the bumper, even in soft shade.
        c+=glacial*(.057+.081*up)*flank*smoothstep(.245,.398,abs(pos.z));
      #endif
      c*=.958+.035*flake;
    }else if(kind<2.5||dmiTopFrit){
      float side=smoothstep(.29,.393,abs(pos.x));
      float back=smoothstep(-.011,.046,pos.z);
      c=base*.862+env*(.067+.029*side+.096*F)*(1.-.29*back*side);
      if(lampFamily==8.){
        float pane=smoothstep(.676,.924,pos.y);
        float dark=back*side;
        float skim=pow(1.-ndv,2.);
        float front=(1.-side)*(1.-back);
        float quarter=side*(1.-back);
        vec3 transmission=base*mix(vec3(.683,.799,.81),vec3(.92,.985,1.),side);
        float vs=.027+.087*pane+.102*F;
        float glint=smoothstep(.09,.668,abs(normalize(eyeLocal).x));
        vec3 sky=vec3(.733,.892,.919);
        vec3 haze=sky*(front*(.019+.087*glint+.051*skim+.047*pane)+side*(.019+.089*skim));
        c=transmission+env*mix(vs,.068+.193*skim,side)+haze;
        c+=env*(front*(.011+.049*glint)+.028*quarter);
        c*=vec3(.913,.98,.969)*(1.-.108*dark-.171*(1.-side)*back);
        c=mix(c,transmission+vec3(.239,.296,.304)*(.19+.56*glint+.358*pane),.242*front);
        float backlight=back*(1.-side);
        c=mix(c,vec3(.04,.047,.056)+sky*.142*pane+.318*transmission,.448*backlight);
      }
    }else if(kind<3.5){
      c=.043+env*.86+.136*direct;
      if(lampFamily==8.){
        float end=smoothstep(.406,.442,abs(pos.z));
        float badge=smoothstep(.42,.467,pos.y);
        c=mix(c+.144,vec3(.143+.466*badge)+env*.48+.32*direct,end);
      }
    }
    #ifdef SEAL_LAMPS
    if(kind>9.5&&kind<10.5&&lampUV.x>.0001){
      // A crisp lip and the areas in shadow behind the optical cover.
      c=pow(max(c,vec3(.001)),vec3(1.14))*1.19;
    }
    if(kind>5.5&&kind<7.5&&pos.y<.166&&abs(pos.x)<.426){
      c+=vec3(.029,.028,.027)*(.73+.81*up+.86*direct);
    }
    if(kind>15.5){
      c*=kind<16.5?vec3(.869,.876,.898):vec3(.956,.966,.963);
      if(kind>17.5&&kind<18.5)c*=1.072;
      if(kind>21.5)c*=1.41;
    }
    if(kind>14.5&&kind<15.5&&pos.y<.273&&abs(pos.z)>.454)c+=.006+.019*direct;
    #endif
    #ifdef SEAL_LAMPS
    c*=mix(vec3(.851,.858,.87),vec3(1.084,1.091,1.093),smoothstep(.036,.516,c.g));
    #endif
    c*=vec3(1.018,1.005,.97);
    c=c/(1.+max(vec3(0.),c-.67)*.625);
  }
  #endif
  #ifdef SEAL_LAMPS
  // On the painted header only: retain the body tint on the rolled
  // face and spread its sky reflection, rather than merging it with
  // the sharp reflection of the glass below.
  if(kind<1.5&&lampUV.x==0.&&lampUV.y>0.){
    float roll=lampUV.y*(.46+.54*F5);
    c+=roll*(paint*.15+.117*min(env,vec3(.66)));
  }
  #endif
  #ifdef SEAL_LAMPS
  if(kind<1.5)c*=1.-.91*shutCoverage(pos);
  c=sealLampFinish(c,pos,kind,lampUV,signalState.y,eyeLocal);
  #endif
  #ifdef FAIR_PAINT
  if(kind<1.5)c=doorReturns(c,pos);
  c+=su7FrontHeadlampEmission(local,kind);
  #endif
  #ifdef JOURNEY_LAMPS
  if(journeyBeam>.5){
    float x=abs(pos.x);
    // Golf: two cells on each original clear lens. Remain inboard of
    // the amber blade (which starts at x/w=.306), above the lower grille.
    if(lampFamily==2.&&abs(kind-10.)<.12&&pos.z<-.43){
      vec2 cell=vec2(abs(local.x),local.y);
      float r=length((cell-vec2(.516,.645))/vec2(.030,.043));
      float q=length((cell-vec2(.464,.641))/vec2(.032,.028));
      float dipped=1.-smoothstep(.69,1.,r);
      float highCore=1.-smoothstep(.66,1.,q);
      float core=dipped*.93+highCore*(journeyBeam>1.5?1.31:.12);
      float bowl=1.-smoothstep(.64,2.28,min(r,q));
      c+=vec3(1.,.976,.92)*core+vec3(.91,.974,1.)*lensGain(eyeLocal)*(2.51*core+.28*bowl);
    }
    // Follow the upper edge of each red assembly. Reversing sections
    // keep their white output, and the stop lamp uses the brighter atlas.
    if(abs(kind-5.)<.12&&pos.z>.38&&signalState.y<.5){
      float guide;
      if(lampFamily==1.){
        // Continuous lower strip with a second, shorter upper return.
        float end=smoothstep(.272,.423,x);
        float lower=band(pos.y-(.555+.005*end),.0048,.0037);
        float upper=band(pos.y-(.605-.034*end),.004,.003)*smoothstep(.232,.250,x);
        guide=max(lower,upper);
      }else{
        float end=smoothstep(.384,.447,x);
        guide=band(pos.y-(.626-.063*end),.006,.004);
      }
      c=mix(c,vec3(.71,.009,.004)+.12*c,.94*guide);
    }
  }
  #endif
  #endif
  float turnSide=pos.x<0.?indicatorState.x:indicatorState.y;
  if(turnSide>.5){
    #ifdef FAIR_PAINT
    float lens=pos.z<0.?su7FrontIndicator(pos,kind):turnLens(pos,kind,lampFamily);
    #else
    float lens=turnLens(pos,kind,lampFamily);
    #endif
    #ifdef SEAL_LAMPS
    // Only the two factory-style housing guides carry this untextured
    // metal tag; do not light the door chrome, mirror surface or camera.
    if(abs(kind-3.)<.25&&lampUV.x>.9999&&lampUV.y<.0001)lens=1.;
    #endif
    c=mix(c,vec3(2.9,.535,.009),lens*.94);
  }
  #ifdef BODY_DAMAGE
  c=damagedPaint(c,local,kind,L);
  #endif
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`
// The learner has a separate single-row texture. Keep the registration
// out of the two shared atlases used by bay cars, even for the same model.
const sheets=[]
const driverPlate='皖AFH6913'
function drawDriverPlate(canvas){
  canvas.width=960;canvas.height=280
  const c=canvas.getContext('2d')
  c.scale(2,2)
  const grad=c.createLinearGradient(0,0,0,140)
  grad.addColorStop(0,'#f4fffb');grad.addColorStop(.27,'#e4ffdf');grad.addColorStop(1,'#7cda82')
  c.fillStyle=grad;c.fillRect(0,0,480,140)
  c.beginPath();c.roundRect(6,6,468,128,6)
  c.strokeStyle='#112829';c.lineWidth=4;c.stroke()
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#08191a'
  c.font='800 91px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'
  c.fillText(driverPlate[0],46,66,59)
  c.font='bold 108px Arial,sans-serif'
  for(let j=1;j<driverPlate.length;j++)c.fillText(driverPlate[j],j===1?101:172+(j-2)*53.5,74,43)
  c.beginPath();c.arc(136,70,7,0,Math.PI*2);c.fill()
  for(const x of [128,352])for(const y of [15,125]){
    c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fillStyle='#506563';c.fill()
    c.beginPath();c.arc(x-.8,y-1,4.5,0,Math.PI*2);c.fillStyle='#c4c7bd';c.fill()
  }
}
function plateSheet(plugIn,learner){
  const variant=plugIn&&learner?2:+plugIn
  if(sheets[variant])return sheets[variant]
  let plates
  if(typeof document==='undefined'){
    plates=new T.DataTexture(new Uint8Array([12,39,147,255]),1,1)
  }else{
    const canvas=document.createElement('canvas')
    if(variant===2)drawDriverPlate(canvas)
    else drawFleetPlates(canvas,plugIn)
    plates=new T.CanvasTexture(canvas)
    plates.colorSpace=T.SRGBColorSpace
    plates.anisotropy=12
  }
  plates.needsUpdate=true;sheets[variant]=plates;return plates
}
// Fictional fleet, biased toward local traffic. Reuse the same rows on
// front and rear, with row zero reserved for the selected car.
const prefixes=[
  '沪A','沪B','苏E','沪D','沪A','浙F','沪E','沪F',
  '苏U','沪A','沪B','浙A','沪D','沪G','苏B','沪A',
  '沪F','皖A','沪B','苏A','沪E','沪G','浙B','沪A',
  '沪D','苏F','沪B','沪A','浙E','沪E','沪F','苏E'
]
function drawFleetPlates(canvas,plugIn){
  const first=plugIn?32:0
  canvas.width=300;canvas.height=(64-first)*64
  const c=canvas.getContext('2d')
  for(let i=first;i<64;i++){
    c.save()
    c.translate(0,(63-i)*64);c.scale(1,64/96)
    const green=i>=32
    const grad=c.createLinearGradient(0,0,0,96)
    grad.addColorStop(0,green?'#f8ffff':'#0951bf')
    grad.addColorStop(.31,green?'#e4f7e8':'#1054b5')
    grad.addColorStop(1,green?'#79cd89':'#0a3290')
    c.fillStyle=grad;c.fillRect(0,0,300,96)
    c.strokeStyle=green?'#163634':'#dcecff';c.lineWidth=3;c.strokeRect(6,6,288,84)
    c.fillStyle=green?'#0c1922':'white';c.textAlign='center';c.textBaseline='middle'
    c.font='bold 47px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'
    const prefix=prefixes[i%32]
    c.fillText(prefix[0],32,47,39)
    c.font='bold 60px Arial,sans-serif'
    c.fillText(prefix[1],70,49,36);c.fillText('·',96,46,19)
    const num=(plugIn?'F':green?'D':'')+('HCEGKSVR'[i%8])+String((1349+i*327)%10000).padStart(4,'0')
    for(let j=0;j<num.length;j++)c.fillText(num[j],107+(j+.5)*177/num.length,50,163/num.length)
    for(const x of [98,216])for(const y of [12,84]){
      c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fillStyle='#b5c6ce';c.fill()
    }
    c.restore()
  }
}
function material(color,w,h,l,id,suv,spec,kind){
  const uniforms={...T.UniformsUtils.clone(T.UniformsLib.fog),paint:{value:new T.Color(color)},
    alloy,alloyCentre:{value:spec.centres},tyreSize:{value:spec.sidewall},style:{value:spec.style},tallRoof:{value:+(suv||l<4.35)},
    lampMap,lampFamily:{value:lampFamilies[kind]??0},occupied:{value:0},
    contactPlane:{value:new T.Vector4(0,1,0,0)},
    dimensions:{value:new T.Vector3(w,h,l)},plates:{value:plateSheet(kind==='sealdmi'||kind==='qinplus'||kind==='songplus',kind==='sealdmi'&&id===32)},outdoorEnv:envMode,sunDirW:worldLight.sunDirW,
    vehicleCloud:worldLight.cloudCover,
    signalState:{value:new T.Vector2()},indicatorState:{value:new T.Vector2()},id:{value:id},panorama:{value:+(kind!=='sealdmi'&&!(lampFamilies[kind]>=9)&&(suv||id%3===0))}}
  const defines={}
  if(kind==='sealdmi'){
    uniforms.alloy={value:sealSidewall()}
    uniforms.sealLamps=sealLamps
    uniforms.sealBeamLevel={value:0}
    uniforms.sealRearFog={value:0}
    defines.SEAL_LAMPS=1
  }
  if(kind==='su7'){
    uniforms.su7LightMode={value:0}
    uniforms.doorNormal={value:doorGradient()}
    defines.FAIR_PAINT=1
  }
  return new T.ShaderMaterial({defines,uniforms,vertexShader,fragmentShader,side:T.DoubleSide,fog:true})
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
export function registrationIndex({ev,phev,x,z}){
  const slot=z==null?0:8+Math.round(x/(Math.abs(z)>7?6.5:2.75))+(z>0?16:0)
  return (ev||phev?32:0)+Math.max(0,Math.min(slot,31))
}
const contactGeometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
// Metric coordinates keep all four contact patches under their own wheel,
// despite front/rear track and overhang differences between models.
// Shared with the instanced fleet. Both detail levels use the same
// occlusion at the axles, so changing the body mesh leaves no bright seam.
export const vehicleContactGLSL=`
    float contactPatch(vec2 p,float angle,float width){
      float c=cos(angle),s=sin(angle);
      vec2 d=abs(mat2(c,s,-s,c)*p)-vec2(width*.43,.063);
      return 1.-smoothstep(0.,.18,length(max(d,0.)));
    }
    float vehicleContact(vec2 v,vec4 wheels,vec4 axles,vec2 steering){
      vec2 metric=v*wheels.zw;
      vec2 p=vec2(abs(metric.x),metric.y);
      float tyre=max(contactPatch(p-axles.xy,metric.x<0.?steering.x:-steering.y,wheels.x),contactPatch(p-axles.zw,0.,wheels.y));
      float centre=.5*(axles.y+axles.w);
      vec2 under=vec2(metric.x,metric.y-centre);
      // Tapered footprint of the floor pan. Axles and tyres make distinct
      // darker pools, feathered completely before the decal boundary.
      float lengthScale=abs(under.y)/(wheels.w*.36);
      vec2 e=abs(under)/(wheels.zw*vec2(.272,.359));
      e.x*=1.+.306*lengthScale*lengthScale;
      float pan=pow(e.x,3.25)+pow(e.y,3.25);
      float core=exp(-1.35*pan);
      // Even close to a sill or a bumper, the floor pan blocks much of
      // the diffuse sky. Approximate its rounded outline and a 16 cm gap
      // above the paving. Wheel shadows stay centred on their own axles.
      vec2 halfPan=wheels.zw*vec2(.283,.359);
      vec2 outside=abs(metric)-halfPan+.29;
      float gap=length(max(outside,0.))+min(max(outside.x,outside.y),0.)-.29;
      float underside=.5-.5*gap*inversesqrt(gap*gap+.0256);
      vec2 spotUV=(p-(p.y<centre?axles.xy:axles.zw))/vec2(.31,.465);
      float contact=exp(-dot(spotUV,spotUV));
      float fade=1.-smoothstep(.412,.5,max(abs(v.x),abs(v.y)));
      float shadow=1.-(1.-.379*core)*(1.-.608*underside)*(1.-.741*contact)*(1.-.999*tyre);
      return shadow*fade;
    }`
const contactMaterial=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{steering:{value:new T.Vector2()},axles:{value:new T.Vector4()},wheels:{value:new T.Vector4()}},
  vertexShader:`varying vec2 v;
    void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;
    uniform vec4 axles,wheels;
    uniform vec2 steering;
    ${vehicleContactGLSL}
    void main(){
      gl_FragColor=vec4(.002,.004,.006,vehicleContact(v,wheels,axles,steering));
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
// Compression acts along the road normal, not world Y. The point on the
// road and its normal use the same rebased frame as the body and wheels.
export function alignContact(group,{x,y=0,z,yaw,gradeAngle=0,bankAngle=0}){
  const plane=group.userData.contactPlane
  if(!plane)return
  const across=Math.sin(bankAngle),along=Math.sin(gradeAngle)*Math.cos(bankAngle)
  const a=-Math.sin(yaw)*along-Math.cos(yaw)*across,b=Math.cos(gradeAngle)*Math.cos(bankAngle)
  const c=Math.cos(yaw)*along-Math.sin(yaw)*across
  plane.set(a,b,c,-a*x-b*y-c*z)
  const sn=Math.sin(yaw),cs=Math.cos(yaw)
  group.userData.axlePlane?.set(-sn,0,cs,sn*x-cs*z)
}
const suspensionFrame=new T.Quaternion(),bodyAngles=new T.Euler(),bodyUp=new T.Vector3()
// A road feature lifts each tyre in its own carrier. Keep absolute hub
// heights so repeated mirror draws cannot accumulate suspension travel.
const carriers=['left','right','rearLeft','rearRight']
function rideHeight(group,pose){
  const data=group.userData,ride=pose?.roadRide,support=pose?.support
  if(!ride&&!support&&!data.raised)return
  if(data.humpOrigin){
    if(ride?.hump){
      data.humpOrigin.fromArray(ride.hump)
      data.humpBasis.fromArray(ride.hump,4)
    }else data.humpOrigin.w=0
  }
  for(const mesh of data.sprung)mesh.position.y=ride?.heave||0
  for(let i=0;i<4;i++){
    const wheel=data[carriers[i]]
    wheel.userData.baseY??=wheel.position.y
    const lift=ride?.tyres[i]||0
    const delta=support?.delta[i]??(ride?.hubs?lift-ride.hubs[i]:0)
    wheel.position.y=wheel.userData.baseY+lift-delta
    if(data.roadLift){
      data.roadLift.setComponent(i,lift)
      data.deflection.setComponent(i,data.nominal.getComponent(i)+delta)
    }
  }
  data.raised=!!(ride||support)
}
export function resetSuspension(group){
  for(const mesh of group.userData.sprung||[])mesh.quaternion.identity()
  group.userData.armSine?.setScalar(0)
  rideHeight(group)
}

export function suspendBody(group,pose){
  const {sprung}=group.userData
  if(!sprung)return
  rideHeight(group,pose)
  const q=suspensionFrame.setFromEuler(bodyAngles.set(pose.gradeAngle,-pose.yaw,pose.bankAngle,'YXZ'))
  for(const mesh of sprung)mesh.quaternion.copy(group.quaternion).invert().multiply(q)
  const {armSine}=group.userData
  if(armSine){
    const body=sprung[0]
    bodyUp.set(0,1,0).applyQuaternion(body.quaternion)
    const origin=bodyUp.dot(body.position)
    for(let i=0;i<4;i++){
      const wheel=group.userData[carriers[i]]
      const travel=bodyUp.dot(wheel.position)-origin-(wheel.userData.baseY??wheel.position.y)
      armSine.setComponent(i,T.MathUtils.clamp(travel/(dmiPivot.outer-dmiPivot.x),-.25,.25))
    }
  }
}
export function exteriorBody(car,{showroomMirrorShell=false}={}){
  const {id:kind,w=1.82,l=4.66,wb=2.74,rear=.94,h=1.48,suv=false,noHousing=false,track=w-(suv?.27:.25),rearTrack=track}=car
  const r=car.tireRadius||(suv?.355:.32),rearWidth=tireWidth(car,true)
  const displayMirror=kind==='sealdmi'&&!noHousing&&showroomMirrorShell===true
  const indexed=!displayMirror&&stockDmiShell(car)&&!localCars.has(kind)
  const plainShell=!car.custom&&!localCars.has(kind)&&(kind==='et5'||kind==='m03'||isRoadCar(kind))
  if(indexed&&car.separateFrontWipers===true&&!showroomMirrorShell){
    if(activeStockDmi===undefined){
      const spans=[],full=cnBody({...car,noHousing:false},r,false,spans)
      const pair=shareStockDmiShell(full,spans)
      activeStockDmi=pair?{
        full:{body:pair.full,imported:false},
        cutaway:{body:pair.cutaway,imported:false}
      }:null
    }
    if(activeStockDmi)return noHousing?activeStockDmi.cutaway:activeStockDmi.full
  }
  const key=[kind,w,l,wb,rear,h,suv,track,rearTrack,noHousing,!!car.separateFrontWipers,r,rearWidth].join('/')+
    (displayMirror?'/showroom-mirror':indexed||plainShell?'/indexed':'')
  if(!cars.has(key)){
    const mod=kind&&unpack(car)
    if(kind==='b17'&&mod)addFrontLiners(mod,car,r)
    const body=mod||(kind?cnBody(car,r,displayMirror):build({w,l,wb,rear,h,suv,track,rearTrack,noHousing},r,rearWidth))
    if(!mod&&(indexed||plainShell))indexStockShell(body,!plainShell)
    cars.set(key,{body,imported:!!mod})
  }
  return cars.get(key)
}
export function makeCar(car={},displayOptions){
  const {id:kind,x=0,z=0,w=1.82,l=4.66,wb=2.74,rear=.94,h=1.48,color=0xeef3f6,suv=false,noHousing=false,track=w-(suv?.27:.25),rearTrack=track}=car
  const r=car.tireRadius||(suv?.355:.32), width=tireWidth(car), rearWidth=tireWidth(car,true)
  const spec=wheelSpec(car,r)
  function wheelMesh(width) {
    const key=[r,width,spec.lip,spec.style,spec.wheelFace].join('/')
    if(!wheels.has(key))wheels.set(key,roadWheel(spec,width))
    return wheels.get(key)
  }
  const id=registrationIndex(car)
  const group = new T.Group(), finish = material(color,w,h,l,id,suv,spec,kind)
  const {body,imported}=exteriorBody(car,displayOptions)
  // City traffic is instanced from the stock body. A private replacement
  // may be an arbitrary hierarchy without our surface or lamp attributes.
  const local=!displayOptions?.stockTraffic&&localCars.has(kind)
  if(local){
    const mod=cloneMod(car)
    group.add(mod)
    group.userData.left=mod.userData.left;group.userData.right=mod.userData.right
    finish.dispose()
  }else{
  group.userData.contactPlane=finish.uniforms.contactPlane.value
  if(displayOptions?.bodyDamage)group.userData.bodyDamage=bindDamage(finish)
  const model=displayOptions?.suspension&&suspensionFor(car)
  if(model){
    const half=.5*model.mass*9.80665
    const f=half*model.front/model.frontK,b=half*(1-model.front)/model.rearK
    const nominal=new T.Vector4(f,f,b,b)
    group.userData.nominal=nominal
    finish.defines.TYRE_CONTACT=1
    if(finish.defines.SEAL_LAMPS){
      const value=group.userData.armSine=new T.Vector4(0,0,0,0)
      finish.uniforms.armSine={value}
    }
    for(const [name,value] of Object.entries({axlePlane:new T.Vector4(0,0,1,0),
      humpOrigin:new T.Vector4(0,0,0,0),humpBasis:new T.Vector4(),
      roadLift:new T.Vector4(0,0,0,0),deflection:nominal.clone()})){
      group.userData[name]=value
      finish.uniforms[name]={value}
    }
  }
  if(displayOptions?.filterWheels&&spec.style===4&&!car.custom){
    finish.defines.WHEEL_LANDS=1
    finish.uniforms.lands={value:machinedArea(wheelMesh(width),r*spec.lip)}
  }
  // Compile the additional guides only for the player's two journey shells.
  if(displayOptions?.journeyLamps&&!car.custom&&(kind==='su7'||kind==='golf')){
    finish.defines.JOURNEY_LAMPS=1
    finish.uniforms.journeyBeam=finish.uniforms.su7LightMode||{value:0}
  }
  const u=finish.uniforms,beam=u.sealBeamLevel||u.su7LightMode||u.journeyBeam
  if(beam){
    const exposure=u.lensExposure={value:new T.Vector2(1,1)}
    group.userData.headlampLevel=(level,rearFog=false)=>{
      beam.value=level
      if(u.sealRearFog)u.sealRearFog.value=+(level>0&&!!rearFog)
      if(u.coatLight)exposure.value=u.coatLight.value
    }
  }
  group.userData.signal=(reverse,braking,indicators=0)=>{
    finish.uniforms.signalState.value.set(+!!reverse,+!!braking)
    finish.uniforms.indicatorState.value.set(+(!!(indicators&1)),+(!!(indicators&2)))
  }
  group.add(new T.Mesh(body,finish))
  if(imported){
    if(noHousing)finish.defines.MIRROR_CUTOUT=1
    finish.uniforms.panorama.value=0
    const key=kind+'/'+h+'/'+l
    if(!plateGeometry.has(key)){
      const extra=shell()
      for(const dir of [-1,1]){
        const height=h*(dir<0?.319:.396)
        const z=dir*(l/2-.004)
        extra.box(7,0,height,z-dir*.022,.467,.164,.041)
        // The SU7 intake curves back 54–68 mm behind the lower half of the plate.
        if(kind==='su7'&&dir<0)extra.box(7,0,height,z-dir*.052,.42,.126,.054)
        extra.box(8,0,height,z,.443,.139,.006)
      }
      plateGeometry.set(key,extra.build())
    }
    group.add(new T.Mesh(plateGeometry.get(key),finish))
  }
  group.userData.sprung=group.children.slice()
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
