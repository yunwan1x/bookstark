// Independent measurement of the rendered PFD. Accept saved screenshots
// from the browser as well as raw RGBA rasters for offline remeasurement.
// This function is serialised by Playwright, so keep it self-contained.
export async function attitudePixels({png,raster,viewport,displays,model}){
  if(!raster){
    const image=new Image()
    image.src='data:image/png;base64,'+png
    await image.decode()
    const c=new OffscreenCanvas(image.width,image.height).getContext('2d')
    c.drawImage(image,0,0)
    raster=c.getImageData(0,0,image.width,image.height)
  }
  const {width:W,height:H,data}=raster
  const [vw,vh]=viewport||[innerWidth,innerHeight]
  const dx=W/vw,dy=H/vh,airbus=model==='a380'
  const frames=[]
  const bounds=()=>({x0:W,x1:-1,y0:H,y1:-1})
  const add=(box,x,y)=>{
    box.x0=Math.min(box.x0,x);box.x1=Math.max(box.x1,x)
    box.y0=Math.min(box.y0,y);box.y1=Math.max(box.y1,y)
  }
  const size=box=>[Math.max(0,box.x1-box.x0+1),Math.max(0,box.y1-box.y0+1)]
  for(const {rect:[l,t,w,h]} of displays.filter(s=>s.full&&s.id==='pfd')){
    const region=bounds(),raw=bounds()
    let sky=0,ground=0
    for(let y=Math.round((t+.215*h)*dy);y<Math.round((t+.803*h)*dy);y++){
      for(let x=Math.round((l+.22*w)*dx);x<Math.round((l+.771*w)*dx);x++){
        const k=(y*W+x)*4,r=data[k],g=data[k+1],b=data[k+2]
        const blue=b-r>42&&b-g>12&&g-r>14
        const brown=r-g>18&&g-b>8
        if(!blue&&!brown)continue
        add(raw,x,y)
        // The yellow roll pointer and cyan heading scale extend beyond
        // the attitude window. Their G channel is much closer to the
        // dominant channel than the blue sky / brown terrain inks.
        if(blue&&b-g>.42*(g-r))sky++
        else if(brown&&r-g>.80*(g-b))ground++
        else continue
        add(region,x,y)
      }
    }
    const [width,height]=size(region)
    // The 222 × 202 live atlas fits inside a separate physical aperture.
    // Verify the actual diameter as well as the ratio. An undersized
    // circle, two coloured specks or stretched marker cannot pass.
    const scale=Math.min(w/222,h/202)
    const target=[(airbus?110:114)*scale*dx,(airbus?110:112)*scale*dy]
    const delta=Math.abs(width-height*(airbus?1:114/112))
    const correctSize=target.every((n,i)=>Math.abs((i?height:width)-n)<=2.25+.055*n)
    frames.push({width,height,sky,ground,delta:+delta.toFixed(2),
      raw:size(raw),target:target.map(v=>+v.toFixed(2)),correctSize,
      readable:sky>5&&ground>5&&delta<=2.25+.055*height&&correctSize})
  }
  return frames
}
