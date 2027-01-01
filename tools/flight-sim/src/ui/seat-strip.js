// Only the seat names pan. The inspection switch and page arrows stay in
// the same row as the controls, but outside their scrolling hit surface.
export function seatStrip(bar,visit){
  const list=bar.querySelector('#seatChoices')
  const prev=bar.querySelector('#seatPrev'),next=bar.querySelector('#seatNext')
  const seats=[...list.querySelectorAll('[data-seat]')]
  let visible=seats.length,stride=0
  const start=()=>stride?Math.round(list.scrollLeft/stride):0
  const arrows=()=>{
    prev.disabled=list.scrollLeft<1
    next.disabled=list.scrollLeft>=list.scrollWidth-list.clientWidth-1
  }
  function show(first){
    list.scrollLeft=Math.max(0,Math.min(seats.length-visible,first))*stride
    arrows()
  }
  function reveal(index){
    const first=start()
    if(index<0)return
    if(index<first||index>=first+visible)show(index<first?index:index+1-visible)
  }
  function fit(){
    if(!bar.clientWidth)return
    // Let the ordinary desktop layout use the intrinsic button widths.
    // If crowded, reserve both arrows and fit a whole number of buttons
    // using the actual font, labels and padding at this viewport.
    const first=start()
    list.style.removeProperty('--seat-cell')
    prev.hidden=next.hidden=true
    visible=seats.length
    stride=0
    if(list.scrollWidth>list.clientWidth+1){
      const widest=Math.max(...seats.map(b=>b.getBoundingClientRect().width))
      const gap=parseFloat(getComputedStyle(list).columnGap)||0
      prev.hidden=next.hidden=false
      const space=list.getBoundingClientRect().width+gap
      visible=Math.max(1,Math.floor(space/(widest+gap)))
      stride=space/visible
      list.style.setProperty('--seat-cell',stride-gap+'px')
    }
    show(first)
    const focus=seats.indexOf(document.activeElement)
    reveal(focus<0?seats.findIndex(b=>b.classList.contains('current')):focus)
  }
  seats.forEach((button,i)=>{
    button.onclick=()=>visit(button.dataset.seat)
    button.addEventListener('focus',()=>reveal(i))
  })
  prev.onclick=()=>show(start()-visible)
  next.onclick=()=>show(start()+visible)
  // A keyboard-focused button needs native Space activation. After a
  // pointer selection Space must still reach the simulator's wheel brakes.
  let keyboard=false
  bar.addEventListener('pointerdown',()=>{keyboard=false})
  bar.addEventListener('focusin',e=>{keyboard=e.target.matches('button:focus-visible')})
  bar.addEventListener('keydown',e=>{
    if(keyboard&&e.code==='Space'&&!e.altKey&&!e.metaKey&&!e.ctrlKey)e.stopPropagation()
  })
  list.addEventListener('scroll',arrows,{passive:true})
  const resize=new ResizeObserver(fit)
  resize.observe(bar)
  resize.observe(bar.querySelector('#inspectDeck'))
  return id=>{
    for(const [i,button] of seats.entries()){
      const current=button.dataset.seat===id
      button.classList.toggle('current',current)
      button.setAttribute('aria-pressed',String(current))
      if(current)reveal(i)
    }
  }
}
