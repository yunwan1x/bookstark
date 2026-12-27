import {scenes} from '../scenes/garage/layout.js'
import {entranceSpan} from '../training/measure-math.js'

const typeLabel={
  normal:'普通车位',double:'双柱窄位',single:'单柱车位',wall:'靠墙车位',protruding:'立柱突出'
}
const outdoorGroups=[
  ['street','室外窄路侧方'],
  ['hutong','小胡同极限工况'],
  ['escape','极窄出库与避让'],
]

const pairs=Object.entries(typeLabel).map(([kind,label])=>{
  const index=side=>scenes.findIndex(d=>!d.outdoor&&d.kind===kind&&d.side===side)
  return {kind,label,left:index(-1),right:index(1)}
})
const ids=filter=>scenes.flatMap((s,i)=>filter(s)?[i]:[])
const order=[
  ...pairs.flatMap(({left,right})=>[left,right]),
  ...ids(s=>!s.outdoor&&!typeLabel[s.kind]),
  ...outdoorGroups.flatMap(([group])=>ids(s=>s.outdoor&&s.group===group))
]
export function adjacentScene(current,step){
  return order[(order.indexOf(current)+step+order.length)%order.length]
}

export function bindScenePick(button,{stepScene,selectScene}){
  let start,swiped=false
  button.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    swiped=false
    start={id:e.pointerId,x:e.clientX,y:e.clientY}
    button.setPointerCapture(e.pointerId)
  }
  function cancel(){
    if(!start)return
    const {id}=start
    start=null;swiped=true
    if(button.hasPointerCapture(id))button.releasePointerCapture(id)
  }
  button.onpointercancel=button.onlostpointercapture=e=>{
    if(start?.id===e.pointerId)cancel()
  }
  button.onpointerup=e=>{
    if(start?.id!==e.pointerId)return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    start=null
    swiped=Math.max(Math.abs(dx),Math.abs(dy))>14
    if(Math.abs(dx)>42&&Math.abs(dx)>1.5*Math.abs(dy))stepScene(dx<0?1:-1)
  }
  button.onclick=e=>{if(!swiped||!e.detail)selectScene()}
  return cancel
}

// Keep the saved course number independent of the on-screen grouping.
export function sceneTitle(i){
  const {kind,side,name}=scenes[i]
  if(!typeLabel[kind])return name
  const prefix=side<0?'左侧':'右侧'
  return prefix+({normal:'',double:'双柱',single:'单柱',wall:'靠墙',protruding:'突出柱'})[kind]+'入库'
}

export function siteInfo(layout){
  if(layout.outdoor&&layout.siteDesc)return layout.siteDesc
  const bay=layout.slot||layout.target
  const span=entranceSpan(layout)
  const width=bay.w.toFixed(2),length=bay.l.toFixed(2)
  const lane=layout.narrowLane?'车道宽 '+(layout.aisle.right-layout.aisle.left).toFixed(2)+' m · ':''
  let text=lane+bay.id+' 号位 · 宽 '+width+' m × 长 '+length+' m'
  if(span)text+='<br>入口净宽 '+span.distance.toFixed(2)+' m · '+span.detail
  return text
}

export function sceneMenu(current,warnings,highwayEntry=''){
  const isOutdoor=!!scenes[current]?.outdoor
  const indoorCount=scenes.filter(s=>!s.outdoor).length
  const outdoorCount=scenes.length-indoorCount
  const button=(i,label)=>{
    const manual=warnings[i]?'仅手动':''
    return `<button data-scene="${i}" aria-label="${sceneTitle(i)}${manual?' · '+manual:''}" aria-pressed="${i===current}"
      class="choice${i===current?' active':''}">${label}${manual?'<small>'+manual+'</small>':''}</button>`
  }
  const groups=pairs.map(({kind,label,left,right})=>{
    const scene=scenes[right]
    const detail=scene.intrusion?'突出 '+Math.round(scene.intrusion*100)+' cm':(kind==='double'?'净宽 ':'宽 ')+scene.width.toFixed(2)+' m'
    return `<div class="bayPair" role="group" aria-label="${label}">
      <span>${label}<small>${detail}</small></span>
      ${button(left,'左入库')}${button(right,'右入库')}</div>`
  })
  const others=scenes.map((d,i)=>!d.outdoor&&!typeLabel[d.kind]?button(i,d.name):'').join('')
  const outdoorHtml=outdoorGroups.map(([gKey,gLabel])=>{
    const cards=scenes.map((d,i)=>{
      if(!d.outdoor||d.group!==gKey)return ''
      const manual=warnings[i]?'仅手动':''
      const dots=Array.from({length:5},(_,k)=>`<i class="${k<(d.diff||3)?'on':''}"></i>`).join('')
      return `<button data-scene="${i}" aria-label="${sceneTitle(i)}${manual?' · '+manual:''}" aria-pressed="${i===current}"
        class="choice outdoorChoice${i===current?' active':''}">
        <span class="ocTitle"><b>${d.name}</b><small>${d.desc}</small></span>
        <span class="ocMeta"><em class="ocBadge">${manual||d.badge}</em><span class="ocDots" aria-hidden="true">${dots}</span></span>
      </button>`
    }).join('')
    return `<h4>${gLabel}</h4><div class="outdoorList">${cards}</div>`
  }).join('')
  return `<div class="sceneMenu">
    <div class="sceneTabs"><div role="tablist" aria-label="场景场地">
      <button type="button" role="tab" data-env="indoor" aria-selected="${!isOutdoor}" class="${!isOutdoor?'active':''}">地库 <small>${indoorCount}</small></button>
      <button type="button" role="tab" data-env="outdoor" aria-selected="${isOutdoor}" class="${isOutdoor?'active':''}">室外 <small>${outdoorCount}</small></button>
      </div>${highwayEntry}
    </div>
    <div class="sceneGroup" data-env-panel="indoor"${isOutdoor?' hidden':''}>
      <h3>垂直倒车入库</h3>${groups.join('')}
      <h3>直线与侧方</h3><div class="otherBays">${others}</div>
    </div>
    <div class="sceneGroup" data-env-panel="outdoor"${!isOutdoor?' hidden':''}>
      ${outdoorHtml}
    </div>
  </div>`
}
