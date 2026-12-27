import {raining} from '../free/weather.js'
import {beadsGLSL} from '../free/glass-film.js'
import {Vector4} from 'three'

// A close traffic car owns one material. Its mirrors and the main view use
// the same angular state. Time comes from the traffic solver, never RAF.
const strokeDuration=1.22
const fract=x=>x-Math.floor(x)
function start(time,id,storm){
  const period=storm?1.26+.12*fract(id*.73):1.85+1.27*fract(id*.61803399)
  return time-period*fract(time/period+fract(id*.41421356))
}

export function trafficWipers(material){
  const water=new Vector4()
  material.defines.PASSING_CABIN=1
  material.uniforms.trafficWater={value:water}
  material.uniforms.jacketTint={value:0}
  material.fragmentShader=glassShader+material.fragmentShader.replace(
    'gl_FragColor.a=trafficMix;',`
    if(trafficWater.z>.001&&abs(kind-2.)<.25&&pos.y>.5&&pos.z<-.022&&
        abs(pos.x)<.386&&eyeLocal.z<0.){
      gl_FragColor.rgb=passingScreen(gl_FragColor.rgb,pos,local.x,dimensions.x,lampFamily,id);
    }
    gl_FragColor.a=trafficMix;`)
  let last=-Infinity,began=-Infinity
  return (v,sim,d)=>{
    material.uniforms.jacketTint.value=fract(v.id*.38196601)
    const t=sim.time||0,park=v.parked&&!v.taxi
    const visible=Math.max(0,Math.min(1,(19-d)/7))
    const wet=visible&&(raining(sim.weather)||sim.weather==='wet')&&!sim.underRoof?.(v)
    const powered=wet&&!park&&raining(sim.weather)
    // Under a roof, let an active sweep return to the cowl, then stay
    // parked. Discard stale state when a car is recycled or rewound.
    if(t<last||t-last>strokeDuration||park)began=-Infinity
    if(powered)began=start(t,v.id,sim.weather==='storm')
    const elapsed=t-began
    const stroke=elapsed<strokeDuration?.5-.5*Math.cos(2*Math.PI*elapsed/strokeDuration):0
    last=t
    const level=wet?(raining(sim.weather)?1:.38):0
    const active=powered||stroke>0
    water.set(stroke,level,level||stroke?visible:0,+active)
  }
}

// Coordinates on the glass are metres across and approximate distance
// up the sloping pane. Both arms pivot at the lower edge. The pair of
// signed distances also bounds the region wiped free of standing drops.
const glassShader=beadsGLSL+`
uniform vec4 trafficWater;
vec3 trafficBlade(vec2 p,float from,float len,float sweep,float arc,float aa){
  vec2 v=p-vec2(from,-.016);
  float a=.143+arc*sweep;
  vec2 along=vec2(cos(a),sin(a));
  float t=dot(v,along),side=dot(v,vec2(-along.y,along.x));
  float k=t/len;
  float arch=side-.037*k*(1.-k);
  float halfWidth=.0076-.004*smoothstep(.81,1.,k);
  float blade=max(abs(arch)-halfWidth,max(t-len,.069-t));
  float arm=max(abs(side+.016-.027*k)-.0057,max(t-len*.59,-t));
  float joint=max(abs(arch+.004)-.013,abs(t-len*.553)-.035);
  float line=1.-smoothstep(-aa,aa,min(joint,min(arm,blade)));
  float glint=(1.-smoothstep(.001,.0025+aa,abs(arch-.004)))*.043
    +.016*(1.-smoothstep(-aa,aa,joint));
  float radius=length(v);
  float clear=smoothstep(.052,.079,radius)*(1.-smoothstep(len-.012,len+.014,radius))
    *smoothstep(.059,.081,v.y)*(1.-smoothstep(.093,.118,from-p.x));
  return vec3(line,clear,glint);
}
vec3 passingScreen(vec3 col,vec3 pos,float x,float width,float family,float serial){
  float sill=family==9.?.602:family==10.?.619:family==11.?.591:family==12.?.626:.61;
  vec2 p=vec2(x,(pos.y-sill+.21*pos.x*pos.x)*2.37);
  float px=clamp(length(fwidth(p)),.001,.04);
  vec3 a=trafficBlade(p,-.31*width,.343*width,trafficWater.x,1.504,px*.47);
  vec3 b=trafficBlade(p,.037*width,.317*width,trafficWater.x,1.20,px*.47);
  vec3 wipe=max(a,b)*trafficWater.w;
  // Stable drop centres in pane space, filtered down to a film as the
  // screen shrinks. No noise texture or extra transparent draw.
  float film=trafficWater.y*(1.-.86*wipe.y);
  vec2 grid=mat2(.948,.318,-.318,.948)*p*vec2(45.,38.)+serial;
  vec3 drop=bead(grid,film);
  float detail=(1.-smoothstep(.003,.012,px))*drop.z;
  vec3 light=min(vec3(.42),.052+col*1.63);
  vec3 bubble=light*(.076+beadLight(drop.xy))-.39*smoothstep(.25,.87,length(drop.xy))*col;
  col+=trafficWater.z*(light*film*.073+detail*bubble);
  return mix(col,vec3(.007,.011,.014)+wipe.z,wipe.x*trafficWater.z);
}
`
