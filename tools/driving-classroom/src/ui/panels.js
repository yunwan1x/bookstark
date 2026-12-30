import {studyCard,labels,section} from './study.js'
import {distancePanel,approach} from './approach.js'
import {swingNote} from './swing.js'
import {returnMarks,windMarks,turnNote} from './turn.js'
import {clearance} from '../model/measures.js'
import {icon} from './icons.js'
import {names} from '../scene/cameras.js'
import {layers,money} from './overlays.js'
export const pad=(n,l=2)=>String(n).padStart(l,'0')
export const stamp=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t)%60)
const action=(id,text,glyph,cls='alt')=>'<button class="'+cls+'" data-do="'+id+'">'+(glyph?icon(glyph):'')+text+'</button>'
const check=(key,label,on)=>'<label class="check"><input type="checkbox" data-check="'+key+'" '+(on?'checked':'')+'>'+label+'</label>'
const range=(key,label,n,lo,hi,unit,ratio=1)=>'<label>'+label+'　<output>'+Math.round(n*ratio)+unit+'</output><input type="range" data-value="'+key+'" min="'+lo+'" max="'+hi+'" step="1" value="'+Math.round(n*ratio)+'" data-ratio="'+ratio+'" data-unit="'+unit+'"></label>'
export const referenceCorner=(s,b)=>!Object.values(s.config).some(Boolean)&&s.i<=b.eventIndex.turn
export function findTip(s,b){
  return referenceCorner(s,b)?'镜里有两段白线。找靠近黑黄护角、离你较近的那段，看它拐向空位的一角。':
    '沿右邻车这一侧的车位白线，找到库口的短横线。点两段白线相接、朝向空位的内角。'
}
export function guideAt(b,i){
  const t=b.frames[i].t
  return b.guides?.find(g=>g.start<=t&&t<g.end)
}
function stateOfLine(s){
  if(s.sight==='partial')return '内角只露出一部分，两段白线难以分辨。'
  return s.canSeeLine?'此刻右镜里能看到库口内角。':'此刻右镜里看不到库口内角。'
}
function prompt(s,b,e){
  const guide=guideAt(b,s.i)
  const collision=b.frames[s.i].contact
  if(collision)return '<h3>已停止推算</h3><p>当前设置下先触及'+collision.label+'。此处为估算的接触位置，实际驾驶应在接触前停车确认。</p>'+action('defaults','恢复示范设置',null,'alt full')
  if(guide?.tread){
    const note=s.adjusted?'看看右后轮的路径和前轮的朝向。':guide.look+'，右后轮还在向后滚动。'
    const close=s.view==='tire'||s.view==='film'&&s.tread
    const title=close?'近处是右后轮，远处是右前轮':'看右后轮的行驶方向'
    return '<h3>'+title+'</h3><p>'+note+'这辆车由前轮转向。注意车轮与车位线的间距。</p>'+
      action('tread-top','同一刻看四轮轨迹','layers','alt full')
  }
  if(guide?.sweep&&!s.adjusted)return swingNote(action,b.sweepPass,s.pass?.kind==='swing',!!s.swingStudy)
  if(e.id==='turn'&&!guide&&!s.adjusted&&windMarks(b))return turnNote(action,true,!!b.sweepPass)
  if(e.id==='straight'&&!guide&&returnMarks(b))return turnNote(action)
  const state=stateOfLine(s)
  if(e.id==='look'&&s.adjusted){
    return '<h3>库口内角还在右镜里吗？</h3><p>'+state+(s.canSeeLine?'找白线连接短横线、朝空位的内角。':'起点、坐姿和镜面都会改变视野。可先从上面看，再恢复示范。')+'</p>'+
      (s.canSeeLine?'':action('resetViewAndFind','恢复示范设置，重新找点','back','alt full'))
  }
  if(e.id==='look'&&!s.adjusted){
    const title=s.canSeeLine?'近处白线的拐角在哪里？':s.sight==='partial'?'近处的折角还没露全':'等近处的白线露出来'
    const detail=s.canSeeLine?
      '顺着近处的短横线，找到它拐向空车位的内角。看看它和镜中车身的相对位置。':
      '镜子上方的白线离你较远。再看黑黄护角旁，较近的那段白线正在露出来。'
    return '<h3>'+title+'</h3><p>'+detail+'</p><p class="fine">护角只帮你辨认位置。不能凭柱子移到镜边决定何时打方向。</p>'
  }
  if(e.id==='turn'&&s.adjusted&&!guide)return '<h3>看方向盘如何向右转动</h3><p>'+state+'这里按示范时机转动，不能照搬到实车。注意车尾和车头的变化。</p>'
  const rest=e.id==='stop'?'<div class="rest"><b id="restGap"></b><p class="fine">按当前姿态估算，点俯视可检查车位两边。</p></div>':''
  const metric=guide?.measure?'<div class="measure-controls"><div class="live-reading"><span>两车车身净距估算</span><b id="demoGap"></b></div><p id="minGap" class="fine" hidden>全程最小 '+money(guide.near.d)+' · '+(guide.near.i/30).toFixed(2)+' 秒</p>'+
    action('reveal','俯看最近时刻','target','alt full')+'</div>':''
  return '<h3>'+(guide?.look??e.look)+'</h3><p>'+(guide?.text??(e.see+e.effect))+'</p>'+metric+rest
}
function entryComparison(courses,focus){
  const names=labels(courses[0])
  const end=courses[0].duration
  const target=focus==='trailing'?'后方银车':'前方白车'
  return '<div id="compareOutcome" hidden><div>汇入时距'+target+' · 片尾为 '+end+' 秒</div>'+
    courses.map((c,j)=>{
      const at=c.study.entryDistances,low=at&&focus==='lead'&&at.short
      return '<div><span>'+names[j]+'</span><b'+(!at||low?' class="low"':'')+'>'+
        (!at?'未汇入':money(at[focus],focus)+(low?' 不足':''))+'</b></div>'
    }).join('')+'</div>'
}
export function panel(s,b,e){
  const cfg=s.config,q=section(b,s.i,s.picked)
  if(q&&s.tab==='lesson')return studyCard(s,b,e,action,pad,stamp)
  if(s.tab==='views')return '<h2>切换观察位置</h2><p>保持当前时刻，换个位置看同一个动作。</p><div class="cameras">'+
    ['film','driver','left','center','right',...(q?.shoulder?['shoulder']:[]),'backup','wheel','tire','front','orbit','top',...(q?.ruler?['side']:[])].map(k=>
      '<button data-view="'+k+'" class="'+(s.view===k?'active':'')+'">'+(b.angleNames?.[k]||names[k])+'</button>').join('')+'</div>'+
      (s.view==='top'&&q?.entryDistances?action('near-hero',s.nearHero?'看完整间距':'近看本车','target','alt full')+
        (s.nearHero?'<p class="fine">近看本车所在车道，较远的车辆可能在画面外。</p>':''):'')+
      (s.view==='orbit'?action('orbit-reset','复位环绕视角','back','alt full'):'')+
    (s.view==='film'?action('live','用实时三维锁定此机位','box','alt full'):'')+
      check('lock','锁定自选机位',s.lock)+
      '<p class="fine">自由环绕可拖动旋转，滚轮或双指缩放。锁定后，跳到其他节点仍保留所选角度。</p>'+
      '<details '+(s.settings?'open':'')+'><summary>'+(q?'':'起点、')+'坐姿与外镜设置</summary>'+
      (q?'':range('startX','起点向前',cfg.startX||0,-25,25,' cm',100)+range('startZ','起点向右',cfg.startZ||0,-20,20,' cm',100))+
      range('eyeY','眼点高度',cfg.eyeY||0,-6,8,' cm',100)+range('eyeX','向右移动',cfg.eyeX||0,-7,7,' cm',100)+
      range('eyeZ','向后移动',cfg.eyeZ||0,-7,8,' cm',100)+range('mirrorPitch','镜面上仰',cfg.mirrorPitch||0,-5,5,'°')+
      range('mirrorYaw','镜面外展',cfg.mirrorYaw||0,-6,6,'°')+action('defaults',q?'恢复坐姿与外镜':'恢复起点、坐姿与外镜',null,'alt full')+'</details>'
  if(s.tab==='analysis'&&s.view==='side'&&q?.ruler)return '<div class="between analysis-bar"><h2>后悬侧视</h2>'+
    action('return','回到原镜头','back','alt analysis-back')+action('clear','全部收起',null,'small')+'</div>'+
    '<p>这里只保留本车和墙的剖面。青色量后悬，黄色量车身摆直后车尾至墙的净距。</p>'+
    check('ruler','显示尺寸',s.checks.ruler)+'<div class="reading" id="studyReading"></div>'+
    '<div class="actions">'+action('study-near',q.inspect,'target','primary')+action('top','从上面看','layers')+
    action('compare',q.compare,'compare')+'</div>'
  if(s.tab==='analysis')return '<div class="between analysis-bar"><h2>轨迹与视野</h2>'+
    (s.measureFront&&!s.adjusted&&approach(b)?'':action('return','回到原镜头','back','alt analysis-back'))+
    action('clear','全部收起',null,'small')+'</div>'+
    (q?.shoulder?'<div class="choice">'+(s.diagram?[q.view,'top']:[q.view,'shoulder','driver','top']).map(k=>action('check-'+k,({left:'左镜',right:'右镜',driver:'前方',shoulder:'回头看',top:'俯看'})[k],null,s.view===k?'active':'')).join('')+'</div>':'')+
    (s.measureFront?distancePanel(b,action,s.adjusted,s.pass?.kind==='approach'):'')+
    (s.show&&q?.mark!==false?'<div class="reading"><div class="eyebrow">'+(q?b.goal.short:'选中线角')+' · 水平直线距离</div><strong id="wheelToPoint"></strong><p class="fine" id="mirrorState"></p></div>':'')+
    (q?'<div class="reading" id="studyReading"></div>'+action('study-near',q.inspect||'看最窄的瞬间','target','alt full')+action('compare',q.compare,'compare','alt full'):'')+
    Object.entries(layers).map(([k,v])=>check(k,v,s.checks[k])).join('')+
    '<p class="fine">'+(q?.anchorWheel===2?'蓝色实线是左后轮已驶路段':'青色实线是右后轮已驶路段')+'，虚线是本次剩余路径。橙色虚线标出'+(q?.cornerLabel||'左前角和右后角')+'。粉色区估算正坐时直视及三镜难以看见的地面，未计入转头或倒车影像。</p>'+
    '<div class="actions">'+action('top','从上面看','layers','primary')+action('orbit','绕到车头','box')+'</div>'
  if(s.tab==='compare'){
    const arr=s.variants,focus=s.focus
    const frozen=q?.simultaneous&&arr?.find(c=>c.contact?.id===focus)
    const bodyBounds=frozen&&!frozen.contact.part&&b.objects.some(o=>o.id===focus&&o.car)
    const differenceLabel=frozen?bodyBounds?'外框首次接触':'定格首次接触':'定格差异最大处'
    return '<div class="between compare-head"><span class="eyebrow">'+(q?q.heading:'起打时机实验')+'</span>'+action('return','返回原镜头','back','small')+'</div>'+
      (arr&&q?.entryDistances?entryComparison(arr,focus):'')+'<h3>'+(q?q.compare:'同一起点，换个时机转向')+'</h3><p>'+(q?q.hypothesis:'保持速度计划，接触后停止推算。')+(arr?.some(r=>r.contact)?'橙色圈标出接触处。':'')+'</p>'+
      (q?'':range('shift','提前或推迟',s.offset,10,60,' cm',100))+
      '<div class="choice">'+(q?.simultaneous?['time','distance','event']:['distance','event']).map(v=>action('align-'+v,({time:'相同时刻',distance:'相同路程',event:'相同节点'})[v],null,s.align===v?'active':'')).join('')+'</div>'+
      '<div class="choice targets">'+(q?q.targets:[['east','右侧车身'],['west','左侧车身'],['opposite','对面车头'],['wall','后墙'],['blocks','挡轮器'],['mirrors','两车外镜']]).map(([v,text])=>action('focus-'+v,text,null,focus===v?'active':'')).join('')+'</div>'+
      '<div class="choice layout">'+['并排',...labels(b)].map((v,j)=>action('single-'+j,v,null,s.solo===j?'active':'')).join('')+'</div>'+
      (q?.paired?'<div class="choice">'+action('paired',q.paired.label,'layers')+
       (q.ruler?action('coverage',s.fullRange&&!s.inspect?'看俯视':'看后悬侧视','target'):s.solo?'':action('coverage',s.fullRange?'近看本车':'看完整间距','target'))+'</div>':'')+
      '<div class="choice timings">'+action('delta',differenceLabel,'target')+action('finish',q?.finishLabel||(q?'看最终结果':'看入库结果'),'layers')+'</div>'+
      (focus==='inside'&&s.solo&&s.inspect?'<p class="fine">已移开车壳。黄点量右后轮，虚线是外接框，橙圈标出先触及的车身。</p>':focus==='edge'&&b.objects.find(o=>o.id==='edge')?.wheel===3?'<p class="fine">按路沿上缘高度的轮胎截面计算。局部放大时移开车壳，露出轮胎与路沿。</p>':focus==='edge'?'<p class="fine">读数标出此刻离路沿最近的轮胎。点最小净距可跳到该轮接近路沿的时刻。</p>':focus==='blocks'?(s.solo&&s.inspect?'<p class="fine">靠近挡轮器时，剖视镜头隐藏上方车身，露出胎肩和挡块。</p>':'<p class="fine">车身已淡化。黄点标出轮胎与挡轮器的最近位置。</p>'):focus==='mirrors'?'<p class="fine">分别计算两侧相邻的外镜。黄点标出更近的一对。</p>':'')+
      (s.solo?action('inspect',s.inspect?'看整车':'放大最近点','target','alt full detail'):'')+
      '<div class="between small-header"><span>组别</span><span>当前净距</span><span>最小净距与时刻</span></div>'+
      (arr?arr.map((br,j)=>{
        const near=clearance(br,focus)
        const context=q?.minContext?.(br,focus,near.i)
        const value=money(near.d,focus)+' · '+(near.i/30).toFixed(q?.sceneTime?2:1)+' s'
        return '<div class="between"><strong>'+labels(b)[j]+'</strong><span data-current="'+j+'"></span><button data-do="near-'+j+'">'+
          (context?'<span class="near-caption">'+value+'<small>'+context+'</small></span>':value)+'</button></div>'
      }).join(''):'')+
      '<p id="difference"></p><div id="result"></div>'
  }
  let extra=''
  if(s.quiz)extra='<div class="note"><div class="eyebrow">关掉辅助线，再看一次</div><h3>车尾向右倒，车头哪一角会往外摆？</h3>'+
    (s.answer?'<p>'+(s.answer==='left'?'判断正确。':'留意左前角。')+stateOfLine(s)+'左前角在右镜外。对面车头与它的最小间距约 '+money(b.min.opposite.d)+'。</p>'+(s.adjusted&&!s.canSeeLine?action('resetViewAndFind','恢复示范设置，重新找点','back','alt full'):'')+(s.canSeeLine&&s.view!=='right'?action('quiz-mirror','看这一刻的右镜','eye','alt full'):'')+action('reveal','查看最近时刻','target','primary full'):'<div class="choice">'+action('answer-left','左前角')+action('answer-right','右前角')+'</div>')+'</div>'
  else if(s.picked&&s.visible&&s.sight!=='partial'){
    extra='<div class="note found"><h3>找到了，记住这个折角</h3>'+
      action('top','从上面看','layers','primary full')+
      '<p>切到俯视，看看同一个点和右后轮相距多远。</p>'+
      action('hint',s.show?'隐藏提示':'显示提示','eye','alt full')+'</div>'
  }
  else if((s.picking||s.picked)&&s.view==='right'&&s.sight==='partial')extra='<div class="note"><div class="eyebrow">镜中找点</div><h3>折角只露出一部分</h3><p>此刻两段白线难以分辨。前后拖动几帧，看短线与长线能否同时露出来。</p>'+action('resetViewAndFind','恢复示范设置，重新找点','back','alt full')+'</div>'
  else if((s.picking||s.picked)&&!s.visible&&s.view==='right')extra='<div class="note"><div class="eyebrow">镜中找点</div><h3>这个时刻看不到线角</h3><p>线角可能在镜面之外，或者被立柱或车身挡住。'+(Object.values(cfg).some(Boolean)?'当前起点、坐姿或调镜和示范不同。':'尝试回到刚才的观察时刻。')+'</p>'+action('resetViewAndFind','恢复示范设置，重新找点','back','alt full')+'</div>'
  else if(s.picking||s.picked)extra='<div class="note"><div class="eyebrow">镜中找点</div><h3>'+(s.picked?'找到了，记住这个折角':'点出右侧库口白线的内角')+'</h3><p>'+(s.picked?'切到俯视，看看同一个点和右后轮相距多远。':findTip(s,b))+'</p>'+action('hint',s.show?'隐藏提示':'显示提示','eye','alt full')+'</div>'
  else extra='<div class="note"><div class="between"><span class="eyebrow">'+pad(b.events.indexOf(e)+1)+' / '+pad(b.events.length)+'　'+e.name+'</span><div class="row"><button data-do="lastEvent" title="上一处" aria-label="上一处">'+icon('left')+'</button><button data-do="nextEvent" title="下一处" aria-label="下一处">'+icon('right')+'</button></div></div>'+prompt(s,b,e)+'</div>'
  return '<div class="eyebrow">'+b.place+'　·　低速泊车</div><h1>'+b.name+'</h1><div class="metadata">'+b.car.name+' <span>/</span> 左舵自动挡 <span>/</span> '+stamp(b.duration)+'</div>'+
    extra+'<div class="actions">'+action('find','在右镜中找线角','target',s.picked?'alt':'primary')+
    (b.arrival&&!s.adjusted&&(e.id==='look'||s.picking||s.picked)&&!s.quiz?
      action('arrival',s.pass?.kind==='arrival'?'从头慢放这段':'慢放白线入镜','back'):'')+
    (s.picked&&s.visible&&s.sight!=='partial'?'':action('top','从上面看','layers'))+action('compare','比较起打时机','compare')+
    (s.origin?action('return',s.origin.config&&Object.values(s.origin.config).some(Boolean)&&!s.adjusted?'回到上次调整':'回到原镜头','back'):'')+'</div><hr><div class="actions">'+action('quiz','遮住答案，考考自己','eye')+action('cleanfilm','无标注完整示范','play','small')+'</div>'
}
