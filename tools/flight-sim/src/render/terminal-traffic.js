// World plans are in (u, depth). Vehicle geometry points along local +X.
// Keep these plans independent of WebGL so they also serve walkway tests.
const paint=[0xd5d6d5,0x39495b,0x8a939c,0x69252c,0x222932,0x324c6c,0x567171,0xebe9de]
const fleet=[[0xb61322,0xa70819,0xce2531,0xab1521,0xc31e2c,0xb20c19],
             [0x172331,0xdcdedb,0x172029,0x203043,0x181b21,0x344451]]
export const roadHeight=[.002,.0186,-.0039]

export function car(k,u,d,yaw,index,cab=false,level=cab?1:0){
  const {hk}=k
  const spec={u,d,yaw:yaw-Math.PI/2,index,cab,hk,level,
    y:roadHeight[level],color:cab?fleet[hk?0:1][index%6]:paint[index%paint.length],
    wagon:!cab?index%3===0:hk?index===2||index===4:index%3!==1}
  k.car?.(spec)
  return spec
}

// One-way express lane. Spacing is irregular but invariant, including
// across the wrap. Traffic descends past the two portals before recycling.
export const rollingRadius=.317
export function passing(k,level){
  for(const [i,u] of [-74,-53,-22,21,69].entries()){
    const index=i*5+level
    k.car?.({u,d:109.06,y:roadHeight[level],level,index,hk:k.hk,yaw:0,cab:false,
      moving:true,wagon:i%2===0,color:paint[index%paint.length]})
  }
}
export function motion(car,t){
  if(!car.moving)return {u:car.u,y:car.y,roll:0,grade:0}
  const travel=t*(car.level===1?5.35:6.05)
  const u=((car.u+travel+80)%160+160)%160-80
  const a=Math.max(0,Math.min(1,(Math.abs(u)-65)/11))
  return {u,y:car.y-4.5*a*a*(3-2*a),roll:-travel/rollingRadius,
    grade:-Math.sign(u)*Math.atan(27*a*(1-a)/11)}
}
