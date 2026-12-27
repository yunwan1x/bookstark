// Partition indices only. Every coastal triangle stays intact, and neighbours
// keep the original, globally computed normals, colours and texture coordinates.
export function terrainPatches(positions,faces,span=4800){
  const rows=new Map(),patches=[]
  for(let i=0;i<faces.length;i+=3){
    const first=faces[i]*3
    const x=Math.floor(positions[first]/span),z=Math.floor(positions[first+2]/span)
    let row=rows.get(z)
    if(!row)rows.set(z,row=new Map())
    let patch=row.get(x)
    if(!patch){
      patch={indices:[],min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]}
      row.set(x,patch)
      patches.push(patch)
    }
    // Include all three corners. A triangle assigned by its first vertex
    // can extend beyond the nominal grid, especially along the coastline.
    for(let j=i;j<i+3;j++){
      const index=faces[j]
      patch.indices.push(index)
      for(let k=0;k<3;k++){
        const n=positions[index*3+k]
        if(n<patch.min[k])patch.min[k]=n
        if(n>patch.max[k])patch.max[k]=n
      }
    }
  }
  return patches
}
