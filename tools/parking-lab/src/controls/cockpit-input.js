// Shared by manual parking and highway: the renderer resolves physical
// surfaces, this layer owns only the gestures which actually started there.
const heldIds=new Set(['horn','gas','brake'])
export function bindCockpitInput({world,available,pick,mediaPoint,mediaOpen=()=>false,command,hold,open,canUse=()=>true}){
  const active=new Map()
  const point=e=>{const r=world.getBoundingClientRect();return pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
  function down(e){
    if(e.defaultPrevented||e.button!==0||!available())return
    const hit=point(e)
    if(!hit||!canUse(hit.id))return
    e.preventDefault();e.stopImmediatePropagation()
    active.set(e.pointerId,{hit,x:e.clientX,y:e.clientY})
    world.setPointerCapture(e.pointerId)
    if(hit.id==='screenVolume')command('screenVolume',hit.u)
    if(heldIds.has(hit.id))hold(hit.id,true,'touch:'+e.pointerId,e.timeStamp)
  }
  function slide(e){
    if(active.get(e.pointerId)?.hit.id!=='screenVolume')return
    e.preventDefault();e.stopImmediatePropagation()
    if(!available())return
    const r=world.getBoundingClientRect(),uv=mediaPoint?.((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
    if(uv)command('screenVolume',uv.u)
  }
  function finish(e){
    const g=active.get(e.pointerId)
    if(!g)return
    if(e.type==='pointerup'&&g.hit.id==='screenVolume')slide(e)
    active.delete(e.pointerId)
    e.preventDefault();e.stopImmediatePropagation()
    if(world.hasPointerCapture?.(e.pointerId))world.releasePointerCapture(e.pointerId)
    const id=g.hit.id
    if(id==='screenVolume')return
    if(heldIds.has(id))return hold(id,false,'touch:'+e.pointerId,e.timeStamp)
    if(e.type!=='pointerup'||!available()||!canUse(id))return
    const dx=e.clientX-g.x,dy=e.clientY-g.y,dist=Math.hypot(dx,dy)
    const menu=()=>open(id,g.x,g.y)
    if(dist>10){
      if(id==='mainLampRing'&&Math.abs(dy)>Math.abs(dx))command('beam',dy<0?'low':'off')
      else if(id==='rearFogRing'&&Math.abs(dy)>Math.abs(dx))command('rearFog',dy<0?'on':'off')
      else if(id==='volume')command('volume',Math.sign(Math.abs(dy)>Math.abs(dx)?-dy:dx)*.1)
      else if(id==='cruise'&&Math.abs(dy)>Math.abs(dx))command('cruise',dy<0?5:-5)
      else if(id==='leftStalk'&&Math.abs(dy)>Math.abs(dx))command('signal',dy<0?2:1)
      else if(id==='rightStalk'&&Math.abs(dy)>Math.abs(dx))command('wiper',dy<0?'mist':'cycle')
      else if(id==='gear'&&Math.abs(dy)>Math.abs(dx))command('gear',dy<0?'R':'D')
      return
    }
    if(point(e)?.id!==id)return
    if(id.startsWith('screen')){if(id!=='screenSurface')command(id,g.hit.u);return}
    if(id==='mainLampRing')command('beam','power')
    else if(id==='rearFogRing')command('rearFog','toggle')
    else if(id==='hazard')command('signal',3)
    else if(id==='gearP')command('gear','P')
    else if(id==='readingLeft'||id==='readingRight')command('reading',id==='readingLeft'?1:2)
    else if(id==='mirrorLeft'||id==='mirrorRight')command('mirrorSelect',id==='mirrorLeft'?0:2)
    else if(id==='mirrorPad'){
      const {u,v}=g.hit
      if(Math.max(Math.abs(u),Math.abs(v))<.30)return menu()
      command('mirrorStep',Math.abs(u)>Math.abs(v)?(u<0?'up':'down'):(v<0?'left':'right'))
    }else if(id==='media')command('media')
    else if(id==='volume')command('mediaToggle')
    else if(id==='volumeUp'||id==='volumeDown')command('volume',id==='volumeUp'?.1:-.1)
    else if(id==='cruiseUp'||id==='cruiseDown')command('cruise',id==='cruiseUp'?5:-5)
    else if(id==='cruise')menu()
    else menu()
  }
  function clear(){
    for(const [pointer,g] of active){
      active.delete(pointer)
      if(heldIds.has(g.hit.id))hold(g.hit.id,false,'touch:'+pointer,performance.now())
      if(world.hasPointerCapture?.(pointer))world.releasePointerCapture(pointer)
    }
  }
  world.addEventListener('pointerdown',down,true)
  world.addEventListener('pointermove',slide,true)
  for(const name of ['pointerup','pointercancel','lostpointercapture'])world.addEventListener(name,finish,true)
  world.addEventListener('wheel',e=>{
    if(!available()||!mediaOpen()||!e.deltaY||point(e)?.id!=='screenVolume')return
    e.preventDefault();e.stopImmediatePropagation();command('volume',e.deltaY<0?.05:-.05)
  },{capture:true,passive:false})
  // Suppress the underlying camera reset on a double-tap of a physical key.
  world.addEventListener('dblclick',e=>{
    if(available()&&pick&&point(e)){e.preventDefault();e.stopImmediatePropagation()}
  },true)
  return {clear}
}

// A precise picker opens beside a multi-position control, never a permanent
// overlay. No simulated feature is offered unless it has a working backend.
const left=[['左转','signal',1],['右转','signal',2]]
const beams=[['灯光关','beam','off'],['近光','beam','low'],['远光','beam','high']]
const wipe=[['单刮','wiper','mist'],['关闭','wiper','off'],['自动','wiper','auto'],['低速','wiper','low'],['高速','wiper','high']]
const gears=['R','N','D'].map(k=>[k+' 挡','gear',k])
const mirrors=[['向左','mirrorStep','left'],['向右','mirrorStep','right'],['向上','mirrorStep','up'],['向下','mirrorStep','down']]
export function bindCockpitPicker({app,command,beamsAvailable,mirrorName}){
  const el=document.createElement('section');el.id='cockpitPicker';el.hidden=true
  el.setAttribute('role','group');app.append(el)
  const close=()=>{if(!el.hidden){el.hidden=true;el.replaceChildren()}}
  function open(id,x,y){
    const options=id==='leftStalk'?[...left,...(beamsAvailable()?beams:[])]:id==='rightStalk'?wipe:id==='gear'?gears:id==='cruise'?[['加 5 km/h','cruise',5],['减 5 km/h','cruise',-5]]:id==='mirrorPad'?mirrors:[]
    if(!options.length)return
    close();const title=document.createElement('strong')
    title.textContent={leftStalk:'灯光拨杆',rightStalk:'前雨刷拨杆',gear:'换挡杆 · 踩住刹车再挂出 P',cruise:'巡航设定速度',mirrorPad:mirrorName()+'调节'}[id]
    el.append(title);el.setAttribute('aria-label',title.textContent)
    for(const [label,action,value] of options){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.cockpitAction=action+':'+value
      b.onclick=()=>{if(id!=='mirrorPad')close();command(action,value)};el.append(b)
    }
    const cross=document.createElement('button');cross.type='button';cross.textContent='收起';cross.onclick=close;el.append(cross)
    const r=app.getBoundingClientRect()
    el.hidden=false
    el.style.left=Math.max(4,Math.min(r.width-el.offsetWidth-4,x-r.left-el.offsetWidth/2))+'px'
    el.style.top=Math.max(4,Math.min(r.height-el.offsetHeight-4,y-r.top+14))+'px'
  }
  app.addEventListener('pointerdown',e=>{if(!el.hidden&&!el.contains(e.target))close()},true)
  el.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}})
  return {open,close}
}
