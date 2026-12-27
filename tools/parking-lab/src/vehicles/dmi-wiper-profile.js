// Parametric blade, connector and two faces of the spring arm extracted
// from the parked Seal DM-i mesh. Stations are fractions of body length;
// v=0 at the outer windshield rail and 1 at its centre. Lift is in metres.
const BLACK=15,DARK=7,RUBBER=6
function location(s,t,off,d){
  const e=Math.min(1,Math.max(0,Math.min(t,1-t)/.016))
  const cap=.37+.63*e*e*(3-2*e)
  const path=-.2231+(s<0?.00058:0)+.0031*(1-t)**2+.00072*t**2
  return [path+off*cap,(s<0?.09:.139)+t*(s<0?.789:.691),d*cap]
}
// Centre of the original inboard mounting end, not a separate guessed pivot.
export const dmiWiperPivot=s=>location(s,.486+.488,-.0005-.0058+.00003,.0105)
export const dmiBladeEdge=(s,t)=>location(s,t,-.00069,.001)
export function dmiWiperStrips(s,strip,point){
  const blade=(t,off,d)=>{
    const [u,v,lift]=location(s,t,off,d)
    return point(u,v,lift)
  }
  // Taper the rubber and give the spring strip, hinged connector and
  // returning arm different silhouettes against the painted lid.
  const ribs=[[-.00069,.001],[-.00043,.004],[-.00012,.006],[.00004,.0064],[.00061,.002],[.0003,.0004]]
  const samples=[0,.006,.016,.05,.104,.18,.26,.32,.38,.46,.55,.63,.71,.79,.86,.932,.978,.992,1]
  const line=([width,d])=>samples.map(t=>blade(t,width,d+.0017*Math.sin(Math.PI*t)))
  for(let j=1;j<ribs.length;j++)strip([0,DARK,BLACK,RUBBER,DARK,BLACK][j],line(ribs[j-1]),line(ribs[j]))
  const boss=(off,d)=>[.431,.445,.46,.51,.525,.537].map((t,j)=>{
    const size=[.48,.86,1,1,.89,.54][j]
    return blade(t,off*size,.006+d*size)
  })
  strip(BLACK,boss(-.00099,.001),boss(-.00083,.006))
  strip(DARK,boss(-.00083,.006),boss(.00044,.006))
  strip(RUBBER,boss(.00044,.006),boss(.00052,.002))
  const arm=(off,d)=>Array.from({length:16},(_,i)=>{
    const t=i/15
    return blade(.486+.488*t,-.0005-.0058*t**1.4+off,.0105+.004*Math.sin(Math.PI*t)+d)
  })
  strip(DARK,arm(-.00045,.001),arm(.00051,.001))
  strip(BLACK,arm(.00051,.001),arm(.00048,-.003))
}
