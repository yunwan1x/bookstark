// The exterior uses the captain's eye on the two-seat plate. Offset
// the protected line of sight by the same distance as the view camera.
export const captainOffset=305

// Plate coordinates on the unshifted 1672 × 941 cockpit camera. For close
// views these are minimum visible rectangles, never independent x/y scales.
const targets={
  modes:[834,399,596,277],power:[836,714,688,412],ceiling:[836,-127,1584,930],
  fmc:[623,714,290,416],progress:[1050,714,300,416],
  radios:[836,810,680,345],left:[302,382,571,656],right:[1370,382,571,656],
  pfd:[489,486,261,239],nd:[611,486,261,239],engines:[801,496,342,238],
  status:[909,496,342,238],standby:[700,478,245,232]
}
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))

// The visible side-light aperture between the front and aft reveals.
// The same dimensions register the interior condensate and the solids.
export const sideLight=Object.freeze({from:40,to:608,head:132,rightHead:86,cornerSlope:.7,wideHead:144,headSlope:.16,
  left:518,right:425,wideLeft:416,wideRight:422,sillSlope:.12,
  // Extend the two sloping A posts from the side apertures of cabinOverview.
  // Only the captain's outer window has a forward jamb in the close plate.
  leftPost:320,rightPost:275,leftSlope:83/54,rightSlope:128/75,jambSlope:.32})

// Three's setViewOffset fixes camera.aspect to the master film. Keep a
// single scale from the *rendered canvas*, including its touch-control
// inset. The scenery, physical pieces, condensation, and pointer rays all
// need the same rectangle. Width and height below are not airframe data.
export function deckFrame(mode,width,height,airbus,zoom=1,panX=0,panY=0){
  const aspect=Math.max(1,width)/Math.max(1,height)
  const wide=mode!=='pilot',focused=wide&&mode!=='wide'
  const [x,y,fw,fh]=targets[mode]||[836,470.5,1672,941]
  // In a narrow forward view preserve both primary displays, the local
  // horizon and a strip of the upper engine display. Full deck must keep
  // the moving outboard sidesticks (or 747 grips) on both sides in frame.
  const span=wide?(airbus?1530:1400):836
  const ideal=clamp((wide?1700:1396)*aspect,span,1672)
  // 1672 × 941 is fractionally narrower than 16:9. Centre-crop at most
  // half a plate unit from either vertical edge before opening both side
  // stations. Keep exact widths to avoid subpixel overshoot at the seam.
  const extent=focused?Math.max(fw,fh*aspect):Math.max(ideal,940*aspect)
  const baseWidth=Math.min(3840,(wide?4200:2300)*aspect,extent)
  const baseHeight=baseWidth/aspect
  const w=baseWidth/zoom,h=baseHeight/zoom
  // Tall frames can extend into the physical headliner and lower station.
  // Keep the normal eye line fixed in the reference image. The feet gain
  // room as both pilots' displays move closer together on a narrow screen.
  const lower=wide?941+.36*Math.max(0,baseHeight-1700):941+clamp((baseHeight-1100)*.06,0,18)
  // Panning used to stop as soon as the whole front plate was in view.
  // The two outboard windows, armrests and aft trim extend it by 1190
  // units either side. Reserve 130 for head travel at the trailing seam.
  // A full-height station can look along the sill. The portrait header
  // and focused instruments still use their original glass boundaries.
  const lateral=focused||baseHeight>941?0:clamp(.75*(w-836),0,1060)
  const left=Math.min(-lateral,(1672-w)/2),right=1672-w-left
  // On a phone the overhead view shares the normal two top bars and
  // bottom seat strip. Keep its switches in the usable area while there
  // is space. Past that zoom, allow travel between the two end rows.
  const overhead=mode==='ceiling',portrait=overhead&&height>=width&&width<=640
  const rail=overhead?282:0
  let top=focused?Math.min(overhead?-635:0,y-baseHeight/2-rail):Math.min(0,lower-baseHeight)
  let end=(focused?Math.max(mode==='radios'?1018:941,y+baseHeight/2+rail):Math.max(941,lower))-h
  if(portrait){
    // Top edge of the expanded electrical rack and bottom edge of the
    // PA panel, in master plate coordinates. Leave 96/72 CSS pixels for
    // the two bars and seat strip, including borders and touch padding.
    const unit=h/height
    const head=-582-96*unit,foot=225-h+72*unit
    top=clamp(Math.min(head,foot),top,end)
    end=clamp(Math.max(head,foot),top,end)
  }
  // Raise the switches off the seat strip but leave travel in both
  // directions. Starting at the lower hard stop ate the first swipe.
  const lift=portrait?clamp(126+.64*(720-height),126,248):0
  const cx=clamp(x-w/2,left,right),cy=clamp(y+lift/zoom-h/2,top,end)
  const ox=clamp(cx+panX,left,right),oy=clamp(cy+panY,top,end)
  const shift=wide?clamp((ox+w/2-836)*.065,-26,26):0
  return {wide,focused,w,h,ox,oy,shift,panX:ox-cx,panY:oy-cy,
    liner:wide?0:clamp((baseHeight-941)/418,0,1)}
}

// The gesture midpoint tracks one point on the instrument plate. Rebuild
// both frames from input so events arriving between two GPU submissions
// can accumulate without repeatedly anchoring to the previous display.
export function deckPinch(mode,airbus,zoom,panX,panY,{width,height,factor,x,y,u,v}){
  const a=deckFrame(mode,width,height,airbus,zoom,panX,panY)
  const scale=clamp(zoom*factor,1,2.85)
  const b=deckFrame(mode,width,height,airbus,scale)
  const next=deckFrame(mode,width,height,airbus,scale,
    a.ox+x*a.w-b.ox-u*b.w,a.oy+y*a.h-b.oy-v*b.h)
  return {zoom:scale,frame:next}
}
