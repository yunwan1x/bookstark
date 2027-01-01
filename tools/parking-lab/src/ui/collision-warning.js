// One presentation for the live player's real contacts. Distances, render
// frames, dashboard preferences and the audio unlock/mute state are not inputs.
const firmMps=1.2 // Presentation threshold for normal closing speed, not a damage/OEM rating.
const textBySide={front:'车头',rear:'车尾',left:'左侧',right:'右侧','front-left':'左前角','front-right':'右前角','rear-left':'左后角','rear-right':'右后角'}
export function parkingSide(part=''){
  if(part==='车头'||part==='前部底盘')return 'front'
  if(part==='车尾'||part==='后部底盘')return 'rear'
  const side=part.startsWith('左')?'left':part.startsWith('右')?'right':''
  if(!side)return 'unknown'
  if(part.includes('后视镜'))return side // mirror is on the side, not on the rear bumper
  return (part.includes('前')?'front-':part.includes('后')?'rear-':'')+side
}
// Normalized coordinates of the highway solver's witness on the ego body;
// near-symmetric face contacts are centred instead of inventing a corner.
export function roadSide(forward,right){
  if(!Number.isFinite(forward)||!Number.isFinite(right))return 'unknown'
  const end=Math.abs(forward)>.72?(forward>0?'front':'rear'):''
  const side=Math.abs(right)>.56?(right>0?'right':'left'):''
  return end&&side?end+'-'+side:end||side||'unknown'
}
export function collisionSession(now=()=>performance.now()){
  const held=new Map()
  let showing=null,until=0,generation=0,nextPulse=0
  function select(item,t,pulse){
    showing=item;until=t+(item.strong?2000:1450)
    if(pulse&&(!generation||t>=nextPulse)){generation++;nextPulse=t+360}
  }
  return {
    enter(key,mps,part,name,side){
      if(key==null||!Number.isFinite(mps)||mps<0)return
      const strong=mps>=firmMps,old=held.get(key)
      if(old&&(old.strong||!strong))return
      const item={key,strong,part:part||textBySide[side]||'',name:name||'障碍物',side:side||'unknown'}
      held.set(key,item)
      const t=now()
      if(!showing||showing.key===key||strong||!showing.strong||(!held.has(showing.key)&&t>=until))
        select(item,t,!old)
    },
    leave(key){
      if(held.delete(key)&&showing?.key===key)until=Math.max(until,now()+360)
    },
    prune(separated){for(const key of held.keys())if(separated(key))this.leave(key)},
    read(t=now()){
      if(showing&&!held.has(showing.key)&&t>=until){
        showing=null
        for(const item of held.values())if(!showing||item.strong)showing=item
      }
      return showing
    },
    get generation(){return generation},
    reset(){held.clear();showing=null;until=nextPulse=generation=0}
  }
}

// The first submitted HUD is already bright. A wall-clock CSS keyframe can
// start AND end between two software-WebGL paints. Keep the localized onset
// across actual, distinct game-frame callbacks; repeated draw calls within
// a frame never count. Let even a brief released hit show one steady frame.
export function collisionPresentation(){
  let item=null,serial=0,phase='steady',snap=false,start=0,last=NaN,chances=0,steadyPaints=0
  return {
    get phase(){return phase},
    get snap(){return snap},
    frame(current,seq,t,reduced){
      if(current){
        // A different physical side is not entitled to the old side's
        // highlight inside the global gate. Move the label/steady marker,
        // but do not light up fresh pixels or queue a later pulse.
        if(item&&seq===serial&&item.side!==current.side){phase='steady';snap=true}
        item=current
        if(seq!==serial){
          serial=seq;start=last=t;chances=steadyPaints=0;snap=false;phase=reduced?'steady':'impact'
        }
      }
      if(!item)return null
      if(reduced)phase='steady'
      if(last!==t){
        last=t
        if(phase==='impact'){
          if(++chances>=2&&t-start>=190){phase='steady';steadyPaints=0}
        }else steadyPaints++
      }
      if(!current&&phase==='steady'&&steadyPaints>=1)item=null
      return item
    },
    reset(){item=null;serial=chances=steadyPaints=0;phase='steady';snap=false;last=NaN}
  }
}

const placementExclusions='header button,#glance [data-peek],#interior .glass,#monitor,#zoomActions button,#highwayControls .hwPod,#highwayControls .hwPanel,#hwWiperPanel,#pedals button,#gears,#miniWheel,#wheelValue,#gazeActions button,#taskBar,#turnCoach,#outdoorCard,#quickSteer,#heightView,#carAngles,#lessonTip,#damageTools'
function place(root,plate){
  const host=root.getBoundingClientRect(),w=plate.offsetWidth,h=plate.offsetHeight
  if(!host.width||!w)return
  const inset=8,left=host.left+inset,right=Math.max(left,host.right-w-inset)
  const top=host.top+inset,bottom=Math.max(top,host.bottom-h-inset)
  const cx=(left+right)/2,ideal=Math.min(bottom,Math.max(top,host.top+Math.min(102,host.height*.12)))
  const avoid=[]
  for(const node of root.ownerDocument.querySelectorAll(placementExclusions)){
    const b=node.getBoundingClientRect()
    if(b.width&&b.height&&b.right>=host.left&&b.left<=host.right&&b.bottom>=host.top&&b.top<=host.bottom)avoid.push(b)
  }
  const ys=[ideal,top,...avoid.flatMap(b=>[b.bottom+7,b.top-7-h])]
  let X=cx,Y=ideal,best=Infinity
  for(const x of [cx,(left+cx)/2,(cx+right)/2,left,right])for(const raw of ys){
    const y=Math.min(bottom,Math.max(top,raw))
    const cost=avoid.reduce((sum,b)=>sum+Math.max(0,Math.min(x+w,b.right+3)-Math.max(x,b.left-3))*Math.max(0,Math.min(y+h,b.bottom+3)-Math.max(y,b.top-3)),0)*12+Math.abs(x-cx)*.8+Math.abs(y-ideal)
    if(cost<best){best=cost;X=x;Y=y}
  }
  plate.style.left=Math.round(X-host.left)+'px';plate.style.top=Math.round(Y-host.top)+'px'
}
export function collisionWarning(root){
  const session=collisionSession(),plate=root.querySelector('.cwPlate'),title=root.querySelector('strong')
  const detail=root.querySelector('.cwDetail'),live=root.querySelector('.cwLive')
  const display=collisionPresentation(),reduced=root.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)')
  let painted=null,serial=0,nextLayout=0
  function draw(t=performance.now(),force=false){
    const seq=session.generation,item=display.frame(session.read(t),seq,t,!!reduced?.matches)
    if(item!==painted){
      painted=item
      if(item){
        root.dataset.active='';root.dataset.side=item.side;root.dataset.level=item.strong?'firm':'light'
        title.textContent=item.strong?'明显碰撞':'轻微碰撞'
        detail.textContent=[item.part,item.name].filter(Boolean).join(' · ')
        live.textContent=title.textContent+'，'+detail.textContent
        nextLayout=0
      }else{delete root.dataset.active;delete root.dataset.pulse;delete root.dataset.phase;delete root.dataset.snap;live.textContent=''}
    }
    if(item){
      // Pulse ID changes only on distinct episodes, not every solver tick.
      if(seq!==serial)root.dataset.pulse=seq%2?'a':'b'
      if(root.dataset.phase!==display.phase)root.dataset.phase=display.phase
      if(root.hasAttribute('data-snap')!==display.snap)root.toggleAttribute('data-snap',display.snap)
      if(force||t>=nextLayout){place(root,plate);nextLayout=t+300}
    }
    serial=seq
  }
  return {
    parking(object,mps,hit){if(hit)session.enter(object,mps,hit.part,hit.name,parkingSide(hit.part))},
    highway(e){
      const side=roadSide(e.forward,e.right)
      session.enter(e.key,e.closingMps,'',e.kind==='guardrail'?(e.side==='median'?'中央护栏':'路侧护栏'):'其他车辆',side)
    },
    leave:key=>session.leave(key),prune:check=>session.prune(check),draw,
    reset(){session.reset();display.reset();draw()}
  }
}
