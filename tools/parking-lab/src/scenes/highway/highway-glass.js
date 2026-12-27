import {laminateGLSL} from '../free/glass-film.js'
import * as T from 'three'
import {overpass} from './highway-junction.js'
import {roadPose} from './highway-sim.js'
import {daylightAt,skySample} from './highway-weather.js'
import {nearestStructure} from './highway-route.js'
import {signs,signPixels,signFaces} from './highway-scenery-materials.js'
import {worldLight} from '../../rendering/world-light.js'
import {paintProbe} from './highway-radiance.js'
import {windscreenPoint,windscreenGrid,pillarProfile,sideWidth} from '../../vehicles/front-shell.js'

// Match the raked windscreen and the taper of the two A-pillars in cabin3d.
// Compute the driver's reflection on the instrument-panel plane in car space.
// The slight tint is intentionally weak so that distant lane paint stays legible.
export function windscreen(car,shade,climate){
  const {w,h,l}=car
  const verts=[],uv=[],index=[],{nx,ny}=windscreenGrid
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const a=(nx+1)*j+i
    verts.push(...windscreenPoint(car,2*i/nx-1,j/ny))
    uv.push(i/nx,j/ny)
    if(j<ny&&i<nx)index.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{...(climate?{cabinAir:climate}:{}),sunDir:worldLight.sunDirW,base:{value:h*.61},rake:{value:.4*l/h},shade,
      dashView:{value:null},dashReady:{value:0},dashTransform:{value:new T.Matrix4()},
      outside:worldLight.outdoorEnv,cabinLight:worldLight.cabinLight,frameSize:{value:new T.Vector2(w,l)}},
    vertexShader:`varying vec2 q;varying vec3 p,eye,ray,surfaceN;
      void main(){
        q=uv;p=position;surfaceN=normal;
        vec4 point=modelViewMatrix*vec4(position,1.);
        ray=point.xyz*mat3(viewMatrix);
        eye=point.xyz*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*point;
      }`,
    fragmentShader:`varying vec2 q;varying vec3 p,eye,ray,surfaceN;
      uniform vec3 sunDir,cabinLight;uniform float base,rake,shade;
      uniform vec2 frameSize;uniform float outside;
      uniform sampler2D dashView;
      uniform float dashReady;
      uniform mat4 dashTransform;
      ${climate?laminateGLSL:''}
      float grain(vec2 a){
        vec3 m=fract(vec3(a.xyx)*vec3(.1031,.11369,.13787));
        m+=dot(m,m.yzx+19.19);
        return fract((m.x+m.y)*m.z);
      }
      void main(){
        vec3 d=normalize(eye);
        vec3 glassNormal=normalize(surfaceN);
        vec3 reflected=reflect(d,glassNormal);
        vec3 hit=p+reflected*max(0.,(p.y-base)/max(.04,-reflected.y));
        float depth=hit.z+.192*frameSize.y;
        float dash=smoothstep(-.025,.013,depth)*(1.-smoothstep(.274,.315,depth));
        float vent=(1.-smoothstep(.012,.023,abs(depth-.078)))*
             (1.-smoothstep(.164,.18,abs(abs(hit.x/frameSize.x)-.213)));
        float rim=min(q.x,1.-q.x);
        float baseBand=q.y-.013-.049*pow(abs(2.*q.x-1.),6.);
        float edge=min(min(rim*1.9,1.-q.y),baseBand);
        float frit=1.-smoothstep(.0,.004,edge);
        float dotMask=1.-smoothstep(.18,.33,length(fract(q*vec2(435.,216.))-.5));
        float grid=max(fwidth(q.x)*435.,fwidth(q.y)*216.);
        frit+=.58*mix(dotMask,.21,smoothstep(.37,.86,grid))*(1.-smoothstep(.004,.028,edge))*(1.-frit);
        // The instrument reflection remains visible when there is no
        // direct sunlight on the glass, including inside a tunnel.
        float sun=pow(max(0.,dot(normalize(ray),sunDir)),12.)*outside*cabinLight.x;
        vec3 bounced=mix(vec3(.106,.152,.15),vec3(.47,.49,.46),dash*(1.-vent*.90));
        vec3 col=mix(bounced+sun*vec3(.40,.29,.14),vec3(.005),frit);
        // A narrow sun-filter strip follows the upper edge of the glass.
        float tint=.53*smoothstep(.856,1.,q.y);
        float ghost=1.-smoothstep(.002,.013,abs(depth-.26));
        col=mix(col,vec3(.018,.118,.146),tint);
        float grazing=pow(1.-abs(dot(d,normalize(vec3(0.,-rake,1.)))),4.);
        float alpha=.014+shade*(.048*dash+.068*sun+.009+.039*ghost+.079*grazing)+frit+.137*tint;
        if(dashReady>.5){
          // The incident ray varies across the double curvature. Project its
          // intersection with the dash into the tangent-plane capture.
          vec4 uw=dashTransform*vec4(hit,1.);
          vec2 uv=.5+.5*uw.xy/max(.01,uw.w);
          vec2 dv=vec2(.0007,.0024);
          vec3 reflection=textureLod(dashView,uv,.38).rgb*.73+textureLod(dashView,uv+dv,.81).rgb*.27;
          // The two laminated interfaces reflect the cabin at very slightly
          // different angles. Attenuate reflections near the black frit.
          float facing=clamp(abs(dot(d,glassNormal)),.0,1.);
          float r=.059+.42*pow(1.-facing,5.);
          vec3 haze=vec3(.030,.052,.061)*(.42+shade);
          vec3 coating=vec3(.002,.004,.005)+sun*vec3(.045,.031,.019);
          vec2 border=min(uv,vec2(1.)-uv);
          float intensity=(.87+.84*shade)*smoothstep(.0,.106,min(border.x,border.y));
          intensity*=1.-smoothstep(.38,.495,abs(hit.x)/frameSize.x);
          intensity*=.24+.76*smoothstep(.016,.18,rim);
          intensity*=.44+.56*dash;
          vec2 uvGlass=q*vec2(1080.,407.);
          vec2 cell=floor(uvGlass);
          float speck=step(.996,grain(cell))*(1.-smoothstep(.04,.45,length(fract(uvGlass)-.5)));
          float streak=length((q-vec2(.524,-.178))*vec2(1.94,1.));
          float trace=1.-smoothstep(.0,.014,abs(streak-1.032));
          float residue=.034*trace+.135*speck+sun*.118;
          float a=r+.038+.138*tint+residue;
          vec3 light=r*reflection*intensity+haze*.031+coating+.15*tint*vec3(.017,.137,.15)
            +residue*vec3(.22,.236,.226)*(.4+shade);
          alpha=mix(a,1.,frit);
          col=mix(light,vec3(.004,.005,.006),frit)/max(.01,alpha);
        }
        ${climate?'mist(col,alpha,q,cabinLight.y,true);':''}
        gl_FragColor=vec4(col,min(1.,alpha));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const pane=new T.Mesh(g,mat)
  pane.name='Laminated front glass'
  pane.raycast=()=>{}
  pane.renderOrder=8
  return pane
}

// A sloping window reflects the top of the doors and the dashboard. Trace a
// ray from the current eye through the real side opening. The reflection
// shifts when the driver turns or moves their seat, including in a stopped car.
export function sidePanes(car,shade,climate){
  const {w,h,l}=car
  const verts=[],uv=[]
  for(const d of [-1,1]){
    const corner=(v,t)=>{
      const y=.62+.326*v
      const post=pillarProfile(car,(y-.61)/.336)
      return [d*(t?sideWidth(car,y*h):post.x),y*h,t?.046*l-.025:post.z+.016]
    }
    for(let row=0;row<9;row++)for(const [v,t] of [[0,0],[0,1],[1,0],[0,1],[1,1],[1,0]]){
      verts.push(...corner((v+row)/9,t))
      uv.push(t,(v+row)/9)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const m=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{...(climate?{cabinAir:climate}:{}),size:{value:new T.Vector3(w,h,l)},shade,sunDir:worldLight.sunDirLocal,lowered:{value:0},
      outside:worldLight.outdoorEnv,cabinLight:worldLight.cabinLight},
    vertexShader:`varying vec3 p,eye;varying vec2 st;
      void main(){
        p=position;st=uv;
        vec4 point=modelViewMatrix*vec4(position,1.);
        eye=point.xyz*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*point;
      }`,
    fragmentShader:`varying vec3 p,eye;varying vec2 st;
      uniform vec3 size,sunDir,cabinLight; uniform float shade,lowered,outside;
      ${climate?laminateGLSL:''}
      void main(){
        float edge=1.-st.y-(p.x<0.?lowered:0.);
        if(edge<0.)discard;
        vec3 d=normalize(eye);
        vec3 n=normalize(vec3(sign(p.x),size.x/size.y*(.08/.35),0.));
        vec3 r=reflect(d,n);
        float t=(p.y-.607*size.y)/max(.01,-r.y);
        vec3 hit=p+r*t;
        float y=hit.z+.192*size.z;
        float width=1.-smoothstep(.417,.44,abs(hit.x)/size.x);
        float fascia=width*smoothstep(.0,.036,y)*(1.-smoothstep(.28,.306,y));
        float vent=(1.-smoothstep(.011,.033,abs(y-.077)))
                    *(1.-smoothstep(.14,.182,abs(abs(hit.x/size.x)-.213)));
        float bright=1.-smoothstep(.002,.009,abs(y-.26));
        float door=1.-smoothstep(.016,.029,abs(abs(hit.x)-.421*size.x));
        float frame=1.-smoothstep(.001,.019,min(min(st.x,1.-st.x),1.-st.y));
        float fres=pow(1.-clamp(dot(d,n),0.,1.),4.);
        float sun=pow(max(0.,dot(sunDir,d)),21.)*outside*cabinLight.x;
        vec3 panel=vec3(.26,.28,.315)*(.84+.92*bright-.77*vent);
        vec3 bounce=mix(vec3(.057,.115,.129),panel,fascia)+door*vec3(.194,.20,.24);
        vec3 c=mix(bounce*shade+vec3(.24,.22,.16)*sun,vec3(.005),frame);
        float opacity=.039+fres*.061+.065*fascia+.049*door+frame*.82;
        if(p.x<0.&&lowered>0.){
          float bevel=1.-smoothstep(.001,.0065,edge);
          float core=1.-smoothstep(.0011,.0062,abs(edge-.006));
          c=mix(c,vec3(.015,.095,.096)*(.25+shade),core);
          c=mix(c,vec3(.36,.54,.53)*(.13+.8*shade),bevel);
          opacity=min(1.,opacity+.33*bevel+.26*core);
        }
        ${climate?`
        vec2 paneUV=vec2(st.x,1.-edge);
        mist(c,opacity,paneUV,cabinLight.y,false);
        sideRain(c,opacity,paneUV+vec2(sign(p.x),0.),cabinLight.y);`:''}
        gl_FragColor=vec4(c,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const pane=new T.Mesh(g,m)
  pane.name='Tapered side glass'
  pane.raycast=()=>{}
  pane.renderOrder=8
  return pane
}

// The wide-angle probe covers the visible front portion of each reflection.
// At grazing angles outside it, sample the sky and nearby overhead geometry.
const coat=skySample+`
uniform sampler2D journeySky,guideSigns;
uniform float skyRotation,daylight,blinkSide,bridgeSkew;
uniform vec4 gantry,bridge;
uniform vec2 roadHeight;
uniform vec4 firstPanel,truckPanel;
vec3 portalReflection(vec3 start,vec3 ray,vec3 col){
  vec2 axis=gantry.zw;
  float depth=dot(gantry.xy-start.xz,axis);
  float t=depth/max(.01,dot(ray.xz,axis));
  if(t>0.&&t<260.){
    vec3 h=start+ray*t;
    vec2 hit=vec2(dot(h.xz-gantry.xy,vec2(-axis.y,axis.x)),h.y-7.22-roadHeight.x);
    bool mainSign=hit.x<1.89;
    vec2 q=vec2((hit.x-(mainSign?-1.875:3.75))/(mainSign?7.38:3.44),hit.y/2.748)+.5;
    vec4 rect=mainSign?firstPanel:truckPanel;
    vec2 box=abs(q-.5);
    float fade=1.-smoothstep(.48,.51,max(box.x,box.y));
    vec3 face=texture2D(guideSigns,rect.xy+clamp(q,.01,.99)*rect.zw,1.2).rgb;
    col=mix(col,face,fade*.94);
  }
  float y=(6.54+roadHeight.y-start.y)/max(.01,ray.y);
  vec2 crossing=start.xz+ray.xz*y-bridge.xy;
  float beam=dot(crossing,bridge.zw)-bridgeSkew*(dot(crossing,vec2(-bridge.w,bridge.z))+7.125);
  float mask=(1.-smoothstep(5.8,6.55,abs(beam)))*(1.-smoothstep(29.,45.,length(crossing)));
  return mix(col,vec3(.092,.083,.075)*(.65+.18*sin(4.*beam)),mask);
}
vec3 motorwayProbe(vec3 p,vec3 ray,vec3 fallback){
  vec2 uv=atmosphereUV(ray,skyRotation);
  vec3 sky=texture2D(journeySky,uv,1.7).rgb*vec3(1.20,1.27,1.36);
  vec3 col=mix(fallback*.58,sky,smoothstep(-.008,.14,ray.y));
  return portalReflection(p,ray,col);
}
`
function atlas([x,y,w,h],dst={value:new T.Vector4()}){
  dst.value.set((x+3)/signPixels,1-(y+h-3)/signPixels,(w-6)/signPixels,(h-6)/signPixels)
  return dst
}
export function vehicleReflections(cabin,player,sideCar,road,car,sky,rotation,probe,skyDrift={value:new T.Vector2()}){
  const shade={value:1}
  const sideBodies={value:[new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)]}
  const uniforms={skyDrift,journeySky:{value:sky},guideSigns:{value:road.getObjectByName('boards')?.material.map??sky},
    skyRotation:{value:rotation},daylight:shade,blinkSide:{value:0},bridgeSkew:{value:0},
    firstPanel:atlas(signs.through),truckPanel:atlas(signs.truck),
    roadHeight:{value:new T.Vector2()},gantry:{value:new T.Vector4()},bridge:{value:new T.Vector4()}}
  if(probe)Object.assign(uniforms,probe.uniforms)
  const glass=windscreen(car,shade)
  cabin.add(glass,sidePanes(car,shade))
  for(const child of [cabin,player,sideCar]){
    child.traverse(mesh=>{
      const m=mesh.material
      if(m?.uniforms?.directOnly&&m.uniforms.reflection){
        // The full-resolution mirror is often seen in fewer than 100
        // pixels. Integrate the projected area of a pixel on the glass.
        // This does not change the native texture used to enlarge a mirror.
        m.fragmentShader=m.fragmentShader.replace('texture2D(reflection,v).rgb','filtered(v)')
          .replace('void main(){',`vec3 filtered(vec2 pos){
            vec2 a=dFdx(pos)*.345,b=dFdy(pos)*.345;
            vec3 sum=vec3(0.);
            for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
              sum+=texture2D(reflection,pos+a*float(i)+b*float(j)).rgb;
            return sum/9.*vec3(.906,.955,.969)+vec3(.004,.005,.006);
          }
          void main(){`)
        m.needsUpdate=true
      }
      // The leather fascia, trim and wheel reflect daylight. Displays and
      // optical surfaces keep their own luminance, even under the bridge.
      if(child===cabin&&m?.uniforms?.alleyShade&&!m.uniforms.cabinDaylight){
        m.uniforms.cabinDaylight=shade
        if(m.fragmentShader.includes('sideBodies'))m.uniforms.sideBodies=sideBodies
        m.fragmentShader='uniform float cabinDaylight;\n'+m.fragmentShader.replace(
          '#include <tonemapping_fragment>',`
            gl_FragColor.rgb*=mix(vec3(.39,.46,.55),vec3(1.),cabinDaylight);
            #include <tonemapping_fragment>`)
        m.needsUpdate=true
      }
      if(!m?.uniforms?.paint||m.uniforms.journeySky||!m.fragmentShader.includes('vec3 probe('))return
      Object.assign(m.uniforms,uniforms)
      const coatShader=probe&&child!==sideCar?paintProbe+coat.replace(
        'return portalReflection(p,ray,col);',
        'return reflectedView(p,ray,portalReflection(p,ray,col));'):coat
      m.fragmentShader=coatShader+m.fragmentShader
        .replace('probe(r,.04)*(.035+.54*fresnel)','motorwayProbe(p,r,probe(r,.04))*(.071+1.12*fresnel)')
        .replace('vec3 c=diff+metalSpec+coatEnv+coatSun;',`
          vec3 c=diff*mix(.295,.77,daylight)+metalSpec*daylight+coatEnv+coatSun*daylight;
          c*=.978+.038*flake;`)
        .replace('vec3 env=probe(R,rough);','vec3 env=motorwayProbe(p,R,probe(R,rough));')
        .replace('gl_FragColor=vec4(c,1.);\n  #include <tonemapping_fragment>',`
          c*=mix(.40,1.,daylight);
          // The DM-i has its own surface-10 amber guide, not its red
          // surface-5 position/brake guide. It uses the model's ordinary
          // indicatorState in player, mirror car and parking/highway alike.
          #ifndef SEAL_LAMPS
          if(blinkSide*pos.x>.325&&pos.y>.27&&pos.y<.66&&abs(kind-5.)<.5&&pos.z>.35)
            c=vec3(4.,.92,.012);
          #endif
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>`)
      m.needsUpdate=true
    })
  }
  function reference(dst,origin,s,axis,network){
    const {x,y,z,yaw}= (network?.pose??roadPose)(s,0,origin)
    uniforms.roadHeight.value[axis]=y
    dst.value.set(x,z,Math.sin(yaw),-Math.cos(yaw))
    return s-origin
  }
  return state=>{
    const {ego,traffic,network}=state.highway
    for(const b of sideBodies.value)b.set(0,0,0,0)
    const sn=Math.sin(ego.yaw),cs=Math.cos(ego.yaw)
    for(const v of traffic){
      if(v.opposite||Math.abs(v.s-ego.s)>16)continue
      const dx=v.x-ego.x,dz=v.z-ego.z
      const x=dx*cs+dz*sn,z=dz*cs-dx*sn
      if(Math.abs(x)<1.98||Math.abs(x)>6.32)continue
      const plane=sideBodies.value[x>0?1:0]
      if(plane.w>0&&Math.abs(z)-v.l/2>Math.abs(plane.y)-plane.w)continue
      plane.set(x-Math.sign(x)*v.w/2,z,
        (v.h??(v.type==='truck'?3.851:1.54))+v.y-ego.y+z*Math.tan(ego.gradeAngle)
          -x*Math.tan(ego.bankAngle??0)/Math.cos(ego.gradeAngle),v.l/2)
    }
    if(state.highway.city){
      // No fictitious motorway bridge or green direction panels in town.
      uniforms.gantry.value.set(0,-1e5,0,-1)
      uniforms.bridge.value.set(0,-1e5,0,-1)
      shade.value=.53+.47*daylightAt(ego.s,state.highway.time)
      worldLight.illumination.value=.33+.67*shade.value
      uniforms.blinkSide.value=state.blink?ego.signal:0
      glass.visible=true
      return
    }
    const portal=nearestStructure(ego.s,'sign')
    const [first,other]=signFaces(portal.kind)
    atlas(first,uniforms.firstPanel);atlas(other,uniforms.truckPanel)
    const {bridge,skew}=overpass(state.highway,nearestStructure(ego.s))
    uniforms.bridgeSkew.value=skew
    const a=reference(uniforms.gantry,ego.s,network?.locate(portal.sign)?ego.s-500:portal.sign,'x',network)-.645
    const b=reference(uniforms.bridge,ego.s,bridge,'y',network)
    const sun=worldLight.sunDirW.value
    const tangent=uniforms.bridge.value
    const slope=(sun.x*tangent.z+sun.z*tangent.w)/sun.y
    const cross=(-sun.x*tangent.w+sun.z*tangent.z)/sun.y
    const smooth=T.MathUtils.smoothstep
    // Project the sun from the fascia to the skewed soffit in road axes.
    const shadow=smooth(Math.abs(b+skew*(ego.offset+7.125)-5.64*(slope-skew*cross)),5.14,7.02)
    const signAngle=(sun.x*uniforms.gantry.value.z+sun.z*uniforms.gantry.value.w)/sun.y
    const sign=smooth(Math.abs(a-6.3*signAngle),.34,1.34)
    shade.value=(.19+.81*shadow)*(.53+.47*sign)*(.53+.47*daylightAt(ego.s,state.highway.time))
    worldLight.illumination.value=.33+.67*shade.value
    uniforms.blinkSide.value=state.blink?ego.signal:0
    glass.visible=true
  }
}
