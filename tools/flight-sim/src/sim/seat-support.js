// Dimensions in the simulator's business-class seat frame, metres.
export const consolePad={offset:.072,y:.781,height:.038,depth:.448}
export const sidePad={offset:.298,y:.742,height:.061,depth:.716}
export const seatOffset=upper=>upper?.444:.39

// Passengers face -Z, so the hand with positive local X is to the
// left in cabin coordinates. The paired seats share a centre console.
export function consoleHand(x,upper){
  const centre=upper?Math.sign(x)*1.154:Math.round(x/2.245)*2.245
  return Math.sign(x-centre)
}
