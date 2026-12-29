import {aisle,exits,upperRise,economyRows} from './walk.js'

// Both window seats are aligned to the same physical main-deck aperture.
const windowZ=-26.95+(55+.5)*.666
const views=exits.map((z,i)=>({x:-aisle,y:1.61,z:z-(i===1?4.87:4.1),yaw:Math.PI,zone:i}))
views[3]={x:0,upper:1,y:upperRise+1.49,z:-28.92,yaw:Math.PI,zone:0}
const upper380={x:-aisle,upper:1,y:upperRise+1.49,z:-27.1,yaw:Math.PI,zone:0}
views[4]={x:-1.21,y:1.456,z:-28.605,yaw:0,zone:0}
for(const side of [-1,1]){
  views.push({x:side*2.71,y:1.172,z:windowZ,yaw:-side*1.49,zone:2,side,row:economyRows[9]})
}
export function cabinView(model,index){
  return index===3&&model==='a380'?upper380:views[index]||views[0]
}
