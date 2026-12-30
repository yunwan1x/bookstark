// Combination lamp on the real Body_Tail / Sedan_Tail surface. Coordinates
// are metres in the original body mesh. Project the curved quarter-panel
// onto a tangent plane so a rib stays continuous around the outer corner.
// Keep the bumper reflectors on the same mesh independent of every switch.
export const tailLight=`
#if defined(B17_TAIL) || defined(REAR_WINDOW) || defined(CENTRE_BRAKE)
  uniform vec2 rearSwitch;
#endif
#ifdef REAR_WINDOW
  // The stop lens sits under the sloping glass. In display space a
  // source clipped to white before transmission cannot outshine the
  // reflected sky. Add its transmitted radiance at the glass as well.
  // Trace to the actual 242 x 15 mm lens, in unscaled vehicle coordinates.
  float centreTransmission(vec3 v){
    vec3 ray=vec3(dot(v,across),dot(v,normalize(cross(along,across))),dot(v,along));
    vec2 at=modelPoint.xy-ray.xy*(modelPoint.z-.402)/max(.32,ray.z);
    vec2 halfPixel=clamp(.5*fwidth(at),vec2(.00036),vec2(.022));
    vec2 d=abs(at-vec2(0.,1.172));
    vec2 extent=vec2(.119,.0071);
    vec2 mask=1.-smoothstep(extent-halfPixel,extent+halfPixel,d);
    // The shade covers very high and very oblique sightlines.
    float shade=smoothstep(.42,.71,ray.z)*(1.-smoothstep(.35,.64,abs(ray.y)));
    float coverage=min(1.,extent.y/halfPixel.y);
    return mask.x*mask.y*coverage*shade*step(.402,modelPoint.z)*rearSwitch.y;
  }
#endif
#ifdef B17_TAIL
  float lensAxis(vec3 p){
    return abs(p.x)+.716*(.91-p.z);
  }
  vec3 lensNormal(vec3 n){
    vec3 p=modelPoint;
    if(p.y<.8)return n;
    float u=lensAxis(p);
    vec3 side=normalize(across)*sign(p.x),aft=normalize(along);
    vec3 up=normalize(cross(along,across));
    float angle=.151+.168*smoothstep(.475,.764,u)+.336*smoothstep(.693,.907,u)
        +.837*smoothstep(.835,1.057,u);
    float pitch=.096+.094*smoothstep(.821,.929,p.y)+.164*smoothstep(.916,.981,p.y)
        -.208*smoothstep(.783,1.009,u);
    vec3 fitted=normalize(sin(angle)*side+cos(angle)*aft+pitch*up);
    return normalize(mix(n,fitted,.966*smoothstep(.35,.8,dot(fitted,n))));
  }
  // A delimited frequency band fades into its average before a distant
  // mirror can resolve less than two samples per period.
  float prismatic(float phase){
    float strength=1.-smoothstep(.16,.52,fwidth(phase));
    return strength*cos(6.2831853*phase);
  }
  float edgeOpacity(float dist,float width){
    float d=max(.0008,width*.68);
    return 1.-smoothstep(-d,d,dist);
  }
  vec3 rearHousing(vec3 n,vec3 v,vec3 r,float fresnel,float light,float spread){
    vec3 p=modelPoint;
    float s=sign(p.x),u=lensAxis(p),y=p.y;
    vec3 up=normalize(cross(along,across));
    vec3 tangent=normalize(cross(up,n))*s;
    vec2 eye=vec2(dot(tangent,v),dot(up,v));
    // The inner tapered window continues under the boot split. The clear
    // strip widens and rises as it follows the outer quarter panel.
    float rise=smoothstep(.51,1.056,u);
    float lower=.867-.004*rise+.016*smoothstep(.972,1.062,u);
    float upper=.916+.037*rise;
    float local=(y-lower)/(upper-lower);
    float bevel=max(lower-y,y-upper);
    float ramp=clamp(local,0.,1.);
    float edge=max(.473+.047*ramp+.009*ramp*ramp-u,u-(.968+.091*ramp));
    vec2 contour=vec2(bevel,edge*.74)+.006;
    float dist=min(max(contour.x,contour.y),0.)+length(max(contour,vec2(0.)))-.006;
    float fw=max(.00035,fwidth(dist));
    float windowLight=edgeOpacity(dist,fw);
    float chrome=lineCover(dist+.0019,.00178,fw);
    float rubber=lineCover(dist-.002,.00142,fw);
    float clearRim=lineCover(dist-.0067,.00094,fw);
    // Simulate the finite depth of the clear cover. The moulded ribs sit
    // on the cover, the highlight, bulb sockets and facets are behind it.
    vec2 backing=vec2(u,y)-eye*.018;
    float behind=(backing.y-lower)/(upper-lower);
    float hor=prismatic((y-.75*lower-.25*upper)/.0072);
    float slices=prismatic((u+.205*y)/.0117);
    float facets=prismatic((backing.x+.163*backing.y)/.0373+.237*eye.x);
    float tiny=prismatic((backing.x-.724*backing.y)/.0164+.306*eye.y);
    float crossing=prismatic((backing.x+.886*backing.y)/.0226);
    float steps=prismatic(behind*2.46+.327*eye.y-.246*facets);
    float slab=smoothstep(.16,.36,local)*(1.-smoothstep(.58,.78,local));
    vec3 scene=panorama(r,1.28+3.7*spread);
    float strip=reflectedStrip(r,.87,spread);
    float ambient=.571+.283*light+.09*max(0.,n.y);
    // The curved silver wells return small and large angles differently.
    // A second array of ribs refracts the well near its optical axis.
    float chamber=prismatic((backing.x+.185*backing.y)/.097+.168*eye.x);
    float socket=prismatic(behind*1.1+.183*facets+.174*chamber);
    float prism=prismatic((backing.x-.123*backing.y)/.026+.311*chamber+.092*steps);
    float ripple=.117*facets+.113*tiny+.127*steps+.062*slices+.096*crossing;
    float glass=.375+.792*ripple+.068*chamber+.094*socket+.046*prism;
    float stripLens=.437+.032*prism+.092*hor+.034*slices+.058*chamber+.067*steps;
    float glint=pow(max(.0,.68*prism+.32*socket),3.);
    vec3 silver=vec3(.945,.957,.972)*(mix(glass,stripLens,slab)+.332*glint);
    float amberCore=smoothstep(.45,.92,chamber)*smoothstep(.61,.962,socket);
    silver+=vec3(.085,.007,-.042)*amberCore;
    // The individual red reflector cells are staggered between the two
    // rails. Compress the upper row following the taper of the wing.
    float outer=step(.5,local);
    float capY=mix(backing.y-lower+.021,backing.y-upper-.023,outer);
    float cell=(backing.x+.113*capY+.013*outer+.0031*chamber)/.0428;
    float crown=prismatic(cell);
    vec2 bowl=vec2((fract(cell+.5)-.5)*2.49,capY/.0144);
    float ring=length(bowl);
    float polished=prismatic(.48*ring+.048*chamber+.11*eye.x);
    float shine=1.-smoothstep(.097,.388,length(bowl-vec2(-.29,.35)+eye*.31));
    float weight=1.-smoothstep(.16,.48,fwidth(cell));
    float lip=lineCover(ring-.793,.124,fwidth(ring))*weight;
    float glow=(1.-smoothstep(.268,.897,ring))*weight;
    float well=(1.-smoothstep(.62,1.14,ring))*weight;
    float shade=clamp(capY*24.,-.52,.68);
    float rim=1.-smoothstep(.0005,.007,abs(dist-.004));
    float beads=.366-.122*shade+.042*facets+.055*tiny+.049*crossing
                +.059*prism+.126*lip+.142*glow+.075*well+.148*rim+.074*polished*weight;
    // A stamped reflector at the rear and a thin textured return on the
    // side. Keep the corner red even during a reversing manoeuvre.
    float ret=smoothstep(.87,1.062,u);
    float micro=prismatic((u+.63*y)/.008)*prismatic((u-.635*y)/.008);
    vec3 enamel=vec3(beads,.006+.031*glow+.017*lip,.02+.029*lip+.022*glow);
    enamel+=vec3(.282,.125,.101)*shine*weight;
    enamel=mix(enamel,vec3(.403+.105*micro+.047*ripple,.013,.034),ret);
    enamel*=1.-.644*rubber;
    enamel+=vec3(.115,.017,.013)*clearRim;
    float divider=abs(p.x)-(.554+.274*(y-.896));
    vec3 cover=mix(enamel,silver,windowLight);
    cover+=chrome*vec3(.274,.292,.321);
    cover*=ambient;
    cover+=scene*(.081+.11*windowLight+.31*fresnel);
    // A continuous polished edge crosses multiple interior reflectors.
    float shoulder=y-(.945+.049*smoothstep(.412,.944,u));
    float band=lineCover(shoulder,.00164,fwidth(shoulder));
    cover+=vec3(.252,.156,.141)*band*(.52+.49*abs(dot(v,up)));
    cover+=vec3(.16,.034,.006)*lineCover(y-.837,.0014,fwidth(y));
    cover+=vec3(1.,.975,.906)*strip*(.504+.113*windowLight);
    // R, service brake and blink phase are independent values on the
    // source frame. Parked cars share the optics but no electrical feed.
    #ifdef ACTIVE_REAR
      float inner=1.-smoothstep(-.008,.004,divider);
      float reverse=rearSwitch.x*inner;
      float flash=(p.x*flasher>0.?1.:0.)*(1.-inner);
      float turnHot=1.-smoothstep(.0,1.,length(vec2((backing.x-.758)/.159,(behind-.49)*1.87)));
      float whiteHot=1.-smoothstep(.0,1.,length(vec2((backing.x-.557)/.061,(behind-.5)*1.6)));
      float brake=rearSwitch.y*(1.-smoothstep(.826,.982,u))*
          smoothstep(.423,.487,u)*(1.-smoothstep(.962,1.004,y));
      vec3 stop=vec3(.988,.124,.026)*(.509+.429*glow+.156*crown+.169*lip-.11*shade);
      stop+=vec3(.34,.263,.058)*pow(glow,2.);
      cover+=stop*brake*(1.-windowLight)*(.47+.53*(1.-inner));
      vec3 amber=vec3(.767,.244,.018)+vec3(.575,.423,.124)*turnHot+vec3(.106,.077,.027)*(5.*ripple+hor*.67);
      cover=mix(cover,amber,windowLight*flash*(.95-.41*ret));
      cover+=vec3(.836,.756,.601)*windowLight*reverse*(.43+.712*whiteHot+.117*hor);
    #endif
    return cover;
  }
#endif
`
