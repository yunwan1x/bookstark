// A contact constraint can stop the chassis with a drive pedal still
// pressed. Keep the selected gear and pedal state distinct from Auto Hold.
export const blocked=s=>!!s.rigid?.still&&s.v===0&&!s.hold
export const movementText=s=>s.hold?'驻停':blocked(s)?'受阻':'行驶中'
// Use the displayed tenth of a km/h at the parking camera's 12 km/h
// exit threshold. The standby display also runs on open roads.
export const drivingPace=s=>Math.round(Math.abs(s.v??0)*36)>=120?'行驶中':'低速行驶'
