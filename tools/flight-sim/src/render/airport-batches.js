import * as T from 'three'

// The apron is several km long, but the shadow camera covers only ~106 m.
// Give the main and shadow frusta independent chances to skip whole sections.
// Only split opaque, fixed batches, before their first GPU upload.
export function splitStaticBatch(batch,span){
  if(!batch.isInstancedMesh||batch.material.transparent||!batch.castShadow)return
  const geo=batch.geometry
  if((geo.index||geo.attributes.position).count*batch.count<150000||
    Object.values(geo.attributes).some(a=>a.isInstancedBufferAttribute))return
  if(!geo.boundingBox)geo.computeBoundingBox()
  const box=new T.Box3(),matrix=new T.Matrix4(),ranges=[]
  for(let i=0;i<batch.count;i++){
    batch.getMatrixAt(i,matrix)
    box.copy(geo.boundingBox).applyMatrix4(matrix)
    ranges.push({i,min:box.min.z,max:box.max.z})
  }
  // Cut only in gaps between transformed bounds. Overlapping details stay in
  // the same draw, in their original order, including coincident surfaces.
  ranges.sort((a,b)=>a.min-b.min)
  const sections=[]
  let start=ranges[0].min,end=-Infinity,section=[]
  for(const {i,min,max} of ranges){
    if(min>end+.05&&min-start>=span){
      sections.push(section)
      section=[]
      start=min
    }
    section.push(i)
    end=Math.max(end,max)
  }
  if(!sections.length)return
  sections.push(section)
  const root=batch.parent
  batch.removeFromParent()
  for(const indices of sections){
    const part=new T.InstancedMesh(geo,batch.material,indices.length)
    part.castShadow=batch.castShadow
    part.receiveShadow=batch.receiveShadow
    part.matrixAutoUpdate=false
    const color=new T.Color()
    indices.sort((a,b)=>a-b).forEach((i,j)=>{
      batch.getMatrixAt(i,matrix)
      part.setMatrixAt(j,matrix)
      if(batch.instanceColor){
        batch.getColorAt(i,color)
        part.setColorAt(j,color)
      }
    })
    root.add(part)
  }
}
