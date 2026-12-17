import {fleet} from '../../vehicles/fleet.js'

// The shops beyond the practice boundary have their own pavements. Measure
// them from the same datum as the awnings, including in the rear-view mirrors.
export const shopFront=side=>side<0?-6.8:5.96

export function streetExtension(theme){
  const strips=[]
  if(theme!=='street'&&theme!=='lot')return strips
  for(const dir of [-1,1])for(const side of [-1,1]){
    const face=shopFront(side)
    const trees=[]
    for(const [i,offset] of (side>0?[27.06,34.34,42.56]:[28.81,38.16,45.18]).entries()){
      // The awning projects 0.51 m. Allow room for all three crown planes
      // and clear the street at both ends of each block.
      const x=dir*offset,z=face-side*(1.994+.073*Math.sin(x))
      const key=(i*5+dir+2*side+9)%8
      const h=side>0?[5.31,6.28,7.04][i]:[7.14,4.97,6.28][i]
      trees.push({x,z,h:h+.263*Math.sin(x),rx:1.768+.332*Math.sin(x),rz:1.088+.14*Math.sin(x+.74),key})
    }
    strips.push({x:dir*36.28,z:face-side*1.591,w:22.81,l:3.182,side,trees})
  }
  return strips
}

// Decorative parked cars on the following block, well beyond the exercise.
// Keep both kerb gaps independent of the chosen vehicle in the foreground.
export function backgroundParking(theme){
  if(theme!=='street'&&theme!=='lot')return []
  return [[31.92,1,'b17',.017],[-37.22,1,'golf',-.026],[43.38,-1,'golf',.013]]
    .map(([x,side,id,turn])=>{
      const car=fleet.find(v=>v.id===id)
      const z=shopFront(side)-side*(3.182+car.w/2+.281)
      return {...car,x,z,yaw:side*Math.PI/2+turn,color:id==='b17'?0xe5e6e2:x<0?0x9d1f21:0x2a3843}
    })
}
