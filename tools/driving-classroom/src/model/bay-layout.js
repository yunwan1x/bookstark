// Distances in metres. The offline set, the interactive set and clearance
// tests all use these coordinates. Front face of the stripe is z = 0.
export const bayGrid=Object.freeze({
  pitch:2.64,depth:5.5,line:.1,oppositeZ:-5.37,oppositeX:.46,
  blockZ:4.56,track:.77,blockWidth:.59,blockDepth:.151,blockHeight:.105
})

export function blocks(index,side=1){
  const g=bayGrid
  const centerX=index*g.pitch+(side===1?0:g.oppositeX)
  return [-1,1].map(sign=>({
    id:'stop.'+side+'.'+index+'.'+sign,kind:'stop',profile:'garage',label:sign===-1?'左挡轮器':'右挡轮器',
    x:centerX+sign*g.track,z:(side===1?0:g.oppositeZ)+side*g.blockZ,
    w:g.blockWidth,l:g.blockDepth,h:g.blockHeight
  }))
}
export const rightBayCorner=[(bayGrid.pitch-bayGrid.line)/2,.003,bayGrid.line]
export const stripeClearance=(x,width)=>rightBayCorner[0]-width/2-Math.abs(x)
