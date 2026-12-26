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
