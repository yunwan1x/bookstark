// Stable elements let a learner tap the camera cue during playback.
// Updating innerHTML every animation frame would discard pointer targets
// and ask assistive readers to announce the same line many times.
export function caption(node,{line,source='',subject='',canFollow=false}){
  const label=source?'原讲解 · '+source+(subject?' · '+subject:''):''
  const kind=canFollow?'button':'span'
  const cue=node.querySelector('.cc-source')
  if(!label){
    if(cue||node.textContent!==line)node.textContent=line
    return
  }
  if(cue?.localName===kind&&cue.textContent===label){
    if(node.lastChild.textContent!==line)node.lastChild.textContent=line
    return
  }
  const target=document.createElement(kind)
  target.className='cc-source'
  if(canFollow){
    target.type='button'
    target.dataset.do='follow-voice'
    target.title='暂停并回到讲解机位，保持当前时间'
    target.setAttribute('aria-label',label+'，回到讲解机位')
  }
  target.textContent=label
  const text=document.createElement('span')
  text.textContent=line
  node.replaceChildren(target,text)
}
