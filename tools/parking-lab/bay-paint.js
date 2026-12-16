// Positions of parked cars do not determine the lengths of individual
// paint strokes. Join adjacent stalls at one divider and keep the W01
// training reference exactly where the lesson and saved landmarks put it.
export function paintedBays(layout){
  const {bays=[],outdoorSpec:spec,slot}=layout
  if(!spec||!['street','lot'].includes(spec.theme)||!slot)return bays
  const parallel=spec.theme==='street'
  const result=bays.slice()
  const extent=b=>parallel?b.l:b.w
  for(const side of [1,-1]){
    const row=bays.filter(b=>b.z*side>0).sort((a,b)=>a.x-b.x)
    if(!row.length)continue
    const active=row.includes(slot)
    const road=spec.roads[0]
    const near=active?slot.z-(parallel?slot.w:slot.l)*.5:road.z+(parallel?.1:0)
    const far=active?slot.z+(parallel?slot.w:slot.l)*.5:parallel?layout.aisle.left:road.z+5.2
    function divider(i){
      const a=row[i-1],b=row[i]
      if(a===slot)return a.x+extent(a)*.5
      if(b===slot)return b.x-extent(b)*.5
      if(a&&b)return (a.x+b.x)*.5
      const end=a||b,adj=row[a?i-2:1]
      const span=adj&&adj!==slot?Math.abs(adj.x-end.x):extent(end)
      return end.x+(a?1:-1)*span*.5
    }
    for(const [i,b] of row.entries()){
      if(b===slot)continue
      const lo=divider(i),hi=divider(i+1)
      result[bays.indexOf(b)]={...b,x:(lo+hi)/2,z:(near+far)/2,
        w:parallel?far-near:hi-lo,l:parallel?hi-lo:far-near}
    }
  }
  return result
}
