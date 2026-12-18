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
