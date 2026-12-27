// The low-lying Tokyo tile includes tight clusters of elevation artefacts.
// Compare against a larger window in an immutable source so adjacent spikes
// cannot validate each other. Keep broad hills, even well above this cutoff.
export function cleanHeights(grid,width,height,coastalPlain){
  const source=grid.slice()
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const k=y*width+x,value=source[k]
    if((coastalPlain&&value>72)||(!coastalPlain&&value>148&&value-Math.min(source[k-width],source[k-1],source[k+1],source[k+width])>65)){
      const sample=[]
      for(let j=Math.max(0,y-4);j<=Math.min(height-1,y+4);j++){
        for(let i=Math.max(0,x-4);i<=Math.min(width-1,x+4);i++)sample.push(source[j*width+i])
      }
      sample.sort((a,b)=>a-b)
      const level=sample[sample.length>>1]
      if(value>level+(coastalPlain?51:154)){grid[k]=level;continue}
    }
    const n=[source[k-1],source[k+1],source[k-width],source[k+width]].sort((a,b)=>a-b)
    const median=(n[1]+n[2])/2
    if(Math.abs(value-median)>135)grid[k]=median
  }
}

// Remove tiny, low detached patches classified as land by the colour pass.
// Preserve headlands, higher islands, and features touching a dataset edge.
export function removeSpecks(land,grid,width,height){
  const visited=new Uint8Array(land.length)
  for(let k=0;k<land.length;k++){
    if(!land[k]||visited[k])continue
    const connected=[k]
    let retain=false
    visited[k]=1
    for(let j=0;j<connected.length;j++){
      const p=connected[j],col=p%width
      if(grid[p]>30||!col||col===width-1||p<width||p>=(height-1)*width)retain=true
      for(const q of [p-width,p+width,p-1,p+1]){
        if(visited[q]||!land[q]||Math.abs(q%width-col)>1)continue
        visited[q]=1
        connected.push(q)
      }
    }
    if(!retain&&connected.length<=28)for(const p of connected){land[p]=0;grid[p]=-4}
  }
}

// Refine only cells that cross sea level. Both neighbours share the same
// midpoint on a crossing edge, leaving adjacent dry/wet quads untouched.
export function terrainFaces(cols,rows,isLand,midpoint){
  const faces=[],edges=new Map()
  const stride=cols+1
  for(let j=1;j<=rows;j++)for(let i=1;i<=cols;i++){
    const c=j*stride+i,b=c-1,d=c-stride,a=d-1
    const land=isLand(a)
    if(land===isLand(b)&&land===isLand(c)&&land===isLand(d)){
      faces.push(a,b,c,a,c,d)
      continue
    }
    const center=midpoint(a,c),corners=[a,b,c,d,a]
    for(let k=0;k<4;k++){
      const p=corners[k],q=corners[k+1]
      if(isLand(p)===isLand(q)){faces.push(p,q,center);continue}
      const key=Math.min(p,q)*2+Number(Math.abs(p-q)===stride)
      if(!edges.has(key))edges.set(key,midpoint(p,q))
      const m=edges.get(key)
      faces.push(p,m,center,m,q,center)
    }
  }
  return faces
}
