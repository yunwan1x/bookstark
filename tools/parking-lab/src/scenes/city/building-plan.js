import {footway,inPlaza} from './cycleway.js'
import {pose,junctions} from './route.js'
import {rand} from './geom.js'
import {compound,lotAt,school} from './lots.js'

// Use the same envelope for the near shop rows and the skyline behind them.
// A straight 18 m shop module is too wide on the inside of a bend. Measure
// both ends of the buildable strip in the tangent at the middle of the lot.
export function streetLot(s,side){
  if((s+(side>0?0:4))%18||s>=2340&&s<5550||inPlaza(s))return
  if(junctions.some(j=>(!j.side||side===j.side)&&Math.abs(s-j.s)<j.half+14))return
  const setback=Math.max(...[-9,0,9].map(d=>side*footway(s+d,side)))+4.35+rand(s,side)*1.17
  const depth=12+rand(s+1,side)*2.4
  const back=setback+depth+5.45
  const mid=pose(s),dx=Math.sin(mid.yaw),dz=-Math.cos(mid.yaw)
  let width=17.32
  for(const u of [s-9,s+9])for(const offset of [setback,back]){
    const end=pose(u,side*offset)
    const half=Math.abs((end.x-mid.x)*dx+(end.z-mid.z)*dz)
    width=Math.min(width,2*half-.62)
  }
  if(!(width>0))return
  const plan=buildingPlan({s,side})
  const yard=lotAt(s,side)?4.63:plan.form==='garden'||plan.form==='school'?5.45:0
  return {s,side,setback,width,depth,back,front:setback+yard,plan}
}

// Fixed addresses give the driver a sequence of recognisable landmarks.
// Each entry is [station, sign, curtain wall finish, occupied upper floors].
const lobbies=new Map([
  [1512,[36,1,8]],[1598,[38,3,5]],[1674,[37,2,10]],
  [1778,[20,1,7]],[1872,[12,0,9]],[1958,[38,3,6]],[2142,[36,2,8]]
])

function buildingPlan({s,side}){
  if(side>0){
    if(s===180)return {form:'garage'}
    if(s===324)return {form:'promenade'}
    if(s===864)return {form:'station'}
  }
  if(school(s,side))return {form:'school',levels:4,kind:2}
  const parking=lotAt(s,side)
  if(!parking&&compound(s,side))return {form:'estate'}
  if(lobbies.has(s)){
    const [sign,kind,levels]=lobbies.get(s)
    return {form:'lobby',kind,levels,sign}
  }
  // A glazed atrium and a lower retail wing on either side of it.
  if(side>0&&s>=1746&&s<=1782)return {form:s===1764?'atrium':'gallery',levels:s===1764?4:3,kind:3,sign:39}
  const k=rand(s,side+71),variant=rand(s,side+19)
  if(s>1390&&s<2340){
    const kind=Math.floor(rand(Math.floor(s/54),side+9)*4)
    if(!parking&&k<.105)return {form:'pavilion',kind,levels:0}
    if(k>.86||s===1818||s===1868)return {form:'gallery',kind,levels:2}
    return {form:'office',kind,levels:2+Math.floor(variant*5)}
  }
  if(s<540){
    if(!parking&&(s>=0&&s<54&&side>0||k<.095))return {form:'pavilion',levels:0}
    return {form:k<.64?'brick':'mansion',kind:k<.64?2:0,levels:2+Math.floor(variant*4)}
  }
  const kind=variant<.46?1:3
  if(!parking&&k>.79)return {form:'garden',kind,levels:7+Math.floor(variant*5)}
  if(k<.14)return {form:'mansion',kind:0,levels:3+Math.floor(variant*4)}
  if(s>5500&&k<.36)return {form:'brick',kind:2,levels:2+Math.floor(variant*2)}
  return {form:'loggia',kind,levels:2+Math.floor(variant*4)}
}
