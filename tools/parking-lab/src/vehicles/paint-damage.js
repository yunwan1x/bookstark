import {maxDents} from '../physics/body-damage.js'

// Keep the shared traffic geometry intact. Both shells of the driver's car
// project the same contact patches in unbent, model-space metres.
export function bindDamage(material){
  material.defines.BODY_DAMAGE=maxDents
  const u=material.uniforms
  const sites=new Float32Array(4*maxDents),axes=sites.slice(),transfer=sites.slice()
  u.hitSite={value:sites}
  u.hitAxis={value:axes}
  u.hitColor={value:transfer}
  u.hitCount={value:0}
  let previous
  return marks=>{
    if(previous===marks)return
    previous=marks
    const count=Math.min(marks?.length||0,maxDents)
    u.hitCount.value=count
    for(let i=0;i<count;i++){
      const {x,y,z,wear,nx,nz,drag,dent,paint,mirror}=marks[i]
      sites.set([x,y,z,wear],4*i)
      axes.set([nx,nz,drag,dent],4*i)
      const color=paint??0xa19a90
      for(let j=0;j<3;j++)transfer[4*i+j]=(((color>>(16-8*j))&255)/255)**2.2
      transfer[4*i+3]=+mirror
    }
  }
}

const contacts=`
  uniform int hitCount;
  uniform vec4 hitSite[BODY_DAMAGE],hitAxis[BODY_DAMAGE],hitColor[BODY_DAMAGE];
`

export const panelDent=`
#ifdef BODY_DAMAGE
${contacts}
void dentPanel(inout vec3 vertex,inout vec3 axis,float part){
  // Wheel meshes have their own rotating origin.
  if(hitCount==0||part>15.5||max(abs(vertex.x),abs(vertex.z))<.54)return;
  for(int i=0;i<BODY_DAMAGE;i++){
    if(i>=hitCount)break;
    vec4 site=hitSite[i],a=hitAxis[i];
    vec3 delta=position-site.xyz;
    vec3 outDir=vec3(a.x,0.,a.y),along=vec3(-a.y,0.,a.x);
    float depth=a.w*(1.-smoothstep(.10,.36,abs(dot(delta,outDir))));
    if(depth<=0.)continue;
    vec2 radius=vec2(.20,.12)+vec2(.22,.138)*site.w;
    vec2 q=vec2(dot(delta,along),delta.y)/radius;
    float weight=max(0.,1.-dot(q,q));
    vertex-=outDir*depth*weight*weight;
    // Slope of the indentation bends the reflected lights as well.
    vec2 slope=-4.*depth*weight*q/radius;
    axis=normalize(axis+dot(axis,outDir)*(slope.x*along+vec3(0.,slope.y,0.)));
  }
}
#endif
`

export const paintScuff=`
#ifdef BODY_DAMAGE
${contacts}
float scuffHash(vec2 v){
  vec3 p=fract(v.xyx*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float scuffNoise(vec2 v){
  vec2 k=floor(v),f=fract(v);
  f=f*f*(3.-2.*f);
  return mix(mix(scuffHash(k),scuffHash(k+vec2(1.,0.)),f.x),
             mix(scuffHash(k+vec2(0.,1.)),scuffHash(k+1.),f.x),f.y);
}
vec3 damagedPaint(vec3 color,vec3 point,float part,float lighting){
  if(hitCount==0||part>15.5||abs(part-2.)<.25||max(abs(point.x),abs(point.z))<.54)return color;
  float light=clamp(lighting,.12,1.15);
  for(int i=0;i<BODY_DAMAGE;i++){
    if(i>=hitCount)break;
    vec4 site=hitSite[i],a=hitAxis[i],tint=hitColor[i];
    vec3 delta=point-site.xyz;
    float wear=site.w,drag=abs(a.z),size=mix(1.,.38,tint.w);
    float d=abs(dot(delta.xz,a.xy));
    float u=dot(delta.xz,vec2(-a.y,a.x))/size,v=delta.y/size;
    if(d>.33*size||abs(u)>.79||abs(v)>.24)continue;
    // Slip drags paint in one direction. Different length scales break
    // up the lacquer, primer and fine ridges along the same bowed path.
    float seed=site.x*31.7+site.z*17.5;
    float y=v+.06*u*sin(seed)+.12*u*u+.003*sin(u*21.+seed);
    vec2 uv=vec2(u,y+.27*v*u);
    float spread=.07+.166*wear+.295*drag;
    float height=.024+.10*wear;
    float x=(u-.128*a.z)/spread;
    float grain=scuffNoise(uv*vec2(174.,233.)+seed);
    float scrape=scuffNoise(uv*vec2(12.,198.)+seed);
    float lines=scuffNoise(uv*vec2(5.,387.)-seed);
    float mass=scuffNoise(uv*vec2(17.,42.)-seed);
    float edge=length(vec2(x,y/height))-.59*(mass-.5)-.49*(scrape-.5)-.37*(grain-.5);
    float patchMask=1.-smoothstep(.08*size,.33*size,d);
    if(abs(part-8.)<.25||abs(part-4.5)<.8)patchMask*=.46;
    float strength=patchMask*(.28+.72*wear);
    float haze=(1.-smoothstep(.48,1.28,edge))*strength;
    float cut=(1.-smoothstep(.61,.95,edge))*strength;
    float flake=.36*scrape+.31*mass+.33*grain+.15*(.6-edge);
    float chip=smoothstep(.445,.56,flake);
    float ridge=smoothstep(.64,.81,lines+.24*(grain-.5));
    vec3 primer=vec3(.026,.025,.024)+grain*.036;
    vec3 rubbed=mix(primer,tint.rgb,.68*smoothstep(.46,.82,scrape+.35*(lines-.5)));
    color=mix(color,light*vec3(.81,.795,.77),haze*(.10+.29*grain));
    color=mix(color,light*rubbed,cut*chip);
    color=mix(color,vec3(.95,.945,.94)*light,cut*ridge);
    // Individual gouges have a shadowed furrow and a thin exposed lip.
    // Keep them continuous across the faceted curvature of the bumper.
    for(int j=0;j<5;j++){
      float k=float(j),r=scuffHash(vec2(seed,k));
      float run=x+.38*(r-.5),taper=1.-smoothstep(.35+r*.42,.73+r*.65,abs(run));
      float offset=(k-2.+.62*(r-.5))*height*.32;
      float line=uv.y-offset+.019*(r-.5)*x+.002*sin(14.*u+k)+.002*(grain-.5);
      float width=(.0009+.0038*r*r)*(.32+.68*wear)*taper;
      float weight=taper*strength*smoothstep(.08,.47,grain*.5+mass*.5);
      float groove=1.-smoothstep(width,width+.0016,abs(line));
      float lip=1.-smoothstep(.0002,.0019,abs(line-width));
      color=mix(color,primer*light,groove*weight);
      color=mix(color,vec3(1.,.97,.94)*light,lip*weight);
    }
  }
  return color;
}
#endif
`
