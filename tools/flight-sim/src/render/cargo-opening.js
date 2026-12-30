import {holdZ} from '../sim/player-turn.js'

// Clear openings from Boeing 747-8 AC §2.7.4 and Airbus A380 AC §2-7-0,
// fig. 008. Frame margins, corner radii and sill station fit our lofts.
const margin=.11,radius=.165,top=-.65,bottom=-2.55
const height=top-bottom
export const cargoFloor=2.987,dollyFloor=.704
const halfWidth=wide=>(wide?3.11:2.64)/2+margin

// Both the moving panel and the aircraft cutout use this rounded profile.
// The gasket line stays visible when the door is stowed.
export const cargoCutout=`
  if(p.x>1.25&&abs(p.z-(${holdZ.toFixed(3)}))<2.&&p.y<0.){
    vec2 q=abs(p.zy-vec2(${holdZ.toFixed(3)},${((top+bottom)/2).toFixed(3)}))
      -vec2(mix(${halfWidth(false).toFixed(3)},${halfWidth(true).toFixed(3)},airbus),${(height/2).toFixed(3)})+${radius};
    float seam=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-${radius};
    float aa=max(.001,fwidth(seam));
    if(holdOpen>.01&&seam<0.)discard;
    float gap=(1.-smoothstep(.006,.011+aa,abs(seam)))*min(1.,.022/aa);
    diffuseColor.rgb*=1.-.76*gap;
  }
`

export function cargoProfile(wide){
  const half=halfWidth(wide),hingeY=5.5+top
  // At z=-20 both aircraft have a constant section. Match the extra
  // shoulder fullness in a380-body.js, including along the lower jamb.
  function skin(d){
    const c=(d+(wide?1.34:.705))/(wide?3.93:3.241)
    return (wide?3.57:3.246)*Math.sqrt(1-c*c)*(wide?1+.068*c*c:1)
  }
  function widthAt(d){
    const q=Math.max(0,radius-Math.min(d,height-d))
    return half-radius+Math.sqrt(Math.max(0,radius*radius-q*q))
  }
  const lip=skin(hingeY-cargoFloor)-.123
  return {height,hingeY,half,skin,widthAt,lip,axis:skin(0)+.033,anchors:wide?[-1.46,1.46]:[0],
    clear:half-margin,head:cargoFloor+(wide?1.75:1.68),travel:wide?2.405:2.36}
}
