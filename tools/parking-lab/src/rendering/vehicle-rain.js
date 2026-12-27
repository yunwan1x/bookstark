import * as T from 'three'
import {sheltered,raining} from '../scenes/free/weather.js'
import {inTunnel} from '../scenes/free/valley.js'
import {beadsGLSL} from '../scenes/free/glass-film.js'

// One state per personal vehicle. The mirror shell shares these uniforms.
// Glass, water and wipers stay with the parked car during bus duty.
export function surfaceWater(layout){
  const film=new T.Vector4(0,0,0,0),left=new T.Vector4(),right=new T.Vector4()
  const wipe={value:0}
  let last=-Infinity,peak=0
  function remember(out,a,b){
    out.set(Math.abs(b[0]),b[1],Math.abs(a[0]),a[1])
  }
  return {uniforms:{coatWater:{value:film},wipedGlass:wipe,leftSweep:{value:left},rightSweep:{value:right}},
    update(p,info,blades){
      const q=layout.session,air=q.air,now=q.time||0
      const covered=q.bus?q.bus.underCover!==false:info?.road.kind==='garage'||inTunnel(info)||
        (q.weather==='wet'&&layout.net?.express&&sheltered(layout.net,p,info))
      const rain=raining(q.weather)&&!covered&&(!!q.bus||q.rain>0)
      // A wet start has a film already. Under cover only moisture actually
      // carried in on the vehicle remains, drying with the cabin simulation.
      const deposit=rain ? .76 : q.weather==='wet'&&!covered ? .32 : 0
      const wet=Math.max(air?.beads||0,deposit)
      const speed=q.bus?0:Math.abs(q.vehicle?.v||0)
      film.set(wet,+rain,air?.drift??now*.037,Math.min(1,speed/24))
      // Two measured blade segments bound an approximate wiped sector on
      // the outside. The inside retains its individual drop histories.
      const stroke=q.vehicle?.wiperStroke||0
      if(now-last>2.75||now<last)peak=0
      if(!q.bus&&blades&&stroke>0){
        if(stroke>=peak){
          remember(left,blades[0],blades[1])
          remember(right,blades[2],blades[3])
          peak=stroke
        }
        last=now
      }
      wipe.value=peak?1-T.MathUtils.smoothstep(now-last,.19,2.75):0
    }}
}

// Coordinates are metres on the moving material. Static beads stay put
// while an occasional larger drop travels down its own short channel.
export const finishWaterGLSL=beadsGLSL+`
  uniform vec4 coatWater;
  uniform vec4 leftSweep,rightSweep;
  uniform float wipedGlass;
  float sweptPane(vec2 xy){
    vec4 blade=xy.x<0.?leftSweep:rightSweep;
    vec2 arm=(blade.zw-blade.xy)*vec2(1.,2.);
    vec2 d=(vec2(abs(xy.x),xy.y)-blade.xy)*vec2(1.,2.);
    float side=arm.y*d.x-arm.x*d.y;
    float reach=length(arm)-length(d);
    return smoothstep(-.008,.012,side)*smoothstep(-.018,.006,reach)*smoothstep(.0,.012,d.y);
  }
  vec3 rainFinish(vec3 col,vec3 sky,vec2 uv,float wet,float tilt,float vertical,float exposure,float px){
    float nearFade=1.-smoothstep(.004,.014,px);
    if(wet<.045||nearFade<.01)return col;
    // Neighbouring patches retain water differently. The jitter goes
    // to zero at their boundaries, leaving the surface continuous.
    vec2 track=uv*vec2(11.9,4.7);
    vec3 rnd=waterHash(floor(track));
    vec2 patchAt=fract(track)-.5;
    float fade=1.-smoothstep(.016,.25,dot(patchAt,patchAt));
    vec2 pos=uv*vec2(32.6,30.3)+.58*fade*(rnd.yz-.5);
    vec3 beadAt=bead(pos,wet*(1.-.68*fade*rnd.x));
    float mask=beadAt.z*(1.-smoothstep(.003,.011,px));
    vec3 light=.30*vec3(.79,.89,1.)*exposure+.58*min(vec3(.86),sky);
    if(coatWater.y>.5){
      // The channel stays fixed on the panel as the drop descends.
      float run=fract(rnd.z+coatWater.z*(2.4+2.2*rnd.y));
      float life=smoothstep(.0,.09,run)*(1.-smoothstep(.67,1.,run));
      float slide=run*(.39+.26*run);
      vec2 d=patchAt-vec2(.36*(rnd.x-.5),.23-slide);
      float drift=tilt+(rnd.y-.5)*.16;
      d.x+=drift*patchAt.y+.019*sin(14.*patchAt.y+17.*rnd.z);
      float aa=clamp(px*7.,.004,.073);
      float lengthY=.06+.19*rnd.y;
      float width=.008+.014*clamp(1.-d.y/lengthY,0.,1.);
      float tail=smoothstep(-.012,.014,d.y)*(1.-smoothstep(.025,lengthY,d.y));
      float line=tail*(1.-smoothstep(width-aa,width+aa,abs(d.x)));
      float stream=vertical*wet*life*smoothstep(.29,.63,rnd.x);
      col+=stream*line*(light*(.18+.24*smoothstep(-aa,aa,d.x))-.31*col);
      vec2 lens=d*vec2(19.,32.);
      float edge=.46+aa*5.;
      float head=stream*(1.-smoothstep(1.-edge,1.+edge,length(lens)));
      mask*=1.-stream*line;
      if(head>mask){beadAt.xy=lens;mask=head;}
    }
    if(mask<.005)return col;
    float rim=smoothstep(.26,.82,length(beadAt.xy));
    vec3 bent=col*(.96-.52*rim)+light*(.063+beadLight(beadAt.xy));
    return mix(col,bent,nearFade*mask);
  }
`
