// Car-local dimensions in metres. Return inclusive whole centimetres above
// or below the specified eye height. A valid base setting must include zero.
// The entire ±14 cm fore/aft adjustment stays available at every height.
export function seatLimits({l,h,eye}){
  const near=.045
  const front=-.08-.14,back=-.08+.14
  // At the rear stop the sight line to the nose must clear the dashboard
  // at z=-.192l. Below this, the dashboard replaces the modelled blind edge.
  const hood=.56*h,dash=.61*h
  const low=Math.max(dash+near,hood+(dash-hood)*(l/2+back)/(.308*l))
  // The windscreen slopes rearward by .14l over .35h. Leave space for the
  // near plane even at the forward stop and keep below the headliner.
  const rake=.14*l/(.35*h)
  const glass=dash+(front+.192*l-near*Math.hypot(1,rake))/rake
  const high=Math.min(.946*h-near,glass)
  return {min:Math.max(-10,Math.ceil(100*(low-eye)-1e-9)),
    max:Math.min(12,Math.floor(100*(high-eye)+1e-9))}
}
