// Metres from the centre bridge. These datums drive the trim and the
// driver animation, including the tips of the inclined DM-i selector.
export const sealSelector=-.238
export const sealParking=.043
export const sportSwitch=i=>i?-.276+i*.034:-.284
export function consoleControls(car){
  const dmi=car.id==='sealdmi',sport=car.id==='su7'
  const y=(dmi?.351:.36)*car.h
  const key=(x,z,h)=>[x,y+h,z]
  if(dmi)return {
    gear:key(0,sealSelector-.027,.078),brake:key(0,sealSelector+sealParking,.015),
    start:key(-.076,-.332,.012)
  }
  if(sport)return {
    start:key(-.061,sportSwitch(0),.012),brake:key(-.055,sportSwitch(3),.01)
  }
  return {start:key(-.066,-.318,.011),brake:key(-.063,-.167,.017),gear:key(0,-.265,.067)}
}

// Short electronic selector and EPB rocker for the compact cockpit.
export function compactSwitches(top,car,bezel,sweep){
  const {gear:[x,,z],brake:[u,,v]}=consoleControls(car)
  const bright=0xb6bdc2,dark=0x111519,edge=0x35393e
  bezel(top,x,z,.091,.155,.017,[
    [0,0],[.002,.004,dark],[.004,.005,bright,2],[.005,.005,edge],[.007,.005,dark]
  ],0x16191b)
  bezel(top,x,z,.03,.109,.009,[[0,.005],[.003,.006,edge]],0x05080a)
  bezel(top,x,z,.022,.056,.009,[[0,.006],[.001,.038,edge],[.003,.05,0x686965,2]],dark)
  bezel(top,x,z,.043,.069,.015,[
    [0,.033],[.001,.05,dark],[.002,.06,edge],[.004,.064,bright,2],[.006,.067,dark]
  ],0x0b1014)
  for(let i=0;i<4;i++){
    const a=z-.022+.013*i
    sweep(top,[[a,.0675,bright],[a+.001,.0675,bright]],-.01,.01)
  }
  bezel(top,u,v,.057,.064,.01,[[0,0],[.003,.005,0x63696e,2],[.005,.006,dark]],0x090b0e)
  bezel(top,u,v,.045,.042,.006,[[0,.006],[.003,.015,edge],[.005,.017,dark]],0x24292f)
  sweep(top,[[v+.014,.017,bright],[v+.017,.017,bright]],u-.016,u+.016)
  bezel(top,u,v-.002,.018,.018,.0089,[[0,.017],[.001,.0175,bright]],dark)
  for(const [a,b,x1,x2] of [[-.006,.003,-.002,-.001],[-.006,-.005,-.001,.003],[-.002,-.001,-.001,.003],[-.005,-.002,.002,.003]]){
    sweep(top,[[v+a,.0178,bright],[v+b,.0178,bright]],u+x1,u+x2)
  }
}
export function startButton(top,car,bezel,sweep){
  const {start:[x,,z]}=consoleControls(car)
  const glow=0x92e4d5
  bezel(top,x,z,.041,.041,.02,[
    [0,0],[.001,.006,0x191c20],[.003,.009,0xadb5b5,2],[.004,.009,0x0a0e12],
    [.005,.010,glow],[.006,.011,0x222829]
  ],0x161b20)
  bezel(top,x,z,.014,.014,.0069,[[0,.011],[.001,.0114,glow]],0x151c22)
  sweep(top,[[z-.011,.0117,glow],[z,.0117,glow]],x-.00075,x+.00075)
}
