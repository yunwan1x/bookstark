// Find a clear rectangle for the paused driving lesson. The projected
// panes vary with the seat, vehicle, gaze and viewport. Work in CSS px.
export function lessonPosition({left,top,right,bottom},w,h,exclusions){
  const x0=(left+right-w)*.5,y0=bottom-h
  const xs=[x0,left,right-w],ys=[y0,top]
  for(const b of exclusions){
    xs.push(b.left-w-7,b.right+7)
    ys.push(b.top-h-7,b.bottom+7)
  }
  let best=Infinity,position
  for(const u of xs)for(const v of ys){
    const x=Math.round(Math.max(left,Math.min(right-w,u)))
    const y=Math.round(Math.max(top,Math.min(bottom-h,v)))
    // Prefer the lower dash. A clear view through even the smallest
    // exterior mirror takes priority over the nominal card position.
    let score=Math.abs(x-x0)+2.1*Math.abs(y-y0)
    for(const b of exclusions){
      const dx=Math.max(0,Math.min(x+w,b.right+5)-Math.max(x,b.left-5))
      const dy=Math.max(0,Math.min(y+h,b.bottom+5)-Math.max(y,b.top-5))
      score+=dx*dy*(b.weight??1)
    }
    if(score<best){position={x,y};best=score}
  }
  return position
}

// Keep the two glance actions in the same row. A seat or aspect ratio
// change can move the top of the interior mirror into that row.
export function gazeOffset(bounds,bar,boxes){
  const xs=[0]
  const row=boxes.filter(b=>b.top<bar.bottom+4&&b.bottom>bar.top-4)
  for(const b of row)xs.push(Math.floor(b.left-bar.right-7),Math.ceil(b.right-bar.left+7))
  let best=Infinity,result=0
  for(const x of xs){
    if(x&&((bar.left+x)<bounds.left+5||(bar.right+x)>bounds.right-5))continue
    let score=Math.abs(x)
    for(const b of row){
      const dx=Math.min(b.right+4,bar.right+x)-Math.max(b.left-4,bar.left+x)
      score+=Math.max(0,dx)*(b.weight??10)
    }
    if(score<best){best=score;result=x}
  }
  return result
}

export function placeGaze(bar,inside){
  if(!inside||!bar.offsetWidth){bar.style.translate='';return}
  const last=parseFloat(bar.style.translate)||0
  const b=bar.getBoundingClientRect()
  const boxes=[]
  for(const el of document.querySelectorAll('#interior .glass, #hazard, header nav')){
    const {left,right,top,bottom,width,height}=el.getBoundingClientRect()
    if(width&&height)boxes.push({left,right,top,bottom,weight:el.classList.contains('glass')?12:100})
  }
  const delta=gazeOffset(bar.closest('#app').getBoundingClientRect(),
    {left:b.left-last,right:b.right-last,top:b.top,bottom:b.bottom},boxes)
  if(last!==delta)bar.style.translate=delta?delta+'px':''
}

export function placeLesson(tip,inside){
  if(!inside||!tip.offsetParent){tip.style.transform='';return}
  const bounds=el=>el.getBoundingClientRect()
  const host=bounds(tip.offsetParent)
  const bottom=bounds(document.getElementById('lesson')).top-7
  const avoid=[]
  for(const el of document.querySelectorAll('#interior [data-expand],#hazard,#stats,#gazeActions button')){
    const {top,bottom,left,right,width,height}=bounds(el)
    if(!width||!height)continue
    const weight=el.classList.contains('glass')?500:el.id==='monitor'?1:8
    avoid.push({top,bottom,left,right,weight})
  }
  const {x,y}=lessonPosition({top:bounds(document.querySelector('header')).bottom+5,
    bottom,left:host.left+8,right:host.right-8},tip.offsetWidth,tip.offsetHeight,avoid)
  tip.style.transform='translate('+Math.round(x-host.left-tip.offsetLeft)+'px,'+
    Math.round(y-host.top-tip.offsetTop)+'px)'
}
