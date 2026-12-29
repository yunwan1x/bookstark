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
  function measure(){
    if(!bar.clientWidth||bar.classList.contains('expanded'))return
    // Include the space reclaimed by hiding the trigger.
    const space=bar.clientWidth-8
    more.hidden=row.offsetWidth<=space
  }
  const size=new ResizeObserver(measure)
  size.observe(bar)
  size.observe(row)
  function toggle(open){
    bar.classList.toggle('expanded',open)
    more.setAttribute('aria-expanded',String(open))
    more.textContent=open?'收起':'全部'
    list.scrollLeft=list.scrollTop=0
    if(!open)measure()
  }
  function close(){
    if(!bar.classList.contains('expanded'))return false
    toggle(false)
    return true
  }
  more.onclick=()=>toggle(!bar.classList.contains('expanded'))
  row.addEventListener('click',e=>{
    if(e.target.closest('button')&&close()&&row.contains(document.activeElement))more.focus({preventScroll:true})
  })
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target))close()},true)
  bar.addEventListener('focusout',e=>{if(e.relatedTarget&&!bar.contains(e.relatedTarget))close()})
  return {close,location,reset(){toggle(false)}}
}
