import {beadGrowth} from '../sim/rain-supply.js'
import {streakMask} from './rain-streak.js'

// Anchored paths in the windshield plane. Sample absolute simulation time so
// paused frames and returning to the cockpit need no integration or catch-up.
export function rainPaths(count=272){
  const beads=new Float32Array(count*4),axes=new Float32Array(count*2)
  const noise=n=>{
    const a=Math.imul(n^(n>>>16),0x45d9f3b)
    const b=Math.imul(a^(a>>>16),0x45d9f3b)
    return ((b^(b>>>16))>>>0)/4294967296
  }
  const tracks=Array.from({length:count},(_,i)=>({
    offset:noise(89431*i+7),period:2.3+2.1*noise(33893*i+133)
  }))
  const paths={beads,axes,update,swept,revision:0}
  function swept(k,view,drive,pressure,scale){
    const delay=.08+.29*(beads[k+2]*4.73%1)
    return streakMask(tracks[k/4],view,drive,pressure,scale,delay)
  }
  let lastTime,lastPressure,lastLight,lastFilm,lastDrift,lastGap,lastTick
  function update(time,pressure,lit=1,film=1,lateral=0,gap=0){
    if(time===lastTime&&pressure===lastPressure&&lit===lastLight&&film===lastFilm&&lateral===lastDrift&&
      gap===lastGap&&gap?.tick===lastTick)return false
    lastTime=time;lastPressure=pressure;lastLight=lit;lastFilm=film;lastDrift=lateral;lastGap=gap;lastTick=gap?.tick
    paths.revision++
    // The oncoming flow carries beads up and out on the sloping glass.
    const wind=pressure/(pressure+2200)
    const dy=wind*255-58
    // A downward streak leans the other way. Ease through a round bead
    // where the upward flow just balances gravity.
    const tilt=dy/Math.hypot(dy,23)
    const light=.74+.26*lit
    for(let i=0;i<count;i++){
      const track=tracks[i],{offset,period}=track
      const cycle=offset+time/period,life=Math.floor(cycle),age=cycle-life
      const seed=Math.imul(i+1,83219)^Math.imul(life,325151)
      const x=(noise(seed)-.5)*1830,y=noise(seed^9983)*670-80
      const size=noise(seed^6151),drag=noise(seed^7919)
      const slide=age*(.28+.72*age)*(.41+.68*size)
      const drift=.69+.42*drag
      const dx=(x*.083*wind+lateral)*drift
      track.x=x;track.y=y;track.age=age
      track.dx=dx*slide;track.dy=dy*slide*drift
      beads[4*i]=x+track.dx+Math.sin(age*9+offset*8)*1.7
      beads[4*i+1]=y+track.dy
      beads[4*i+2]=1.59+3.8*size**1.4
      // Fade completely before the next random point of attachment.
      // Thin out individual tracks as the pane dries. A stable threshold
      // per track keeps the same beads through a pause or a camera switch.
      const cover=Math.min(1,Math.max(0,(film-.88*noise(i+377))/.12))
      // Stop feeding existing tracks, including beads still forming at
      // the shower edge. Attached water continues to slide and drain.
      const growth=beadGrowth(gap,age,period,drag)
      beads[4*i+3]=cover*Math.min(1,growth,(1-age)*4.6)*(.54+.33*size)*light
      axes[2*i]=dx*.012*tilt
      axes[2*i+1]=1+Math.abs(dy)*(.002+.007*size*age+.004*drag)
    }
    return true
  }
  return paths
}

// The small stationary beads are in shallow focus. Build them in the
// droplet's local frame, with a dark upper meniscus and a broken reflection
// of the ground below. Use the same pane after a camera or aircraft change.
export function paintRain(canvas){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  let seed=72913
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  c.clearRect(0,0,w,h)
  for(let i=0;i<10800;i++){
    const x=w*rand(),y=h*rand(),r=.5+rand()**4*3.03
    const tail=rand()**5,slant=(x/w-.5)*-.84+(rand()-.5)*.34
    c.save()
    c.translate(x,y)
    c.rotate(slant)
    c.scale(r,r*(.82+tail*1.18))
    c.globalAlpha=.36+.61*rand()
    const glow=c.createRadialGradient(-.09,-.28,.03,0,0,1.06)
    glow.addColorStop(0,'#03090fa8')
    glow.addColorStop(.57,'#09101e9a')
    glow.addColorStop(.82,'#829fb55c')
    glow.addColorStop(1,'#93aab600')
    c.fillStyle=glow
    c.fillRect(-1.2,-1.2,2.4,2.4)
    const offset=rand()*.94-.47
    c.fillStyle=rand()<.19?'#ffddabe3':'#d1ecffdc'
    c.beginPath()
    c.ellipse(offset,.49,.31+.22*rand(),.15+rand()*.17,-offset*.91,0,Math.PI*2)
    c.fill()
    if(r>1.24){
      c.strokeStyle='#90aac27a'
      c.lineWidth=.11+rand()*.13
      c.beginPath()
      c.arc(0,0,.73,3.15+offset,4.21+offset)
      c.stroke()
    }
    c.restore()
  }
}

// The mobile drops share a single instanced quad. Use the stable bead
// radius as a variation key, so highlights do not swim during a slide.
export const dropVertex=`
  attribute vec4 bead;
  attribute vec2 axis;
  varying vec2 p;
  varying float fade,seed;
  void main(){
    p=position.xy;
    fade=bead.w;
    seed=fract(bead.z*19.17);
    vec2 xy=bead.xy+bead.z*(vec2(p.x,0.)+axis*p.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(xy,0.,1.);
  }`
export const dropFragment=`
  uniform sampler2D paneOutside;
  uniform vec2 paneSize;
  varying vec2 p;
  varying float fade,seed;
  void main(){
    vec2 q=p;
    q.x=q.x*(1.12+.17*q.y)+(.26*seed-.13)*q.y*q.y;
    float r=length(q);
    float edge=1.-smoothstep(.69,1.,r);
    float rim=smoothstep(.49,.83,r)*clamp(.29-.59*q.y+(.71-seed)*q.x,0.,1.);
    vec2 g=(q-vec2(.72*seed-.36,-.49))*vec2(1.,1.72);
    float glint=1.-smoothstep(.04,.44,length(g));
    float sky=1.-smoothstep(.08,.4,length((q-vec2(-.27,.58))*vec2(.7,1.65)));
    vec3 reflection=mix(vec3(.27,.44,.65),vec3(.81,.57,.31),smoothstep(.78,.95,seed));
    vec3 col=vec3(.009,.018,.03)+rim*vec3(.19,.26,.38)+glint*reflection+sky*.124;
    // Bend the actual image of the sky and approach lights through
    // the two sides of the meniscus. Blend in linear light.
    float radius=1./max(.02,fwidth(p.x));
    if(paneSize.x>0.){
      float reach=min(3.4*radius,.027*min(paneSize.x,paneSize.y));
      vec2 ray=-q*reach*(.55+.93*r);
      vec2 uv=gl_FragCoord.xy/paneSize;
      vec3 outer=sRGBTransferEOTF(texture2D(paneOutside,uv+ray/paneSize)).rgb;
      vec3 inner=sRGBTransferEOTF(texture2D(paneOutside,uv+.56*ray/paneSize)).rgb;
      vec3 field=mix(outer,inner,.39);
      col=col*.68+field*(.19+.72*r)+max(outer,inner)*(.63*glint+.28*rim);
    }
    gl_FragColor=vec4(col,fade*edge*min(1.,.7+.28*rim+.58*glint+.22*sky));
    #include <colorspace_fragment>
  }`
