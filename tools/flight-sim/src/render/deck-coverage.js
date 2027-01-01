// Fraction of the viewport, from the top, in which the exterior can be
// visible. Coordinates use the unshifted 1672 × 941 station plate. Never
// infer coverage from a seat name: a drag can bring the glass back in view.
export function exteriorFraction(frame,base,dx,dy,dz,crop,bufferHeight){
  const {wide,ox,oy,w,h,shift}=frame
  const texels=h/bufferHeight
  if(!(texels<=8))return 1
  // Lower edges of cabinOverview's apertures and panel.webp's alpha mask
  // are 422 and 485. Allow two extra mesh rows for filtering and parallax.
  // The captain's headliner only deforms rows above 365.
  let sill=wide?470.5:538
  // The inset displays sit behind a horizontal strip of the wide lining
  // at z=-67. Here the glass ends at 361. The small lateral eye shift can
  // move either edge by at most 1.44 units on this strip.
  if(wide&&!dx&&!dy&&!dz&&texels<=1&&ox>=274&&ox+w<=1330)sill=366

  // A vertex's projected coordinate is monotonic in depth. Check both
  // extremes of the opaque part of the lining, even at full head travel.
  let top=-Infinity,bottom=Infinity
  for(const z of [-67,214]){
    const scale=base*crop/(base+dz-z),k=scale*(1-z/base)
    const x=836+shift-(shift+dx)*scale,y=470.5+dy*scale
    if(x-836*k>ox+1e-6||x+836*k<ox+w-1e-6)return 1
    top=Math.max(top,y+(sill-470.5)*k)
    bottom=Math.min(bottom,y+470.5*k)
  }
  if(oy+h>bottom+1e-6){
    // A stationary portrait view includes the overlapping carpet or
    // lower sill. At an oblique seam retain the full picture.
    if(oy+h<=941||shift||dx||dy||dz||oy+h>(wide?2300:995))return 1
  }
  return Math.min(1,Math.max(0,(top-oy)/h))
}

// SwiftShader can still run fragment shaders behind an early depth mask.
// Reject whole tiles below the glass while leaving the viewport, camera,
// shadows and render targets unchanged. The moving beads reach at most
// 0.027 × (0.55 + 0.93) of the short side, the static film at most 0.03.
export function drawExterior(renderer,scene,camera,fraction,prior){
  if(fraction===0){renderer.clear();return}
  const {width,height}=renderer.domElement
  const y=Math.floor(height*(.95-fraction))-3
  if(y<=0||renderer.getScissorTest()||renderer.getRenderTarget()){
    renderer.render(scene,camera)
    return
  }
  const ratio=renderer.getPixelRatio()
  renderer.getScissor(prior)
  renderer.setScissor(0,y/ratio,(width+1)/ratio,(height-y+1)/ratio)
  renderer.setScissorTest(true)
  try{renderer.render(scene,camera)}
  finally{
    renderer.setScissorTest(false)
    renderer.setScissor(prior)
  }
}

// The rain plane (-120), sliding beads (-120) and inner mist (-86) lie
// behind the lining (at least -67). Clipping only their bottom rows is
// conservative for every aperture accepted by exteriorFraction(). Unlike
// the outside colour copy, they never supply pixels to a refracted ray.
// Preserve three rows for the last derivative quad and sample rounding.
// Restrict the transparent draws individually: order among them, the
// wipers, interior overlays and all other transparent parts stays intact.
export function glassClip(prior,...layers){
  let fraction=1,owner
  function restore(){
    if(!owner)return
    owner.setScissorTest(false)
    owner.setScissor(prior)
    owner=null
  }
  function crop(renderer){
    if(fraction>=1||renderer.getScissorTest()||renderer.getRenderTarget())return
    const {width,height}=renderer.domElement
    const y=Math.floor(height*(1-fraction))-3
    if(y<=0)return
    const ratio=renderer.getPixelRatio()
    renderer.getScissor(prior)
    owner=renderer
    renderer.setScissor(0,y/ratio,(width+1)/ratio,(height-y+1)/ratio)
    renderer.setScissorTest(true)
  }
  for(const layer of layers){
    layer.onBeforeRender=crop
    layer.onAfterRender=restore
  }
  return {set(value){fraction=value},restore}
}
