import * as T from 'three'
import {sideLight as pane} from './deck-framing.js'

const unit=x=>Number.isFinite(x)?T.MathUtils.clamp(x,0,1):0
const deficit=(dew,glass)=>Number.isFinite(dew-glass)?T.MathUtils.clamp(dew-glass,-12,12):0

// Two simulated points on the inner laminate. Temperature determines
// the shape of the cold margin, deposited water determines the extinction.
// A film can therefore remain on warm glass after the dew point has fallen.
export function paneMist(){
  const water=new T.Vector4(),thermal=new T.Vector4(),size=new T.Vector2()
  const uniforms={dewWater:{value:water},dewProfile:{value:thermal},dewSize:{value:size}}
  return {uniforms,sync(state,airbus){
    const c=state?.glassClimate,legacy=state?.mist
    water.set(unit(c?.fogCentre??legacy),unit(c?.fogEdge??legacy),unit(c?.flow),unit(c?.heat))
    const mid=deficit(c?.dew,c?.pane),rim=deficit(c?.dew,c?.edge)
    // Approximate lateral conduction length in metres, including a narrow
    // residual band under the seal as the middle warms up.
    const span=.041+.058*T.MathUtils.smoothstep(rim,-1.8,1.5)+.061*T.MathUtils.smoothstep(mid,-3,1.1)+.025*water.y
    // A fan cannot clear a densely wetted centre just by spinning up.
    // Local relief grows as the simulated deposit actually evaporates.
    thermal.set(mid,rim,span,.12+.88*T.MathUtils.smoothstep(1-water.x,.08,.86))
    // Retainer extents less the glass inset in windowAssembly. These are
    // nominal sizes for the projected pilot views, not aircraft data.
    if(airbus)size.set(1.53*.884,1.22*.884)
    else size.set(1.315*.834,1.14*.834)
    return Math.max(water.x,water.y)>.005
  }}
}

// Same optical field on either side of the glass. The small-scale terms
// are variations in droplet density anchored to the pane, not moving rain.
export const mistOptics=`
  uniform vec4 dewWater;
  uniform vec4 dewProfile;
  uniform vec2 dewSize;
  float dewPatch(vec2 p){
    vec2 i=floor(p),f=fract(p);
    vec4 x=fract((i.x+vec4(0.,1.,0.,1.))*.2371);
    vec4 y=fract((i.y+vec4(0.,0.,1.,1.))*.4937);
    vec4 h=fract(173.1*x*y+9.37*x+37.13*y);
    h=fract(h*(1.+h)*97.7);
    f=f*f*(3.-2.*f);
    vec2 rows=mix(h.xz,h.yw,f.x);
    return mix(rows.x,rows.y,f.y)-.5;
  }
  // U runs outboard from the centre post. V rises from the sill.
  float mistTransmission(vec2 uv,vec2 edge,float pixel,float side,float pathLength){
    if(max(dewWater.x,dewWater.y)<=.005)return 1.;
    vec2 m=uv*dewSize+vec2(2.83,1.31)*side;
    float resolved=1.-smoothstep(.009,.045,pixel);
    float cloud=0.,grain=0.;
    if(resolved>0.){
      cloud=resolved*(dewPatch(m*vec2(6.9,5.3))+.57*dewPatch(m*23.));
      grain=(1.-smoothstep(.0018,.0053,pixel))*dewPatch(m*151.);
    }
    // Heat can escape to either retainer. Combine both margins at a
    // corner instead of tracing a hard rectangular inset around the glass.
    vec2 cold=exp(-max(vec2(0.),edge-.013+cloud*.026)/dewProfile.z);
    cold*=1.-smoothstep(vec2(.24),vec2(.5),min(uv,1.-uv));
    float border=1.-(1.-cold.x)*(1.-cold.y);
    float surplus=mix(dewProfile.x,dewProfile.y,border)+.51*cloud;
    float wet=smoothstep(-.67,.78,surplus);
    float w=clamp(border*(.91+.55*wet)+.14*wet*smoothstep(.05,.32,border),0.,1.);
    float film=mix(dewWater.x,dewWater.y,w);
    // The demist outlet under each pane washes its lower middle first.
    // Only actual lagged flow and foil heating enter the optical response.
    float height=clamp(uv.y,0.,1.);
    float slot=abs(uv.x-.49+.052*cloud);
    float jet=(1.-smoothstep(.11,.34+.105*height,slot))*(1.-.94*smoothstep(.06,.93,height));
    film*=(1.-.74*jet*dewWater.z*dewProfile.w)*(1.-.19*(1.-border)*dewWater.w);
    float tau=film*(1.13+.17*wet+.16*border+.28*cloud+.24*grain);
    return exp(-tau*pathLength);
  }`

// Project the photographed captain and overview openings into local pane
// coordinates. The existing depth-writing lining still clips the outlines,
// instruments and pillars. This one mesh sits just inside the rubber blades.
const pilotFragment=mistOptics+`
  varying vec2 framePx;
  uniform float mistOverview,mistPortrait;
  uniform vec3 mistSky,mistCabin;
  vec3 captainGlass(float x,float y,float side){
    float post=mix(1434.-.60*y,1703.-.87*y,side);
    float outer=mix(45.+.265*y,2300.-.4*y,side);
    float u=(x-post)/(outer-post);
    float head=.094*(x-675.)+4.*smoothstep(770.,1160.,x);
    float sill=443.+40.*(1.-smoothstep(214.,393.,x))-20.*smoothstep(842.,1024.,x);
    return vec3(u,head,sill);
  }
  void main(){
    float x=framePx.x,y=framePx.y;
    float side,u,head,sill;
    if(x<0.||x>1672.||(mistOverview>.5&&(x<60.||x>1585.))){
      // Adjacent un-wiped side lights use the same inner laminate state.
      // Match the sloping header and sill of the outboard window reveals.
      side=step(836.,x);
      float d=abs(x-836.)-836.;
      float corner=min(${pane.head}.,${pane.rightHead}.+max(0.,d)*${pane.cornerSlope});
      head=mix(mix(${pane.head}.,corner,side),${pane.wideHead}.,mistOverview)+${pane.headSlope}*d;
      sill=mix(mix(${pane.left}.,${pane.right}.,side),mix(${pane.wideLeft}.,${pane.wideRight}.,side),mistOverview)+${pane.sillSlope}*d;
      if(mistOverview>.5){
        head=max(head,mix(${pane.leftPost}.-d*${pane.leftSlope},${pane.rightPost}.-d*${pane.rightSlope},side));
        float jamb=mix(-54.,-75.,side);
        u=(d-jamb)/(${pane.to}.-jamb);
      }else if(side>.5){
        // The right pane continues past the plate. Avoid a false cold
        // margin and a jump in the fog texture along the former edge.
        vec3 seam=captainGlass(1672.,y,side);
        u=mix(seam.x,1.,d/${pane.to}.);
        head=mix(seam.y,head,smoothstep(0.,64.,d));
        sill=mix(seam.z,sill,smoothstep(0.,64.,d));
      }else{
        float jamb=${pane.from}.+${pane.jambSlope}*(sill-y);
        u=(d-jamb)/(${pane.to}.-jamb);
      }
    }else if(mistOverview>.5){
      side=step(830.,x);
      float post=mix(787.+.077*(y-162.),868.-.11*(y-163.),side);
      float outer=mix(71.+.452*(y-138.),1542.-.358*(y-145.),side);
      head=mix(138.+.0335*(x-71.),163.-.0267*(x-868.),side);
      u=(x-post)/(outer-post);
      sill=318.+5.*smoothstep(.08,.33,u)+26.*smoothstep(.33,.45,u)
           +7.*smoothstep(.51,.82,u)+53.*smoothstep(.83,1.02,u);
    }else{
      side=step(1570.-.744*y,x);
      vec3 glass=captainGlass(x,y,side);
      u=glass.x;head=glass.y;sill=glass.z;
      if(mistPortrait>.5)head=max(0.,head);
    }
    vec2 uv=vec2(u,(sill-y)/(sill-head));
    vec2 edge=min(uv,1.-uv)*dewSize;
    vec2 p=uv*dewSize;
    float pixel=max(length(dFdx(p)),length(dFdy(p)));
    float mask=smoothstep(-.045,-.012,min(edge.x,edge.y));
    float clearFraction=mistTransmission(uv,edge,pixel,2.*side-1.,1.);
    vec3 light=mistSky*(.91+.16*clamp(uv.y,0.,1.))+mistCabin;
    gl_FragColor=vec4(light,mask*(1.-clearFraction));
    #include <colorspace_fragment>
  }`

export function cockpitMist(base,lining){
  const mist=paneMist(),sky=new T.Vector3(),cabin=new T.Vector3(),overview={value:0}
  const portrait={value:0},extended={value:0}
  const z=-86,k=1-z/base,top=-76,bottom=505
  const plane=new T.PlaneGeometry(1672*k,(bottom-top)*k)
  const glass=new T.Mesh(plane,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{...mist.uniforms,mistSky:{value:sky},mistCabin:{value:cabin},mistOverview:overview,
      mistPortrait:portrait,mistSides:extended},
    vertexShader:`varying vec2 framePx;
      uniform float mistPortrait,mistSides;
      void main(){
        vec3 p=position;
        framePx=vec2(1672.*uv.x,mix(${bottom}.,${top}.,uv.y));
        if(mistPortrait>.5){
          // The lining already carries the portrait bow and both posts.
          // Reproject it to the inside of the glass, keeping the original
          // aperture UVs for the temperature and condensate profiles.
          framePx.y=941.*(1.-uv.y);
          p.xy*=${k}/(1.-p.z/${base.toFixed(1)});
          p.z=0.;
        }else if(mistSides>.5){
          p.x*=1.8;
          framePx.x=836.+(framePx.x-836.)*1.8;
          // At the back of the left window the sill slopes below the
          // central plane. Extend down without stretching the front pane.
          float extra=(1.-uv.y)*${(pane.left+pane.sillSlope*pane.to+12-bottom).toFixed(2)};
          p.y-=extra*${k};
          framePx.y+=extra;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:pilotFragment
  }))
  const offset=(470.5-(top+bottom)/2)*k
  glass.position.set(0,offset,z)
  glass.name='Inner windshield condensation'
  glass.visible=false
  glass.renderOrder=1.5
  return {glass,update(a,wide,daylight,dusk,tall=false,sides=false){
    const s=a.system,d=s.instruments
    overview.value=+wide
    const follow=!!lining&&!wide&&tall
    portrait.value=+follow
    extended.value=+(sides&&!follow)
    glass.geometry=follow?lining:plane
    glass.position.y=follow?0:offset
    glass.visible=mist.sync(d,a.model==='a380')
    if(!glass.visible)return
    // Incident light supplies the scattered radiance. Removing electrical
    // power can extinguish lamps, never generate or erase condensed water.
    if(a.wet){
      sky.set(.94,.975,1).multiplyScalar(.014+.022*unit(daylight?.ramp)+.025*unit(daylight?.through))
    }else{
      if(daylight?.warm??dusk)sky.set(.56,.405,.284)
      else sky.set(.49,.531,.57)
      sky.multiplyScalar(daylight?.forward??(dusk?.78:1))
    }
    cabin.set(1,.71,.42).multiplyScalar(s.bus?.082*unit(d.dome)+.016*unit(d.flood):0)
  }}
}
