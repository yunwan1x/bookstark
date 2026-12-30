import {cockpitDoorZ,exits,upperDoor} from '../sim/walk.js'
import {upperDoors} from '../sim/a380-cabin.js'

// Metres relative to each deck floor. The liner panels in passenger,
// upper-deck and a380-cabin all advance towards +Z. The 747 main doors
// stand in front of intact panels, so their cases must occlude the glass.
const pitch=.666,forePitch=.68,join=-29.3,foreSlope=.134/.862
const radius=.00463 // same solar disc as sky-sampling.js
function rows(wide,upper){
  if(!upper)return {
    start:-26.95,count:wide?71:77,width:2.975,sill:.72,height:.862,slope:0,
    doors:exits,gap:wide?.57:0,doorX:2.839,halfX:.0635,halfZ:.507,
    nose:wide?-32.7:-35.42,curve:wide?.87/3.4**2:1.017/6.12**2
  }
  // On the hump the first two panels and the last two are solid liners.
  return {
    start:wide?-26.234:cockpitDoorZ(false)+2*pitch,count:wide?69:24,
    width:wide?2.766:2.38,sill:.635,height:.835,slope:(wide?.276:.256)/.835,
    doors:wide?upperDoors:[upperDoor],gap:wide?.81:.74,
    doorX:wide?2.363:1.958,halfX:wide?.044:.0305,halfZ:wide?.545:.555
  }
}
const decks=[rows(false,false),rows(true,false),rows(false,true),rows(true,true)]
const layout=(wide,upper)=>decks[(wide?1:0)+(upper?2:0)]

// cabinWindows uses a .482 square UV region beginning at .009. The
// rounded cut-out is centred at (.25,.243), slightly below panel centre.
// Fuse the UV mapping and rim distance into two scales in metres.
const mid=(.243-.009)/.482,scaleZ=.482*.99/.098,scaleY=.482*1.51/.151
const flatZ=.59*.99,flatY=.73*1.51,corner=.396
function nearDoor(doors,z,reach){
  return Math.abs(z-doors[0])<reach||doors.length>1&&
    (Math.abs(z-doors[1])<reach||Math.abs(z-doors[2])<reach)
}

// Trace towards the source. Only the liner, its cut-outs and the door
// cases are tested here. Material angle, sunlight colour and transmission
// through weather are applied by the caller.
function trace(x,y,z,sun,deck){
  if(y<-.01||y>deck.sill+deck.height)return 0
  const len=Math.hypot(sun.x,sun.y,sun.z)
  if(!(len>1e-6))return 0
  const dx=sun.x/len,dy=sun.y/len,dz=sun.z/len
  const h=y-deck.sill,wall=deck.width-deck.slope*h
  // For a steep ray both sloped walls can intersect. Pick the nearer one.
  let side=wall*dx+x*deck.slope*dy<0?-1:1
  let ny=deck.slope,nz=0,incidence=side*dx+ny*dy
  if(Math.abs(x)>wall+.001)return 0
  // A ray parallel to the straight fuselage can meet the tapered nose.
  // Test the join without dividing by the transverse component, then
  // choose the side reached at the nose, not the sign of the heading.
  const fore=deck.nose!==undefined&&(z-join)*incidence+(wall-side*x)*dz<0
  let t,step=pitch,start=deck.start,count=deck.count
  if(fore){
    if(dz<0)side=(z-deck.nose)*dx-x*dz<0?-1:1
    // The first-class liner follows a parabola made of five or nine
    // planar facets. Find the candidate analytically, then intersect the
    // actual facet so an oblique ray still meets the edge of the pane.
    const k=deck.curve,u=z-join,a=k*dz*dz,b=side*dx+foreSlope*dy+2*k*u*dz
    const c=2.976-side*x-foreSlope*h-k*u*u,det=b*b+4*a*c
    if(det<=0||a===0&&b<0)return 0
    const root=Math.sqrt(det)
    const guess=b>=0?2*c/(root+b):(root-b)/(2*a)
    const left=Math.floor((u+guess*dz)/forePitch)*forePitch,right=left+forePitch
    ny=foreSlope
    nz=k*(left+right)
    incidence=side*dx+ny*dy+nz*dz
    if(incidence<.001)return 0
    t=(2.976+k*left*right-side*x-ny*h-nz*u)/incidence
    step=forePitch
    start=deck.nose
    count=(join-start)/step
  }else{
    if(incidence<.001)return 0
    t=(wall-side*x)/incidence
  }
  if(t<=.001)return 0
  const v=h+t*dy
  if(v<=0||v>=deck.height)return 0
  const station=(z+t*dz-start)/step
  if(station<0||station>=count)return 0
  const index=Math.floor(station)
  if(!fore&&deck.gap&&nearDoor(deck.doors,start+(index+.5)*step,deck.gap))return 0
  if(side*dx>.001&&side*x<deck.doorX+deck.halfX){
    const drift=dz/(side*dx)
    if(nearDoor(deck.doors,z+(deck.doorX-side*x)*drift,deck.halfZ+deck.halfX*Math.abs(drift)))return 0
  }
  const qz=(station-index-.5)*scaleZ,qy=(v/deck.height-mid)*scaleY
  const rz=Math.max(0,Math.abs(qz)-flatZ),ry=Math.max(0,Math.abs(qy)-flatY)
  const r=Math.hypot(rz,ry)
  if(r>=2*corner)return 0
  if(!r)return 1
  // Project the angular radius onto the rounded edge's local gradient.
  // Limit a grazing footprint to one opening and retain a small filter
  // at contact so a nearby moving edge does not sparkle.
  const gz=Math.sign(qz)*rz*scaleZ/(step*r),gy=Math.sign(qy)*ry*scaleY/(deck.height*r)
  const along=(gz*dz+gy*dy)/incidence
  const blur=Math.min(corner,.018+radius*t*Math.hypot(along,gz-along*nz,gy-along*ny))
  const f=Math.max(0,Math.min(1,.5+.5*(corner-r)/blur))
  return f*f*(3-2*f)
}

export function windowLight(point,dir,wide=false,upper=false){
  return trace(point.x,point.y,point.z,dir,layout(wide,upper))
}

// A rider shares one material. Average the face and the two shoulders,
// so a narrow beam moving over a shoulder does not switch the whole body
// on. Position estimates use the seated skeleton in captain.js.
export function riderWindowLight({x,z,upper,scale=1},dir,wide=false){
  const deck=layout(wide,upper),shoulder=.195*scale,y=.55+.632*scale
  return .5*trace(x,.55+.81*scale,z-.075*scale,dir,deck)+
    .25*trace(x-shoulder,y,z,dir,deck)+.25*trace(x+shoulder,y,z,dir,deck)
}

const gl=n=>n.toFixed(10)

// Only open spans contribute to the broad pool of reflected sky on the
// seats and liner. Compute them once from the same stations as the direct
// rays. The 747 has real glazing behind some of its opaque exit cases.
export function daylightRows(wide,upper){
  const d=layout(wide,upper),spans=[]
  if(!upper)spans.push([d.nose,join])
  const block=Math.max(d.gap,d.halfZ)
  let begin
  for(let i=0;i<=d.count;i++){
    const a=d.start+i*pitch
    if(i===d.count||nearDoor(d.doors,a+.5*pitch,block)){
      if(begin!==undefined)spans.push([begin,a])
      begin=undefined
    }else begin??=a
  }
  return spans
}

// Approximate the diffuse field of the side windows. The windows stop
// at the doors. Their individual pools blend with distance from the wall.
// No per-window mesh, light or texture. The falloff is a visual fit, not
// an illuminance measurement. A small amount of side light bounces down
// from the warm lining even when the electrical strips are off.
function diffuseWindows(wide,upper){
  const deck=layout(wide,upper)
  const spans=daylightRows(wide,upper)
  const distances=spans.map(([a,b])=>
    '('+gl((b-a)/2)+'-abs(z-('+gl((a+b)/2)+')))')
  const span=distances.reduce((a,b)=>'max('+a+','+b+')')
  return `
    vec2 windowSpill(vec3 p,float shift){
      float height=p.y-${gl(deck.sill+mid*deck.height)};
      float z=p.z+shift*height;
      float across=${gl(deck.width)}-abs(p.x)-${gl(deck.slope)}*(p.y-${gl(deck.sill)});
      float phase=(z-(${gl(deck.start)}))/${gl(pitch)};
      ${upper?'':`
      if(z<${gl(join)}){
        float dz=z-(${gl(join)});
        across-=dz*dz*${gl(deck.curve)};
        phase=(z-(${gl(deck.nose)}))/${gl(forePitch)};
      }`}
      float d=max(.0,across);
      float reach=.16+.37*min(d,1.6);
      float opening=smoothstep(-reach,reach,${span});
      float r2=d*d+height*height;
      float edge=abs(fract(phase)-.5);
      float lobe=1.-smoothstep(.08,.5,edge);
      float pool=mix(lobe,.44,smoothstep(.045,1.35,r2));
      return vec2(opening*pool,opening/(1.+2.2*r2));
    }
  `
}

export function cabinSunShader(wide=false,upper=false){
  const d=layout(wide,upper)
  const door=(z,reach)=>d.doors.length===1?`abs((${z})-(${gl(d.doors[0])}))<${reach}`:
    `any(lessThan(abs(vec3(${z})-vec3(${d.doors.map(gl).join(',')})),vec3(${reach})))`
  return diffuseWindows(wide,upper)+`
    float windowLight(vec3 roomPoint,vec3 localSun){
      float h=roomPoint.y-${gl(d.sill)},power2=dot(localSun,localSun);
      if(roomPoint.y<-.01||h>${gl(d.height)}||power2<=1e-12)return 0.;
      vec3 ray=localSun*inversesqrt(power2);
      float wall=${gl(d.width)}-${gl(d.slope)}*h;
      float side=wall*ray.x+roomPoint.x*${gl(d.slope)}*ray.y<0.?-1.:1.;
      vec3 liner=vec3(side,${gl(d.slope)},0.);
      float incidence=dot(liner,ray);
      if(abs(roomPoint.x)>wall+.001)return 0.;
      float t;
      float spacing=${gl(pitch)},start=${gl(d.start)},count=${gl(d.count)};
      ${upper?'':`
      bool fore=(roomPoint.z-(${gl(join)}))*incidence+(wall-side*roomPoint.x)*ray.z<0.;
      if(fore){
        if(ray.z<0.)side=(roomPoint.z-(${gl(d.nose)}))*ray.x-roomPoint.x*ray.z<0.?-1.:1.;
        liner.x=side;
        float k=${gl(d.curve)},u=roomPoint.z-(${gl(join)});
        float a=k*ray.z*ray.z,b=side*ray.x+${gl(foreSlope)}*ray.y+2.*k*u*ray.z;
        float c=2.976-side*roomPoint.x-${gl(foreSlope)}*h-k*u*u;
        float det=b*b+4.*a*c;
        if(det<=0.||(a==0.&&b<0.))return 0.;
        float root=sqrt(det);
        float guess=b>=0.?2.*c/(root+b):(root-b)/(2.*a);
        spacing=${gl(forePitch)};
        float first=floor((u+guess*ray.z)/spacing)*spacing,last=first+spacing;
        liner.yz=vec2(${gl(foreSlope)},k*(first+last));
        incidence=dot(liner,ray);
        if(incidence<.001)return 0.;
        t=(2.976+k*first*last-dot(liner,vec3(roomPoint.x,h,u)))/incidence;
        start=${gl(d.nose)};
        count=${gl((join-d.nose)/forePitch)};
      }else`}
      {
        if(incidence<.001)return 0.;
        t=(wall-side*roomPoint.x)/incidence;
      }
      if(t<=.001)return 0.;
      float v=h+t*ray.y,station=(roomPoint.z+t*ray.z-start)/spacing;
      if(v<=0.||v>=${gl(d.height)}||station<0.||station>=count)return 0.;
      ${d.gap?`if(${upper?'':'!fore&&'}${door('start+(floor(station)+.5)*spacing',gl(d.gap))})return 0.;`:''}
      if(side*ray.x>.001&&side*roomPoint.x<${gl(d.doorX+d.halfX)}){
        float drift=ray.z/(side*ray.x);
        float doorZ=roomPoint.z+(${gl(d.doorX)}-side*roomPoint.x)*drift;
        float reach=${gl(d.halfZ)}+${gl(d.halfX)}*abs(drift);
        if(${door('doorZ','reach')})return 0.;
      }
      vec2 q=vec2(fract(station)-.5,v/${gl(d.height)}-${gl(mid)})*vec2(${gl(scaleZ)},${gl(scaleY)});
      vec2 rim=max(abs(q)-vec2(${gl(flatZ)},${gl(flatY)}),vec2(0.));
      float r=length(rim);
      if(r>=${gl(2*corner)})return 0.;
      if(r==0.)return 1.;
      vec2 g=sign(q)*rim*vec2(${gl(scaleZ)}/spacing,${gl(scaleY/d.height)})/r;
      vec3 grad=vec3(0.,g.yx);
      grad-=liner*(dot(grad,ray)/incidence);
      float blur=min(${gl(corner)},.018+${gl(radius)}*t*length(grad));
      return 1.-smoothstep(-blur,blur,r-${gl(corner)});
    }
  `
}
