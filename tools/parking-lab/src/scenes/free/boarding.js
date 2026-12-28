// Metres from the centreline of Mingzhu Road and from the coach stop.
// A cycle lane separates the raised island from the shelter and its bench.
export const island={
  centre:8.325,width:1.65,length:24,top:.128,
  queue:8.54,exit:8.38,front:4.555,rear:-.865
}
// Keep a 135 mm gap from the 2.53 m coach body at both doorways.
export const islandEdge=island.centre-island.width/2
export const boardingOffset=islandEdge-1.4
// The elder perches forward of the slat centre, with both shins in
// front of the lip. Cloth thickness is measured on the seated rig.
export const bench={depth:2.06,pitch:.693,seat:.458,pavement:.12,hips:.145,seatOffset:.033}
// Offsets along the kerb. Keep the same door clearances for the mesh,
// the walk footprint and the approaches to both platform crossings.
export const islandFence={
  x:island.centre+island.width/2-.079,
  sections:[[-11.1,island.rear-1.6],[island.rear+1.6,island.front-1.6],[island.front+1.6,11.1]],
  cap:.085,top:.854
}
export const schoolFence={offset:10.09,x:.291,pitch:2.1,post:.093,top:.945}

// These supports exist even before anyone has walked past the stop.
export function boardingFixtures(net,r,busStation,schoolGate){
  // The slab continues across both gate openings. Pedestrians use its
  // top face as their floor and collide only with the railings.
  net.solid({...r.pose(busStation,island.centre),w:island.width,l:island.length,h:island.top,
    kind:'fixture',boardingIsland:true,name:'候车岛',carOnly:true})
  const put=(name,s,x,y,w,l,h)=>{
    const p=r.pose(s,x)
    p.y+=y
    net.solid({...p,name,w,l,h,kind:'fixture'})
  }
  const {offset:spacing,x,pitch,post,top}=schoolFence
  for(const side of [-1,1]){
    const s=schoolGate+side*spacing
    put('校门护栏',s,r.edge(s,1)+x,.12,post,4*pitch+post,top)
  }
  for(const [a,z] of islandFence.sections){
    const {x,top,cap}=islandFence
    put('候车岛护栏',busStation+(a+z)/2,x,island.top,cap,z-a+cap,top+.0285)
  }
  // The bench is on the pavement across the cycle track, not the island.
  const edge=r.edge(busStation,1)
  put('候车座椅',busStation,edge+bench.depth,bench.pavement,.518,4*bench.pitch+.634,.811)
  put('候车亭背板',busStation,edge+2.51,bench.pavement,.194,12,2.64)
  put('站牌立柱',busStation+5.96,edge+.81,bench.pavement,.095,.095,3.3)
}
