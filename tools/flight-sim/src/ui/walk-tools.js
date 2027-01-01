// Keep a single set of controls so flight restrictions and the current
// boarding/observer state also apply while the grid is open.
export function walkTools($){
  const bar=$('walkTools'),more=$('walkMore'),list=$('walkChoices'),row=$('walkRow')
  const stops=new Map([...row.querySelectorAll('[data-place]')].map(el=>[el.dataset.place,el]))
  let current
  function location(zone){
    const next=stops.get(zone==='internal'?'landing':zone)
    if(current===next)return
    current?.removeAttribute('aria-current')
    next?.setAttribute('aria-current','location')
    current=next
  }
  // Keep the original buttons in DOM/tab order. Each native swipe lands
  // on a group of whole labels, including the shorter last group.
  const buttons=[...row.children]
  let pages=[],stride=1
  function reveal(button){
    const index=pages.findIndex(page=>page.includes(button))
    if(index>=0)list.scrollLeft=index*stride
  }
  function measure(anchor){
    if(!bar.clientWidth||bar.classList.contains('expanded'))return
    const prior=pages[Math.round(list.scrollLeft/stride)]
    const keep=anchor||(row.contains(document.activeElement)?document.activeElement:
      prior?.find(b=>b.classList.contains('current'))||prior?.[0])
    pages=[]
    for(const button of buttons){
      button.removeAttribute('data-start')
      button.style.removeProperty('--walk-gap')
    }
    // Include the space reclaimed by hiding the trigger.
    more.hidden=row.offsetWidth<=bar.clientWidth-8
    if(more.hidden)return
    stride=list.getBoundingClientRect().width
    const gap=parseFloat(getComputedStyle(row).columnGap)
    const widths=buttons.map(b=>b.getBoundingClientRect().width)
    let page,used=0
    buttons.forEach((button,i)=>{
      const width=widths[i]
      if(!width)return
      if(!page||used+width>stride){
        if(page)page.at(-1).style.setProperty('--walk-gap',stride-used+'px')
        pages.push(page=[])
        button.setAttribute('data-start','')
        used=0
      }
      page.push(button)
      used+=width+gap
    })
    if(page)page.at(-1).style.setProperty('--walk-gap',stride-used+gap+'px')
    reveal(keep)
  }
  const size=new ResizeObserver(()=>measure())
  size.observe(bar)
  // A label or its visibility can change while the outer width stays
  // fixed. Observe button boxes, not the margins we just assigned.
  for(const button of buttons)size.observe(button)
  function toggle(open){
    bar.classList.toggle('expanded',open)
    more.setAttribute('aria-expanded',String(open))
    more.textContent=open?'收起':'全部'
    list.scrollLeft=list.scrollTop=0
    if(!open)measure(row.querySelector('.current:not([hidden])')||buttons.find(b=>b.offsetWidth))
  }
  function close(){
    if(!bar.classList.contains('expanded'))return false
    toggle(false)
    return true
  }
  more.onclick=()=>toggle(!bar.classList.contains('expanded'))
  row.addEventListener('focusin',e=>{
    if(!bar.classList.contains('expanded'))reveal(e.target)
  })
  row.addEventListener('click',e=>{
    if(e.target.closest('button')&&close()&&row.contains(document.activeElement))more.focus({preventScroll:true})
  })
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target))close()},true)
  bar.addEventListener('focusout',e=>{if(e.relatedTarget&&!bar.contains(e.relatedTarget))close()})
  return {close,location,reset(){toggle(false)}}
}
