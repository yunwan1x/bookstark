// A contact constraint can stop the chassis with a drive pedal still
// pressed. Keep the selected gear and pedal state distinct from Auto Hold.
export const blocked=s=>!!s.rigid?.still&&s.v===0&&!s.hold
export const movementText=s=>s.hold?'驻停':blocked(s)?'受阻':'行驶中'
