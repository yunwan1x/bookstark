// 4×4 lossless, unpadded cells. Keep the transparent edges when cropping.
// The same pixels supply the gallery and the geometry alongside the road.
const signs=[0,1,2,3,4,31,32,38,48,60,61,62,64,116,190,191]
export function signImages(atlas){
  const cells={}
  for(const [i,id] of signs.entries()){
    const cell=document.createElement('canvas')
    cell.width=cell.height=256
    cell.getContext('2d').drawImage(atlas,i%4*256,(i>>2)*256,256,256,0,0,256,256)
    cells['S'+id]=cell
  }
  return cells
}
