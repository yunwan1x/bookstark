// A lens is not a flat decal. Coordinates follow the front and rear
// corners in car space. Shift the image of the reflector behind the outer
// clear cover with the refracted viewing angle. Brake, reverse and turn
// light intensities are still driven by the vehicle, not baked into the map.
export const lampSampling=`
uniform sampler2D lampMap;
uniform float lampFamily;
vec3 opticsTile(vec2 st,float row){
  vec2 uv=clamp(st,vec2(.014,.046),vec2(.986,.954));
  // The source rows run top to bottom, texture V is bottom to top.
  return texture2D(lampMap,vec2(uv.x,(3.-row+uv.y)*.25)).rgb;
}
vec3 tailOptics(vec3 pos,vec3 eye,float braking){
  // The inactive DM-i lens is a silver diffuser. Its red light comes
  // from the LEDs behind the guide only while the brakes are applied.
  if(lampFamily==8.){
    float ripple=pow(.5+.5*cos(1264.*pos.x),4.);
    return mix(vec3(.686,.724,.762)*(.98+.054*ripple),vec3(2.81,.022,.007),braking);
  }
  float x=abs(pos.x),along=x+.98*(.5-pos.z);
  float lateral=sign(pos.x)*eye.x;
  float u=along-.011*lateral+.008*eye.z,v=pos.y-.012*eye.y;
  vec3 lens;
  float edge;
  if(lampFamily==2.||lampFamily==3.){
    bool sedan=lampFamily==3.;
    float s=(u-(sedan?.219:.189))/(sedan?.375:.347);
    float h=sedan?.596+.053*(s-.42):.580-.032*(s-.50);
    float y=.5+(v-h)/(sedan?.126:.133);
    lens=opticsTile(vec2(s,y),sedan?0.:1.);
    edge=min(min(y,1.-y),min(s,1.-s));
  }else{
    // A two-level band on the fastback and a thin uninterrupted
    // strip on the taller cars. Keep rib size constant on the wings.
    float s=u*1.86;
    float y=lampFamily==1.?(v-.534)/(.035+.053*smoothstep(.18,.36,x)):
      lampFamily==6.?.51+(v-.576-.009*smoothstep(.404,.476,x))/.030:
      lampFamily==5.?.53+(v-.554-.038*smoothstep(.422,.50,x))/.032:
      lampFamily==8.?.50+(v-.59-.009*smoothstep(.383,.49,x))/.056:
      lampFamily==7.?.48+(v-.526-.029*smoothstep(.24,.47,x)
        -.061*step(.587,v)+.092*(1.-step(.493,v)))/.049:
      (v-.473)/.166;
    lens=opticsTile(vec2(s,y),lampFamily==1.||lampFamily==4.?1.:3.);
    edge=min(y,1.-y);
  }
  float lit=smoothstep(.006,.07,lens.r-lens.g);
  float fillet=.43+.57*smoothstep(-.04,.09,edge);
  vec3 plate=vec3(.082,.002,.001)+lens*vec3(.84,.62,.54);
  if(lampFamily>=5.){
    float reflector=.45+.55*pow(.5+.5*cos(872.*u-18.*eye.z),3.);
    plate+=vec3(.32,.011,.002)*reflector;
    lit=max(lit,.58*reflector);
  }
  return fillet*plate+braking*lit*vec3(1.72,.031,.003)*(.44+.86*lens.r);
}
vec3 lightProjector(vec3 pos,vec3 eye){
  float x=abs(pos.x),s=x+.83*(pos.z+.5)-sign(pos.x)*.015*eye.x;
  float center=.437+.086*(s-.31);
  float width=.325;
  if(lampFamily==6.){center=.316;width=.103;}
  if(lampFamily==5.)center=pos.y<.396?.30:.50;
  if(lampFamily==4.)center=.433;
  if(lampFamily==7.)center=pos.y<.45?.394:.55;
  if(lampFamily==8.){center=.469+.18*(s-.31);width=.289;}
  if(lampFamily==2.)center=.458;
  float y=(pos.y-center-.014*eye.y)/.146+.5;
  return opticsTile(vec2((s-(lampFamily==6.?.394:.25))/width,y),2.);
}`
