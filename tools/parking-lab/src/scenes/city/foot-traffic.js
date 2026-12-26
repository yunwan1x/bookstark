// Project a pedestrian into the moving vehicle's local frame. Distances
// in the simulation are measured from the centre of each vehicle. Keep
// the bumper and a margin clear, letting adjacent lanes continue to flow.
export function pedestrianGap(person,s,x=0,yaw=0,large=false){
  if(!person)return Infinity
  const ds=person.s-s,dx=person.l-x
  if(Math.abs(ds)>80||Math.abs(dx)>80)return Infinity
  const c=Math.cos(yaw),a=Math.sin(yaw)
  const along=ds*c+dx*a,across=dx*c-ds*a
  if(along<=0||Math.abs(across)>(large?1.84:1.45))return Infinity
  return Math.max(0,along-(large?7.43:4.08))
}
