import {cell,rand} from './geom.js'

// Planters sit in the same local frame as the roof. Reprojecting their
// positions onto the road would leave gaps on slopes and rotated towers.
export function roofGarden(b,point,width,seed){
  const edge=width*.5,p=point
  const corner=(k,d,y)=>p(edge*k,y,d*.77)
  for(const side of [-1,1]){
    b.quad('crown',corner(-1,side,0),corner(1,side,0),corner(1,side,.48),corner(-1,side,.48),0x9c9990)
    b.quad('crown',corner(side,-1,0),corner(side,1,0),corner(side,1,.48),corner(side,-1,.48),0x90928e)
  }
  b.quad('grass',corner(-1,-1,.48),corner(1,-1,.48),corner(1,1,.48),corner(-1,1,.48),0x789264)
  const count=Math.max(2,Math.round(width/1.41))
  for(let i=0;i<count;i++){
    const u=width*((i+.5)/count-.5),h=1.23+rand(seed,i)*.82,half=.81*width/count
    const leaves=cell(i%4===2?6:10,4)
    const d=rand(i,seed)*.37-.18
    for(const a of [-1,1]){
      const lo=d-a*.53,hi=d+a*.53
      b.quad('leaf',p(u-half,.33,lo),p(u+half,.33,hi),p(u+half,h,hi),p(u-half,h,lo),0xe3efd1,leaves)
    }
  }
}
