// Metres from the centreline of Mingzhu Road and from the coach stop.
// A cycle lane separates the raised island from the shelter and its bench.
export const island={
  centre:8.325,width:1.65,length:24,top:.128,
  queue:8.54,exit:8.38,front:4.555,rear:-.865
}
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
