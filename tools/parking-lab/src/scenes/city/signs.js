// Cell order in city-signs.webp is independent of the driving order.
// Both the mesh and the guide restore the proportions of each plate.
const ids=[
 0,1,2,3,4,31,32,38,48,60,61,62,64,116,190,191,
 5,8,13,20,22,23,28,29,30,33,34,35,36,41,42,43,
 55,65,67,76,84,89,91,100,102,103,113,114,115,117,119,120,
 123,126,127,132,145,148,149,160,161,186,187,188,189,194,259,263
]
const aspect={
  61:1,62:.89,64:1,65:1.25,67:1.25,76:1.25,89:1,
  42:.74,43:.74,161:2.03,186:.86,187:.86,188:.81,189:.81,190:1,191:.87,194:1,259:.76,263:.78
}
function group(id){
  if(id<48)return '禁令'
  if(id<91)return '指示'
  if(id<161)return '警告'
  return '指路与提示'
}
export const plates=Object.fromEntries(ids.map((id,i)=>{
  const type=group(id)
  const shape=id===0?'stop':id===1||type==='警告'?'triangle':aspect[id]?'rect':'circle'
  const ratio=aspect[id]||(shape==='triangle'?1.13:1)
  const x=i%8,y=i>>3
  const l=(x+.005)/8,r=(x+.995)/8,a=1-(y+.995)/8,t=1-(y+.005)/8
  return ['S'+id,{type,shape,ratio,x,y,uv:[l,a,r,a,r,t,l,t]}]
}))
export const signCount=ids.length

// Make small thumbnails lazily, without copying a full data URL for the
// atlas into every entry of the standalone game.
export function signImages(atlas){
  const thumb=document.createElement('canvas'),art={}
  for(const [key,{x,y,ratio}] of Object.entries(plates)){
    thumb.width=Math.round(176*Math.min(1,ratio))
    thumb.height=Math.round(176/Math.max(1,ratio))
    const c=thumb.getContext('2d')
    c.imageSmoothingQuality='high'
    c.drawImage(atlas,x*256,y*256,256,256,0,0,thumb.width,thumb.height)
    art[key]=thumb.toDataURL('image/webp',.94)
  }
  return art
}
