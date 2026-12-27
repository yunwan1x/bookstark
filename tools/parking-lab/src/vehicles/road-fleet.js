import {trafficFleet} from './fleet.js'

// Traffic-only. Independent of the six lesson slots and the saved driver index.
// Dimensions, wheel fitments and the reference years are in docs/road-cars.md.
function model(id,name,mm,tyre,color,suv=false,brand='比亚迪'){
  const [l,w,h,wb,track,rearTrack,front,rear]=mm.map(v=>v/1000)
  const [width,ratio,inch]=tyre.match(/\d+/g).map(Number)
  const tireRadius=(inch*12.7+width*ratio/100)/1000
  const phev=id==='qinplus'||id==='songplus'
  return {id,name:brand+' '+name,l,w,h,wb,track,rearTrack,front,rear,tyre,tireRadius,color,suv,ev:brand==='比亚迪'&&!phev,phev}
}
const qin=model('qinplus','秦 PLUS DM-i',[4765,1837,1495,2718,1580,1590,982,1065],'215/55 R17',0x324f77)
const yuan=model('yuanplus','元 PLUS',[4455,1875,1615,2720,1575,1580,888,847],'215/55 R18',0x3176a6,true)
const gull=model('seagull','海鸥',[3780,1715,1540,2500,1500,1500,655,625],'175/55 R16',0xe7ed65)
const song=model('songplus','宋 PLUS DM-i',[4775,1890,1670,2765,1630,1630,1010,1000],'235/50 R19',0x688599,true)
const magotan=model('magotan','迈腾',[4865,1832,1471,2871,1586,1572,904,1090],'215/55 R17',0x393f49,false,'大众')
const g28=model('g28','325Li',[4838,1827,1454,2961,1583,1599,798,1079],'225/45 R18',0x1d5395,false,'宝马')
const xtrail=model('xtrail','奇骏',[4675,1820,1722,2706,1575,1570,963,1006],'225/60 R18',0xe8e5de,true,'日产')
export const roadAdditions=[qin,yuan,gull,song,magotan,g28,xtrail]
export const isRoadCar=id=>roadAdditions.some(c=>c.id===id)
export const roadsideFleet=[...trafficFleet,...roadAdditions]

// Preserve the calibrated opening sequence, seven-slot taxi cadence and
// existing car IDs. Resolve only once, including for the parking-bay search.
const additions=new Map([
  [8,qin],[9,song],[11,yuan],[13,gull],[15,song],[16,yuan],
  [18,qin],[19,gull],[21,song],[22,yuan],[25,gull],[27,qin],
  [10,magotan],[12,g28],[20,xtrail],[23,magotan],[24,g28],[26,xtrail]
])
const rotation=Array.from({length:28},(_,i)=>additions.get(i)||trafficFleet[i*3%trafficFleet.length])
// City lesson #600 has a measured wheel path over the ramp lip. Preserve
// its exact model independently of the ordinary 28-car traffic rotation.
const driveway=trafficFleet.find(car=>car.id==='golf')
export const roadModel=id=>id===600?driveway:rotation[id%rotation.length]
const finishes={
  magotan:[0x313943,0x454849,0xedece9,0xa3a49d,0x232631,0x3a4558,0xbcbec1],
  g28:[0x1b4f8f,0xefefed,0x354053,0x214b81,0x8e939e,0x2c2d31,0xe9e6df],
  xtrail:[0xedece8,0x9ea3a7,0x565248,0x424a52,0xbec0bd,0x833837,0xf6f5f4],
  qinplus:[0x31496a,0xe1e3e2,0xf8f7f4,0x4a5056,0x272c33,0xf1f2f5,0x7e8994],
  yuanplus:[0x2879ab,0xa8b8c5,0xe4e5e7,0x546679,0x335f82,0xf0f0ef,0x7c2e35],
  songplus:[0x628595,0x4b515b,0xf2f4f5,0x282b36,0x829aab,0xabaeaf,0xeeeae2],
  seagull:[0xdef052,0xf7f7ef,0xcce3d8,0x38424c,0xf3d8d1,0xe7ebe9,0xabcfca]
}
export function roadPaint(id){
  const colors=finishes[roadModel(id).id]
  return colors?.[(Math.floor(id/28)+id%28)%colors.length]
}
