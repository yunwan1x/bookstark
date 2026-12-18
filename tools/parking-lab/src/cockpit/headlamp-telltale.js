// Status glyph on the SU7 training centre-screen band. The manufacturer
// lists separate manual low/high indicators; this is not the ADB symbol.
// Colour and ray direction follow GB 4094-2016, not a pixel copy of the UI.
export function drawBeamTelltale(c,mode,x=438,y=52,scale=1,day=false){
  if(mode!=='low'&&mode!=='high')return
  const blue=mode==='high'
  c.save();c.translate(x,y);if(scale!==1)c.scale(scale,scale)
  c.strokeStyle=blue?(day?'#165fc2':'#60a6ff'):(day?'#15754a':'#65ed9a');c.lineWidth=4.3;c.lineCap='round';c.lineJoin='round'
  c.beginPath()
  for(const [x,y] of [[2,-15],[6,-17],[15,-15],[21,-10],[24,-4],[24,4],[21,10],[15,15],[6,17],[2,15],[2,-15]])c.lineTo(x,y)
  c.stroke()
  c.beginPath()
  for(const y of [-14,-5,4,13]){
    c.moveTo(-3,y);c.lineTo(-26,y+(blue?0:8))
  }
  c.stroke();c.restore()
}

// Amber, steady: this is the dashboard telltale, not the red rear emitter.
// Lens to the left, horizontal rays and a vertical wave on the right.
export function drawRearFogTelltale(c,x,y,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale)
  c.lineCap='round';c.lineJoin='round'
  c.beginPath();c.moveTo(-3,-14)
  for(const [x,y] of [[-10,-15],[-17,-11],[-21,-5],[-21,5],[-17,11],[-10,15],[-3,14],[-3,-14]])c.lineTo(x,y)
  for(const y of [-9,0,9]){c.moveTo(2,y);c.lineTo(23,y)}
  c.moveTo(14,-15);c.lineTo(10,-7);c.lineTo(14,0);c.lineTo(10,7);c.lineTo(13,15)
  // A saturated amber core with a dark outline stays legible through
  // the instrument cover and downsampling on the real cockpit screen.
  c.lineWidth=8;c.strokeStyle='#583003';c.stroke()
  c.lineWidth=4.8;c.strokeStyle='#ffa41a';c.stroke();c.restore()
}
