import * as T from 'three'
import {reverseLenses} from '../../vehicles/vehicle-optics.js'
import {sealRearLampSource} from '../../vehicles/sealdmi-control-lamps.js'

// All cameras must see the same illuminated patch. Resolve it on the
// pavement itself. Only a few metres are in range of these small optics.
const count=4
export function rearSpill(){
  const frame=new T.Vector4(),road=new T.Vector3(),lamps=new T.Vector3()
  const walls=Array.from({length:count*2},()=>new T.Vector4())
  const used={value:0}
  const uniforms={spillFrame:{value:frame},spillRoad:{value:road},spillModes:{value:lamps},
    spillWalls:{value:walls},spillCount:used}
  function update(p,car,reverse,seal,fog,obstacles){
    used.value=0
    const left=seal?-Number(!!fog):Number(!!reverse),right=Number(!!reverse)
    if(!p||!left&&!right){lamps.set(0,0,0);return}
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
    const back=seal?sealRearLampSource[2]*car.l/4.98:car.l/2
    const span=seal?sealRearLampSource[0]*car.w/1.89:car.w*(reverseLenses[car.id]?.[0]??.282)
    const grade=Math.tan(p.gradeAngle||0)
    frame.set(p.x-s*back,p.z+c*back,c,s)
    road.set((p.y||0)-grade*back,Math.tan(p.bankAngle||0),-grade)
    lamps.set(span,left,right)
    // A stopped car or a post can shadow one lamp independently. Cull
    // in the car's frame, retaining the nearest faces without allocating.
    for(const o of obstacles){
      if(o.walkOnly||o.h<=.18||Math.abs((o.y??road.x)-road.x)>1.4)continue
      const dx=o.x-frame.x,dz=o.z-frame.y,ax=c*dx+s*dz,az=c*dz-s*dx
      const a=(o.yaw||0)-p.yaw,C=Math.cos(a),S=Math.sin(a)
      const w=o.w*.5,l=o.l*.5,u=Math.abs(C)*w+Math.abs(S)*l,v=Math.abs(C)*l+Math.abs(S)*w
      if(az+v<=0||az-v>3.4||Math.abs(ax)>u+span+1.7)continue
      const front=az-v
      let i=used.value
      while(i>0&&walls[2*i-1].z>front){
        if(i<count){
          walls[2*i].copy(walls[2*i-2])
          walls[2*i+1].copy(walls[2*i-1])
        }
        i--
      }
      if(i===count)continue
      walls[2*i].set(ax,az,w,l)
      walls[2*i+1].set(C,S,front,0)
      if(used.value<count)used.value++
    }
  }
  return {uniforms,update}
}

export const spillGLSL=`
uniform vec4 spillFrame,spillWalls[${count*2}];
uniform vec3 spillRoad,spillModes;
uniform int spillCount;
float spillVisibility(vec2 start,vec2 ray){
  float visible=1.;
  for(int i=0;i<${count};i++){
    if(i>=spillCount)break;
    vec4 body=spillWalls[2*i];
    vec2 axis=spillWalls[2*i+1].xy;
    mat2 rotate=mat2(axis.x,-axis.y,axis.y,axis.x);
    vec2 origin=rotate*(body.xy-start);
    vec2 d=rotate*ray;
    vec2 inv=mix(vec2(-1.),vec2(1.),greaterThanEqual(d,vec2(0.)))/max(abs(d),vec2(.00001));
    vec2 a=(origin-body.zw)*inv,b=(origin+body.zw)*inv;
    vec2 lo=min(a,b),hi=max(a,b);
    float depth=min(.997,min(hi.x,hi.y))-max(.001,max(lo.x,lo.y));
    visible*=1.-smoothstep(0.,.032,depth);
  }
  return visible;
}
vec3 spillLamp(vec2 offset,float span,float mode){
  if(mode==0.)return vec3(0.);
  vec2 start=vec2(span,0.),d=offset-start;
  bool fog=mode<0.;
  float width=fog?.39:.48+.34*d.y;
  float intensity=exp(-1.48*d.x*d.x/(width*width));
  float reach=fog?1.25:3.4;
  intensity*=smoothstep(0.,.22,d.y)*(1.-smoothstep(.53*reach,reach,d.y));
  float dy=d.y-(fog?.28:.60);
  intensity/=(1.+(fog?6.1:1.7)*dy*dy);
  return (fog?vec3(.81,.012,.005):vec3(1.3,1.43,1.51))*intensity*spillVisibility(start,d);
}
vec3 spillAt(vec3 point){
  if(spillModes.x==0.)return vec3(0.);
  vec2 delta=point.xz-spillFrame.xy;
  vec2 pos=vec2(dot(delta,spillFrame.zw),dot(delta,vec2(-spillFrame.w,spillFrame.z)));
  if(pos.y<=0.||pos.y>=3.4||abs(pos.x)>2.65)return vec3(0.);
  float y=point.y-dot(spillRoad,vec3(1.,pos));
  float lit=smoothstep(-.33,-.11,y)*(1.-smoothstep(.13,.43,y));
  return lit*(spillLamp(pos,-spillModes.x,spillModes.y)+spillLamp(pos,spillModes.x,spillModes.z));
}
`
