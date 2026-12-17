import {clampPitch} from '../camera/eye-pose.js'
import {plan as drawPlan} from '../ui/fallback.js'
import {metric,landmarks,clearance,entranceSpan} from './measure-math.js'
import {installMeasure,diagram,modes,colors} from './measure-ui.js'
import {overlay,distanceText as fmt,escapeText as esc} from './measure-overlay.js'
import {makeVision} from '../mirrors/visibility.js'
import {seatLimits} from '../controls/seat-limits.js'
import {svg} from '../ui/icons.js'
import {lookAtMirror} from '../mirrors/optics.js'
import {mirrors} from '../physics/footprint.js'

const $=q=>document.querySelector(q),all=q=>[...document.querySelectorAll(q)]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rad=Math.PI/180
const fields={mYaw:'look',mPitch:'headPitch',mHeight:'height',mSeat:'seat'}
const settingNames={mYaw:'°',mPitch:'°',mHeight:' cm',mSeat:' cm'}
const title={free:'两点直线距离',height:'垂直离地高度',poly:'多段总长',gap:'三维净距 · 估算'}
const pt=(p,label=p.label)=>({x:p.x,y:p.y,z:p.z,label,kind:p.kind})
const onGround=p=>({x:p.x,y:0,z:p.z,label:'地面'})
const meander=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const hints={free:'点选起点和终点',height:'点选物体表面，自动垂直到地面',poly:'依次点选折点，再点完成',gap:'点邻车、立柱或墙面，测到本车的最小净距'}
function inside(p,o){
 const c=Math.cos(o.yaw),s=Math.sin(o.yaw),x=p.x-o.x,z=p.z-o.z
 return Math.abs(x*c+z*s)<=o.w/2&&Math.abs(z*c-x*s)<=o.l/2
}

export function createMeasure({renderer,refresh,exit}){
 const {panel,hud}=installMeasure(),layer=$('#mLayer'),app=$('#app'),world=$('#world')
 const flat=!!renderer.flat,mirror=$('#mMirror'),snap=$('#mSnap')
 let active=false,layout,car,s,cfg,settings,cam,prior,land,own,mode='free'
 let rows=[],draft=[],undo=[],selected=0,serial=0,hover=null,signature
 let drag=null,pinch=null,points=new Map(),pendingHover=null,hoverFrame=0
 let priorScene,priorCar,priorState,viewBeforeCompare=2
 const guess=$('#mGuess')
 const covered=m=>guess.checked&&m?.guess==null
 const current=()=>rows.find(r=>r.id===selected)
 const driver=()=>settings.view===0
 const top=()=>settings.view===1
 const width=()=>layer.clientWidth,height=()=>layer.clientHeight
 const saved=()=>({rows:rows.slice(),selected,mirror:mirror.checked})
 function checkpoint(){
   undo.push(saved())
   if(undo.length>80)undo.shift()
 }
 function resetCamera(obj=s.pose){
   const aspect=app.clientWidth/Math.max(1,app.clientHeight)
   cam.center={x:obj.x,y:obj===s.pose?.72:.22,z:obj.z}
   cam.yaw=(obj.yaw||0)-.45;cam.pitch=25
   cam.distance=top()?Math.max(11,9/aspect):Math.max(8.1,6.6/aspect)
   if(obj!==s.pose){
     if(!top())cam.distance=Math.max(app.clientHeight<550?13.2:10.2,10/aspect)
     cam.pitch=48
     cam.yaw=(Math.abs(Math.cos(obj.yaw))<.01?Math.PI:obj.yaw+Math.PI)-.16
   }
   hover=null;refresh()
 }
 function open(data){
   ;({layout,car,s,cfg}=data)
   const key=[s.pose.x,s.pose.z,s.pose.yaw,s.wheel,s.prop?.x,s.prop?.h,s.prop?.z,cfg.seat,cfg.height,cfg.side,cfg.neck,cfg.neckDrop,cfg.neckDepth,cfg.eyeSide,cfg.ipd,cfg.neck||cfg.eyeSide?cfg.look:0,cfg.neck?cfg.headPitch:0].join('/')
   if(signature!==key||priorScene!==layout||priorCar!==car||priorState!==s){
     rows=[];undo=[];selected=0;mode='free'
   }
   signature=key;priorScene=layout;priorCar=car;priorState=s
   active=true;hover=null;draft=[];drag=pinch=null;points.clear()
   prior={out:app.classList.contains('out'),vision:app.classList.contains('vision')}
   app.classList.remove('vision');app.classList.add('out','measuring')
   document.body.classList.add('measuring')
   panel.hidden=hud.hidden=false
   $('#mScroll').scrollTop=0
   cam={markers:[]}
   settings={...cfg,view:flat?1:2,expand:-1,assist:false,extraTracks:false,measure:cam}
   $('#mPaused span').textContent=data.scene
   $('#mMore').open=false
   $('[data-quick="entrance"]').hidden=!entranceSpan(layout)
   land=landmarks(layout,car,s,cfg);own=land.filter(p=>p.object===car)
   $('#mPoint').innerHTML=own.map((p,i)=>`<option value="${i}">${esc(p.label)}</option>`).join('')
   const limits=seatLimits(car)
   $('#mHeight').min=limits.min;$('#mHeight').max=limits.max
   $('#mReturn').hidden=flat
   for(const btn of all('[data-mv]'))btn.hidden=flat
   $('#mViews').hidden=flat
   resetCamera();renderUi();refresh()
 }
 function close(){
   cancel();active=false;panel.hidden=hud.hidden=true
   cancelAnimationFrame(hoverFrame);hoverFrame=0;pendingHover=null
   app.classList.remove('measuring','mDriving')
   for(const key of ['out','vision'])app.classList.toggle(key,prior[key])
   document.body.classList.remove('measuring')
   $('#measure').focus({preventScroll:true})
   exit()
 }
 function changeView(v){
   if(flat)return
   if(v===0&&!driver())viewBeforeCompare=settings.view
   cancel()
   settings.view=v;settings.expand=-1
   renderUi();refresh()
 }
 function expand(i){
   if(!driver())return
   settings.expand=i;refresh()
 }
 function syncView(){
   if(driver())layer.replaceChildren()
   app.classList.toggle('mDriving',driver())
   app.classList.toggle('out',!driver())
   panel.classList.toggle('mDriving',driver())
   $('#mCompare').hidden=!driver();$('#mSettings').hidden=driver()
   $('#mDock').hidden=driver()
   $('#mCam').hidden=driver();$('#mPaused').hidden=driver()
   $('#mReturn').innerHTML=driver()?svg('left')+'返回测量':svg('wheel')+'回驾驶位对照'
   for(const el of all('[data-mv]'))el.classList.toggle('active',+el.dataset.mv===settings.view)
   for(const [id,k] of Object.entries(fields)){
     const input=$('#'+id),v=Math.round(settings[k]/(id==='mYaw'||id==='mPitch'?rad:1))
     input.value=v;input.previousElementSibling.querySelector('output').textContent=(v>0?'+':'')+v+settingNames[id]
   }
 }
 function describe(m){
   if(m.mode==='height')return m.points[0].label+' → 地面 · '+(m.detail||'表面取点')
   if(m.mode==='gap')return m.part+' ↔ '+m.name+(Math.abs(m.rise)>.005?' · 高差 '+fmt(Math.abs(m.rise)):'')
   if(m.fixed)return m.detail
   return (m.mode==='poly'?(m.points.length-1)+' 段':'水平 '+fmt(m.horizontal))+' · 高差 '+fmt(Math.abs(m.rise))
 }
 function reading(){
   let m=current()
   if(!driver()&&draft.length){
     const ps=hover?[...draft,hover]:draft
     m={mode,points:ps,...metric(ps),color:colors[mode]}
   }
   const partial=!driver()&&draft.length&&!hover&&draft.length===1
   $('#mKind').textContent=m?(partial?'已选起点':m.fixed&&m.mode==='free'?m.label:title[m.mode]):modes[mode]
   $('#mReading').textContent=m&&!partial?covered(m)?'？':fmt(m.distance):'—'
   $('#mReading').style.color=m?.color||colors[mode]
   $('#mDetail').textContent=partial?draft[0].label:m?covered(m)?m.label||'估计所选距离':describe(m):hints[mode]
   const allowGuess=m?.id&&covered(m)
   $('#mEstimate').hidden=!allowGuess
   if(allowGuess&&$('#mPropose').dataset.row!==String(m.id)){
     $('#mPropose').dataset.row=m.id;$('#mPropose').value=''
   }
   const result=$('#mResult')
   result.hidden=!guess.checked||m?.guess==null
   if(!result.hidden){
     const delta=m.guess-m.distance
     result.textContent='估计 '+fmt(m.guess)+' · '+(Math.abs(delta)<.0005?'准确':(delta>0?'高估 ':'低估 ')+fmt(Math.abs(delta)))
   }
   $('#mDiagram').innerHTML=diagram(m,car,s.pose)
 }
 function help(msg){
   $('#mHelp').textContent=msg||(driver()?'拖动转头 · 点镜面放大':draft.length?(mode==='poly'?'已选 '+draft.length+' 点 · 点选下一点或完成':'点选终点'):hints[mode])
 }
 function renderUi(){
   syncView()
   for(const el of all('[data-tool]')){
     const on=el.dataset.tool===mode
     el.classList.toggle('active',on);el.setAttribute('aria-pressed',on)
   }
   $('#mFinish').hidden=mode!=='poly'
   $('#mFinish').disabled=draft.length<2
   $('#mUndo').disabled=!draft.length&&!undo.length
   $('#mClear').disabled=!rows.length
   $('#mList').innerHTML=rows.length?rows.slice().reverse().map(m=>
     `<div class="mRow ${m.id===selected?'mSelected':''} ${m.hidden?'muted':''}" style="--ink:${m.color}" data-row="${m.id}"><button class="mSelect" title="${esc(m.label)}"><i></i><span>${esc(m.label)}</span><b>${covered(m)?'？':fmt(m.distance)}</b></button><button class="mEye" aria-label="${m.hidden?'显示':'隐藏'}测量线">${svg(m.hidden?'hide':'eye')}</button><button class="mDelete" aria-label="删除测量记录">${svg('close')}</button></div>`).join(''):'<small>测量后，可在这里查看和隐藏标记。</small>'
   $('#mNote').textContent=driver()?'彩色端点随视角和镜面成像。此处调整只用于对照。':(flat?'二维俯视按车身和障碍包络取点。拖动平移，滚轮或双指缩放。':'拖动旋转，右键或双指平移，滚轮或双指缩放。选中自由测量线可拖动端点。')+' 净距按三维包络估算，车位尺寸以白线中心为准。车辆移动或重置后清除记录。'
   reading();help();refresh()
 }
 function makeRow(kind,ps,meta={}){
   return {id:++serial,mode:kind,color:colors[kind],points:ps,
     label:kind==='poly'?'多段 · '+(ps.length-1)+' 段':kind==='height'?ps[0].label+'离地':ps[0].label+' → '+ps.at(-1).label,...metric(ps),...meta}
 }
 function add(row){
   checkpoint();selected=row.id;rows.push(row);draft=[];hover=null
   renderUi()
   if(guess.checked)$('#mScroll').scrollTop=0
 }
 function gap(object){
   const g=clearance(layout,car,s,object,mirror.checked)
   if(!g)return null
   return makeRow('gap',[pt(g.points[0],g.part),pt(g.points[1],g.name)],{
     label:g.part+'到'+g.name,part:g.part,name:g.name,target:object,auto:!object})
 }
 function quick(key){
   // An exit's goal is a virtual lane alignment area. Quick dimensions
   // always use the four painted corners of the physical parking slot.
   const bay=layout.slot||layout.target
   const bayPoints=land.filter(p=>p.object===bay)
   const vehicle=own.filter(p=>p.kind==='corner')
   const ps=key==='width'||key==='length'?bayPoints:vehicle
   if(key==='entrance'){
     const span=entranceSpan(layout)
     if(!span)return
     mode='free';resetCamera(bay)
     const loss=bay.w-span.distance
     const detail=span.detail+(loss>.001?' · 柱面突出 '+Math.round(loss*100)+' cm':'')
     add(makeRow('free',span.points,{label:'入口净宽',detail,fixed:true}))
     return
   }
   if(key==='near'){
     const row=gap()
     if(row){
       mode='gap';resetCamera()
       if(!top())cam.distance=Math.max(cam.distance,9.3*height()/width())
       add(row)
     }
     return
   }
   if(key==='roof'||key==='eyes'){
     const a=own.find(p=>p.kind===(key==='roof'?'roof':'eye'))
     mode='height';resetCamera()
     add(makeRow('height',[pt(a),onGround(a)],{fixed:true,detail:key==='eyes'?'当前眼点':'车型参数'}))
     return
   }
   const [label,a,b,detail]=({
     width:['车位宽度',0,1,bay.id+' 号车位 · 白线中心距'],
     length:['车位长度',0,3,bay.id+' 号车位 · 白线中心距'],
     carW:['车身宽度',0,1,'车身宽度 · 不含镜壳'],
     carL:['车身长度',0,3,'前后车身端点 · 标称尺寸'],
     wb:['轴距',0,1,'前轴中点 → 后轴中点']
   })[key]
   const wheels=own.filter(p=>p.kind==='wheel')
   const refs=key==='wb'?[0,1].map(i=>({
     x:(wheels[i].x+wheels[i+2].x)/2,z:(wheels[i].z+wheels[i+2].z)/2,y:wheels[i].y,
     label:i?'后轴中点':'前轴中点'
   })):ps
   mode='free';resetCamera(ps===bayPoints?bay:s.pose)
   add(makeRow('free',[pt(refs[a]),pt(refs[b])],{label,detail,fixed:true}))
 }
 function accept(p){
   if(!p)return help('没有选中表面，请换个角度再点')
   if(mode==='gap'){
     if(!layout.obstacles.includes(p.object)&&!(s.prop&&p.object===s.prop))return help('请选择立柱、邻车、墙面或练习障碍')
     const row=gap(p.object)
     if(row)add(row)
     return
   }
   if(mode==='height'){
     if(p.y<.001)return help('请选择高于地面的点')
     add(makeRow(mode,[pt(p),onGround(p)],{detail:p.kind?'模型关键点':flat?'包络估算':'表面取点'}));return
   }
   if(draft.length&&metric([draft.at(-1),p]).distance<.001)return help('两点重合，请重新选点')
   if(mode==='free'&&draft.length){add(makeRow(mode,[...draft,pt(p)]));return}
   draft.push(pt(p));hover=null;renderUi()
 }
 function finish(){
   if(mode==='poly'&&draft.length>=2)add(makeRow(mode,draft))
 }
 function back(){
   hover=null
   if(draft.length)draft.pop()
   else if(undo.length){
     const prev=undo.pop()
     rows=prev.rows;selected=prev.selected;mirror.checked=prev.mirror
   }
   renderUi()
 }

 function projected(p){
   if(flat){
     const m=world.getContext('2d').getTransform()
     const x=(m.a*p.x+m.e)*width()/world.width,y=(m.d*p.z+m.f)*height()/world.height
     return {x,y,visible:x>=0&&x<=width()&&y>=0&&y<=height()}
   }
   const q=renderer.measure.project(p)
   return {x:q.u*width(),y:q.v*height(),visible:q.visible,behind:q.behind}
 }
 function flatPoint(u,v){
   const m=world.getContext('2d').getTransform()
   const p={x:(u*world.width-m.e)/m.a,z:(v*world.height-m.f)/m.d}
   const test=(v,o)=>inside(p,{...v,...o})||mirrors(o,v).some(box=>inside(p,box))
   if(test(car,s.pose))return {...p,y:car.h,object:'car',label:'本车包络'}
   for(const o of layout.obstacles){
     if(o.wb?test(o,o):inside(p,o))return {...p,y:o.h??3.6,object:o,label:o.wb?'邻车包络':layout.pillars.includes(o)?'柱顶':o.name||'墙顶'}
   }
   return Math.abs(p.x)<=23&&Math.abs(p.z)<=9.1?{...p,y:0,object:'floor',label:'地面'}:null
 }
 function pick(pixel,touch=false){
   const u=pixel.x/width(),v=pixel.y/height()
   if(!(u>=0&&u<=1&&v>=0&&v<=1))return null
   const hit=flat?flatPoint(u,v):renderer.measure.pick(u,v)
   if(!snap.checked||mode==='gap')return hit
   const candidates=[]
   for(const p of land){
     if(p.kind==='eye'||mode==='height'&&p.y<=0)continue
     const q=projected(p),dist=meander(pixel,q)
     if(!q.visible||dist>(touch?20:12))continue
     if(top()&&p.y===0&&hit?.object!=='floor'&&p.kind!=='bay')continue
     candidates.push({p,dist})
   }
   for(const {p} of candidates.sort((a,b)=>a.dist-b.dist)){
     if(!flat&&renderer.measure.occluded(p)){
       const same=hit&&(hit.object===p.object||hit.object==='car'&&p.object===car)
       if(!same||!['wheel','mirror','corner'].includes(p.kind)||metric([hit,p]).distance>.28)continue
     }
     return p
   }
   return hit
 }
 function paint(){
   if(!active||driver())return
   overlay({layer,project:projected,own,covered,selected,rows,draft,hover,mode,plan:top()})
 }
 function compare(){
   $('#velocity').innerHTML='<span>'+s.gear+'</span><b>0.0</b><small>km/h</small>'
   $('#distance').textContent='测量中 · 已驻停'

   const viewport=$('#viewport')
   const see=makeVision(layout,car,s.pose,{...settings,wheel:s.wheel,currentGaze:true,displayAspect:viewport.clientWidth/viewport.clientHeight})
   const channels=p=>{
     const args=[p.x,p.z,p.y]
     const labels=[],zoom=settings.expand
     if(zoom<0&&see.direct(...args)&&renderer.sight.direct(p))labels.push('直视')
     {
       for(const [i,label] of ['左镜','内镜','右镜'].entries()){
         if(zoom>=0&&zoom!==i)continue
         const frame=see.reflection(i,...args)
         if(frame&&(zoom===i||renderer.sight.project(frame)))labels.push(label)
       }
       const pixel=see.rearDisplay(...args)
       if(pixel&&(zoom===3||zoom<0&&renderer.sight.rear(pixel.u,pixel.v)))labels.push('后摄')
     }
     return labels.join('、')||'当前不可见'
   }
   const row=current(),ps=row&&!row.hidden?row.points:[]
   const show=p=>!inside(p,{...car,...s.pose})||p.y>car.h+.01
   $('#mSight').textContent=ps.length?ps.map((p,i)=> (i===0?'起点':i===ps.length-1?'终点':'点 '+(i+1))+' · '+(show(p)?channels(p):'本车范围内')).join('\n'):'选择一条记录对照端点'
   $('#interior').hidden=settings.expand>=0
   $('#shrink').hidden=settings.expand<0
 }
 function draw(){
   $('#mirrorAdjust').hidden=true
   if(driver()){
     const row=current(),ps=row&&!row.hidden?row.points:[]
     cam.markers=ps.filter(p=>!inside(p,{...car,...s.pose})||p.y>car.h+.01).map(p=>({...p,color:row.color}))
   }else{$('#interior').hidden=true;$('#shrink').hidden=true}
   if(flat)drawPlan(world,layout,car,s,false,false,cam)
   else renderer.draw(s,settings,layout,car)
   if(driver())compare()
   paint()
 }
 const pixel=e=>{const r=layer.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
 function pan(dx,dy){
   const az=top()?0:cam.yaw,c=Math.cos(az),sn=Math.sin(az)
   const k=cam.distance*(top()?1:.849)/Math.max(1,height())
   const z=dy/Math.max(.32,Math.sin(cam.pitch*rad))
   cam.center.x=clamp(cam.center.x-k*(dx*c-(top()?dy:z)*sn),-23,23)
   cam.center.z=clamp(cam.center.z-k*(dx*sn+(top()?dy:z)*c),-9.1,9.1)
   refresh()
 }
 function zoom(factor){
   cam.distance=clamp(cam.distance*factor,1.2,55)
   hover=null;refresh()
 }
 layer.oncontextmenu=e=>e.preventDefault()
 layer.onwheel=e=>{e.preventDefault();if(!driver())zoom(Math.exp(clamp(e.deltaY*.0016,-.55,.55)))}
 function pair(){
   const [a,b]=points.values()
   return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,size:Math.max(2,meander(a,b))}
 }
 layer.onpointerdown=e=>{
   if(!active||e.button>2||driver()&&settings.expand>=0)return
   pendingHover=null;hover=null
   layer.setPointerCapture(e.pointerId)
   const p=pixel(e)
   points.set(e.pointerId,p)
   if(points.size>=2){
     pinch=pair();cancelEdit();drag=null;return
   }
   const endpoint=e.target.dataset.handle
   drag={p,prev:p,id:e.pointerId,pan:e.shiftKey||e.button!==0||top(),
     handle:endpoint==null?null:+endpoint,base:current(),rowId:+e.target.closest('[data-reading]')?.dataset.reading,
     moved:false,look:settings.look,tilt:settings.headPitch}
 }
 function cancelEdit(){
   if(drag?.handle!=null&&drag.moved&&drag.base)rows=rows.map(r=>r.id===drag.base.id?drag.base:r)
 }
 function pointerMove(e){
   const p=pixel(e)
   if(!points.has(e.pointerId)){
     if(points.size||driver()||e.pointerType==='touch'||mode==='gap'||e.target.closest('[data-reading]'))return
     pendingHover=p
     if(!hoverFrame)hoverFrame=requestAnimationFrame(()=>{
       hoverFrame=0
       if(!active||points.size||!pendingHover||driver())return
       hover=pick(pendingHover)
       if(draft.length)reading()
       paint()
     })
     return
   }
   points.set(e.pointerId,p)
   if(pinch&&points.size>=2){
     const next=pair()
     if(!driver()){pan(next.x-pinch.x,next.y-pinch.y);zoom(pinch.size/next.size)}
     pinch=next;return
   }
   if(!drag||drag.id!==e.pointerId)return
   const dx=p.x-drag.prev.x,dy=p.y-drag.prev.y
   if(!drag.moved&&meander(drag.p,p)<5)return
   drag.moved=true;drag.prev=p
   if(driver()){
     settings.look=clamp(drag.look-(p.x-drag.p.x)/width()*5,-Math.PI,Math.PI)
     settings.headPitch=clampPitch(drag.tilt+(p.y-drag.p.y)/height()*1.18)
     syncView();refresh()
   }else if(drag.handle!=null){
     const hit=pick(p,e.pointerType==='touch')
     if(!hit)return
     const row=drag.base,ps=row.points.slice()
     ps[drag.handle]=pt(hit)
     if(row.mode==='height'){if(hit.y<=0)return;ps[1]=onGround(hit)}
     if(ps.some((p,i)=>i&&metric([p,ps[i-1]]).distance<.001))return
     const changed={...makeRow(row.mode,ps),id:row.id,detail:hit.kind?'模型关键点':flat?'包络估算':'表面取点'}
     rows=rows.map(r=>r.id===row.id?changed:r)
     reading();paint()
   }else if(drag.pan)pan(dx,dy)
   else{
     cam.yaw-=dx/width()*5
     cam.pitch=clamp(cam.pitch+dy/height()*110,2,86)
     refresh()
   }
 }
 layer.onpointermove=pointerMove
 layer.onpointerleave=()=>{
   pendingHover=null
   if(!drag&&hover){hover=null;paint();reading()}
 }
 layer.onpointerup=e=>{
   if(!points.delete(e.pointerId))return
   if(points.size<2)pinch=null
   if(!drag||drag.id!==e.pointerId)return
   const op=drag;drag=null
   if(op.moved){
     if(op.handle!=null&&op.base!==current()){
       const changed=rows
       rows=rows.map(r=>r.id===op.base.id?op.base:r);checkpoint();rows=changed
       renderUi()
     }
   }else if(!driver()&&e.button===0){
     if(op.rowId&&!draft.length){selected=op.rowId;renderUi()}
     else accept(pick(pixel(e),e.pointerType==='touch'))
   }
 }
 function cancel(){
   cancelEdit();points.clear();pinch=drag=null;hover=null;pendingHover=null
   if(active){reading();refresh()}
 }
 layer.onpointercancel=cancel
 layer.onlostpointercapture=e=>{if(points.has(e.pointerId))cancel()}
 window.addEventListener('blur',()=>{if(active)cancel()})
 function selectMode(k){
   mode=k;draft=[];hover=null;pendingHover=null;selected=0;renderUi()
 }
 for(const b of all('[data-tool]'))b.onclick=()=>selectMode(b.dataset.tool)
 for(const b of all('[data-quick]'))b.onclick=()=>quick(b.dataset.quick)
 for(const b of all('[data-mf]'))b.onclick=()=>{
   const i=+b.dataset.mf
   Object.assign(settings,i===3?{look:0,headPitch:0}:lookAtMirror(car,settings,i))
   settings.expand=-1;syncView();refresh()
 }
 for(const b of all('[data-mv]'))b.onclick=()=>changeView(+b.dataset.mv)
 $('#mPlus').onclick=()=>zoom(.8)
 $('#mMinus').onclick=()=>zoom(1.25)
 $('#mHome').onclick=()=>resetCamera()
 $('#mFinish').onclick=finish
 $('#mUndo').onclick=back
 $('#mClose').onclick=close
 $('#mReturn').onclick=()=>changeView(driver()?viewBeforeCompare:0)
 $('#mUse').onclick=()=>{
   if(!['free','poly','height'].includes(mode))selectMode('free')
   accept(own[+$('#mPoint').value])
 }
 guess.onchange=()=>{
   if(guess.checked)rows=rows.map(row=>({...row,guess:null}))
   $('#mPropose').dataset.row=''
   renderUi()
 }
 $('#mEstimate').onsubmit=e=>{
   e.preventDefault()
   const value=$('#mPropose').valueAsNumber,row=current()
   if(!Number.isFinite(value)||value<0||!row)return
   rows=rows.map(r=>r===row?{...r,guess:value}:r)
   renderUi()
 }
 $('#mClear').onclick=()=>{
   checkpoint();rows=[];draft=[];selected=0;hover=null;renderUi()
 }
 mirror.onchange=()=>{
   if(rows.some(r=>r.mode==='gap')){
     checkpoint();undo.at(-1).mirror=!mirror.checked
     rows=rows.map(r=>r.mode==='gap'?{...gap(r.target),id:r.id,hidden:r.hidden}:r)
   }
   renderUi()
 }
 $('#mList').onclick=e=>{
   const el=e.target.closest('[data-row]')
   if(!el)return
   const id=+el.dataset.row,row=rows.find(r=>r.id===id)
   if(e.target.closest('.mDelete')){
     checkpoint();rows=rows.filter(r=>r!==row)
     if(selected===id)selected=rows.at(-1)?.id||0
   }else if(e.target.closest('.mEye')){
     checkpoint();rows=rows.map(r=>r===row?{...r,hidden:!r.hidden}:r)
   }else{
     selected=id;draft=[];hover=null
     rows=rows.map(r=>r===row?{...r,hidden:false}:r)
     if(guess.checked)$('#mScroll').scrollTop=0
     if(!driver()){
       const ps=row.points
       const x=ps.reduce((acc,p)=>acc+p.x,0)/ps.length,z=ps.reduce((acc,p)=>acc+p.z,0)/ps.length
       cam.center={x,y:Math.min(1.7,Math.max(...ps.map(p=>p.y))*.5+.18),z}
       cam.distance=clamp(Math.max(...ps.map(p=>Math.hypot(x-p.x,z-p.z)))*3.5/Math.min(1,width()/height()),6,55)
     }
   }
   renderUi()
 }
 for(const [id,key] of Object.entries(fields))$('#'+id).oninput=e=>{
   if(key==='look'||key==='headPitch')settings.expand=-1
   settings[key]=e.target.valueAsNumber*(id==='mYaw'||id==='mPitch'?rad:1)
   syncView();refresh()
 }
 $('#mResetView').onclick=()=>{
   for(const k of Object.values(fields))settings[k]=cfg[k]
   settings.expand=-1;syncView();refresh()
 }
 function keydown(e){
   const key=e.key.toLowerCase()
   if(key==='escape'){
     if(settings.expand>=0)expand(-1)
     else if(driver())changeView(viewBeforeCompare)
     else if(draft.length)selectMode(mode)
     else close()
     return
   }
   if(e.target.matches('input,select')||e.repeat)return
   if(key==='m')close()
   else if(key==='enter'&&!e.target.matches('button'))finish()
   else if(!driver()&&key==='backspace'){e.preventDefault();back()}
   else if(key==='v'&&!flat)changeView((settings.view+1)%3)
   else if(!driver()&&(key==='+'||key==='='||key==='-'))zoom(key==='-'?1.25:.8)
 }
 return {open,get active(){return active},draw,expand,keydown}
}
