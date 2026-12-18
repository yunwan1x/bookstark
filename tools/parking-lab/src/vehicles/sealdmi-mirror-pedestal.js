// The 2023 DM-i fixed door wing starts behind the small sail triangle and
// follows the lower glass trim. Only the short nested tip rises into the
// existing mirror housing. The optical pose is an input, not fitted here.
// Lateral station, height, fore and aft edges, lower and upper half depths.
const sections=[
  [-.140,-.084,-.270,.006,.013,.015],
  [-.126,-.081,-.259,.009,.012,.015],
  [-.116,-.077,-.234,.010,.011,.015],
  [-.093,-.072,-.200,.008,.010,.014],
  [-.067,-.065,-.158,.004,.009,.014],
  // A shallow rear relief keeps the inboard lower mirror corner clear
  // at full yaw, pitch and fore-aft trim, without moving the front edge.
  [-.044,-.058,-.122,-.004,.009,.015],
  [-.020,-.052,-.094,-.010,.010,.017],
  [ .003,-.045,-.071,-.005,.010,.018],
  [ .024,-.037,-.049,.026,.011,.019],
  [ .044,-.033,-.017,.037,.010,.015],
  [ .055,-.033, .016,.039,.006,.009]
]

export function dmiPedestalRows(halfWidth,side,{y,z}){
  return sections.map(([x,level,front,rear,low,high])=>
    Array.from({length:24},(_,j)=>{
      const a=Math.PI*j/12,roll=Math.cos(a),t=.5+.5*Math.sin(a)
      // The leading edge stays thin and rides the rising black belt.
      // Camber and depth build toward the fixed shoe inside the pod.
      const camber=.005*(t-.5)
      const section=Math.sign(roll)*Math.abs(roll)**.78*(roll>0?high:low)*(.72+.28*t)
      return [side*(halfWidth+x),y+level+camber+section,z+front+(rear-front)*t]
    })
  )
}
