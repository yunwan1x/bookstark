// Aircraft coordinates in metres. Seat banks and queue belts share their
// outlines with the walking controller, including feet and end armrests.
export const banks=[-37.5,-26,-1.4,7,19].flatMap(x=>
  [-61,-67,-73.6].map(z=>[x,z,2.79,.86]))
export const planters=[[-31.8,-60],[-31.8,-74],[-20,-69.7],[-19.8,-58.2],
  [-4.6,-69.7],[3,-59.3],[3,-74],[17,-76.7],[16,-57.8],[-6,-84.6],[-18,-84.6]]
  .map(([x,z])=>[x,z,.54,.54])
export const desks=[[-17.1,-62,2.17,.52],[-7.8,-62,1.72,.52]]
export const readers=[[-13.68,-62,.2,.73],[-10.32,-62,.2,.73]]
export const belts=[-13.72,-10.28].map(x=>[x,-65.69,.158,2.62])
export const stores=[[-35,-89,7.7,3],[-21.6,-89,5.4,3],[-12,-90,4,2],
  [-1.5,-89,6.5,3],[13.9,-89,8.2,3]]
// The four old kiosks have recessed walk-in pockets. The centre former
// information bay is now a cross-passage to the rest of the building.
const returns=stores.flatMap(([x,z,w,h],i)=>i===2?
  [-1,1].map(s=>[x+s*3.885,-89,.112,3]):
  [[x,z-1.36,w,1.64],...[-1,1].map(s=>[x+s*(w+.99)/2,z+1.64,(w-.99)/2,1.36])])
export const obstacles=[...banks,...planters,...desks,...readers,[-14.035,-62,.16,.024],[-9.965,-62,.16,.024],...belts,...returns]
