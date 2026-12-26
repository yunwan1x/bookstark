// The shared interior batch can carry one finish per source tint. Use
// separate tints for similar-looking parts made by different processes.
export const trim={
  key:0x373b3e,button:0xaa241b,plate:0x202429,seal:0x0b0e11,
  bezel:0x1d2023,grip:0xd9890c,rail:0xe7a514,stop:0xbf3021
}
export const polymerCoats=new Map([
  ...[0x242831,0x30353a,0x191e23,0x35393c,0x30363a,0x25292e].map(c=>[c,5]),
  [trim.key,6],[trim.button,7],[trim.stop,7],
  ...[0x27313a,0x414b54,0x4d565a,0x617785,0x173d4d,0x244157].map(c=>[c,8]),
  [trim.grip,9],[trim.rail,9],
  ...[0xcbd2cf,0xe1e4df,0xd3d9d7,0xecf2ed].map(c=>[c,10]),
  [trim.plate,11],[trim.seal,12],[trim.bezel,13]
])

// Local triplanar normals. Unwrapped coordinates keep the mip level
// continuous at repeat boundaries and on the curved instrument hood.
export const resinFunctions=`
uniform mat3 normalMatrix;
uniform sampler2D polymer;
vec4 relief(vec3 p,vec3 n){
  vec3 w=n*n;
  w*=w;
  w/=max(.001,w.x+w.y+w.z);
  vec3 x=texture2D(polymer,p.yz).rgb-vec3(.502,.502,.282);
  vec3 y=texture2D(polymer,p.zx).rgb-vec3(.502,.502,.282);
  vec3 z=texture2D(polymer,p.xy).rgb-vec3(.502,.502,.282);
  vec3 slope=vec3(0.,x.r,x.g)*w.x+vec3(y.g,0.,y.r)*w.y+vec3(z.r,z.g,0.)*w.z;
  return vec4(slope-n*dot(n,slope),dot(w,vec3(x.b,y.b,z.b)));
}
`

// Cast skin, ABS, polycarbonate and the rubber boots retain their own
// gloss even after the fine surface detail has faded at distance.
export const resinLighting=`
  float shine=shininess;
  if(cabFinish>4.5){
    float kind=floor(cabFinish+.5);
    vec3 n=normalize(normal*normalMatrix);
    vec3 v=normalize(vViewPosition*normalMatrix);
    float scale=2.55,grain=1.,gloss=.31,ao=1.;
    if(kind==5.){
      ao=(.72+.28*smoothstep(1.12,1.46,p.y))*
        (1.-.42*exp(-12.*length((p.xz-vec2(-.61,-4.898))*vec2(1.,1.35))));
    }else if(kind==6.||kind==7.){
      scale=4.5;
      grain=kind==6.?.45:.11;
      gloss=kind==6.?.59:.81;
    }else if(kind==8.){
      grain=.76;
      gloss=.42;
      ao=.74+.26*smoothstep(.48,1.34,p.y);
      if(vMapUv.x>=0.&&n.z>.4){
        vec2 seat=vMapUv-vec2(.25,.354);
        float lip=length(max(abs(seat)-vec2(.093-.06*seat.y,.243),0.))-.053;
        float edge=1.-smoothstep(.0005,.0045,abs(lip));
        float inside=1.-smoothstep(-.015,-.003,lip);
        float stud=length(abs(seat)-vec2(.125,.224));
        float socket=1.-smoothstep(.006,.009,stud);
        ao*=1.-fade*(.33*edge+.095*inside+.47*socket);
        n.xy+=.11*sign(seat)*smoothstep(vec2(.104,.24),vec2(.143,.293),abs(seat))*edge*fade;
        n=normalize(n);
      }
    }else if(kind==9.){
      grain=.24;
      gloss=.68;
    }else if(kind==10.){
      grain=.52;
      gloss=.22;
      // Light falls off at the extrusion around each ceiling panel.
      if(p.y>2.49){
        float gap=abs(fract(p.z/1.123)*2.-1.);
        ao=.82+.18*smoothstep(0.,.09,gap);
        ao*=.75+.25*smoothstep(.005,.15,abs(abs(p.x)-.405));
      }
    }else if(kind==11.){
      // Distances to the closest recessed switch socket in plate space.
      float along=vMapUv.y,across=vMapUv.x;
      float x=abs(across-clamp(floor(across/.057+.5),-1.,1.)*.057);
      float y=abs(abs(along)-.041);
      float edge=along<0.&&p.x>-.61?length(vec2(x,y))-.025:
        length(max(vec2(x,y)-vec2(.019,.024),0.))-.006;
      ao=.28+.72*smoothstep(-.001,.008,edge);
      ao*=.64+.36*smoothstep(0.,.012,min(.102-abs(across),.092-abs(along)));
      gloss=.32;
      grain=.82;
    }else if(kind==12.){
      gloss=.09;
      grain=.38;
      ao=.55;
    }else{
      gloss=.44;
      grain=.65;
      scale=3.2;
    }
    vec4 texel=vec4(0.);
    if(fade>0.)texel=relief(p*scale,n)*fade;
    float wear=texel.a;
    gloss=clamp(gloss-.55*wear,.045,.92);
    n=normalize(n+grain*texel.xyz*1.85);
    normal=normalize(normalMatrix*n);
    diffuseColor.rgb*=ao*(1.+grain*(.85*dot(texel.xyz,vec3(-1.,1.,-.7))-.45*wear));
    shine=8.+gloss*gloss*108.;
    specularStrength=ao*(.24+1.7*gloss);

    // The broad windscreen and side windows form soft bands on a
    // curved moulding. The strip lights are still visible at night.
    vec3 r=reflect(-v,n);
    float edge=1.-clamp(dot(n,v),0.,1.);
    float windows=smoothstep(-.34,.28,r.y)*(1.-smoothstep(.37,.97,r.y));
    float aperture=max(-r.z,abs(r.x)*.8);
    windows*=smoothstep(.08,.72,aperture);
    float strip=1.-smoothstep(.025,.35-.24*gloss,abs(abs(r.x)-.58*r.y));
    strip*=smoothstep(.35,.71,r.y);
    float sky=.65;
    #if NUM_HEMI_LIGHTS > 0
      sky=clamp(hemisphereLights[0].skyColor.g*.72,.04,1.);
    #endif
    float f=.015+.10*edge*edge*edge;
    vec3 reflection=sky*vec3(.8,.91,1.)*(windows+.27*max(0.,r.y))
                   +vec3(.96,.94,.84)*strip*gloss;
    totalEmissiveRadiance+=ao*gloss*f*reflection;
  }
`
