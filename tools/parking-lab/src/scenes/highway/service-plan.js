import {coachSize,stakeSize} from '../../vehicles/heavy-spec.js'

// The court sits between the through lorry row and the service building.
// Both pedestrian crossings interrupt the parking stripes and keep-clear
// hatching. The roadside sign is off the pedestrian ramp and the aisle.
export const checkBay=37.5,promenade=46.2,facade=56.7,entrance=10.5
export const entryHalf=1.594,entryPlane=facade-.165
export const hallStart=-4,hallEnd=24,hallBack=72.63
export const chargers=[-35,36],chargeTail=44.94
export const rows=[-42,-38.5,-35,-31.5,-28,-24.5,-21,-17.5,-10.5,-7,-3.5,0,3.5,7,14,17.5,21,24.5,28,31.5,35,38.5,42]
export const coaches=[-45,-30,-15,0,15,30,45]
export const pumps=[49,54.265,59.53,64.8]
export const occupiedSocket=j=>j===0||j===2
// Curbs define both the tapered landscaped islands and their physical
// edge. Keep the passenger merge open between the lorry and fuel lanes.
const verge=[[121,64,68],[124,60,72],[131,56,74],[144,52,68],
  [157,46,61],[172,39,51],[178,38,46],[182,40,43]]
const splitter=[[58,20.28,22.35],[61,19.68,24.86],[68,19.32,27.785],[83,19.32,28.2],
  [115,18.09,27.49],[136,17.46,24.91],[153,17.046,20.122],[158,17.438,18.74]]
const pair=rows=>[rows,rows.map(([d,a,b])=>[-d,a,b])]
export const pumpDivider=[[82,42.46,42.96],[83.31,41.567,43.831],[102,41.567,43.831],[103.34,42.46,42.96]]
export const islands=[...pair(verge),pumpDivider,...pair(splitter)]
export function islandEdges(rows){
  const edges=rows.map(([d,x])=>[x,d]).concat(rows.map(([d,,x])=>[x,d]).reverse())
  return edges.map(([x,d],i)=>[x,d,...edges[(i+1)%edges.length]])
}
export const courtLights=[-73,76].map(d=>({x:70.34,d,w:.569,l:.569,h:18.73}))
export const checkSign={x:46.79,d:7.04}
export const boards=[
  [2,41.81,-91,3.79,1.798,2.013],[23,25.31,-73,3.16,1.556,1.796],
  [19,checkSign.x,checkSign.d,2.137,1.089,1.322,1],[12,40.74,54,2.931,1.437,1.864],
  [20,21.23,-59,2.312,1.328,1.854],[26,26.25,80,2.956,1.541,1.454],
  [12,66.047,122.175,3.769,1.997,2.332]
]
const visitors=[
  ...rows.filter((d,i)=>i%4!==2&&i!==11&&i!==20)
    .map((d,i)=>({d,x:26.15,angle:i%3===1?Math.PI*.5:-Math.PI*.5})),
  ...chargers.flatMap(d=>[-2,-1,0,1,2].filter(occupiedSocket)
    .map(j=>({d:d+j*3.28,angle:-Math.PI*.5,charging:true}))),
  ...coaches.filter((d,i)=>[0,2,3,5].includes(i)).map(d=>({x:15.05,d,angle:.4,truck:true})),
  {x:51.63,d:96.74,angle:0,fuel:true},{x:62.16,d:86.9,angle:0,fuel:true},
  {x:55.1,d:-72.75,angle:Math.PI*.5},{x:55.1,d:-65.75,angle:-Math.PI*.5}
]
// Give each vehicle a stable garage model. Park against a common rear
// datum at the fast chargers so the cable reaches even a shorter car.
export function serviceFleet(s,model,truck){
  let i=13000
  return visitors.map(({x,d,angle,truck:heavy,charging,fuel})=>{
    if(charging||fuel)while(model(i).ev!==!!charging)i++
    const id=i++,car=heavy?(d===-45||d===0?coachSize:d===30?stakeSize:truck):model(id)
    const offset=charging?chargeTail-car.l*.5:x
    return {id,angle,l:car.l,w:car.w,h:car.h,offset,s:s+d,type:heavy?'truck':'car',
      heavy:car.heavy,charging,fuel,parked:true,v:0,signal:0,travel:0,brake:false,detailRange:17}
  })
}
export function serviceObjects(){
  return [{x:66.88,d:0,w:20.6,l:108,h:13.7},
    {x:51.57,d:0,w:10.82,l:109,h:.15},
    {x:74.39,d:90,w:10.26,l:24.72,h:5},
    {x:44.31,d:69.382,w:2.927,l:.78,h:10.812},
    {x:46.448,d:-57,w:2.666,l:1.074,h:10.72},
    ...courtLights,
    ...pumps.map(x=>({x,d:92,w:1.19,l:22.1,h:2.5})),
    ...islands.flatMap(rows=>islandEdges(rows).map(([x,d,X,D])=>({
      x:(x+X)/2,d:(d+D)/2,angle:Math.atan2(X-x,D-d),l:Math.hypot(X-x,D-d)+.16,w:.217,h:.294
    }))),
    ...[-91,-68,68,93].flatMap(d=>(d===93?[12.06]:[12.06,76.51]).map(x=>({x,d,w:2.13,l:7.42,h:1.3}))),
    ...[-129,-76,-35,41,79,131].map(d=>({x:9.81,d,w:.42,l:.42,h:7.39})),
    ...boards.flatMap(([,x,d,w,h,above,side])=>[-.31,.31].map(k=>({
      x:x+(side?0:k*w),d:d+(side?k*w:0),w:.116,l:.116,h:h+above}))),
    {x:20.82,d:0,w:2.72,l:108,h:1.3},
    ...chargers.flatMap(mid=>[
      ...[-2,-1,0,1,2].map(j=>({x:45.68,d:mid+j*3.28,w:.937,l:1.17,h:2.12})),
      ...[-1,1].map(k=>({x:45.13,d:mid+k*8.19,w:1.14,l:.493,h:3.98}))
    ])]
}
