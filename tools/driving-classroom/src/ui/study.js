import {icon} from './icons.js'
import {clearance} from '../model/measures.js'
import {money} from './overlays.js'
export const labels=c=>c.branchLabels||['基准','提前','推迟']
export function studyCard(s,b,e,action,pad,stamp){
  const q=section(b,s.i,s.quiz||s.picked)
  const pair=(a,b)=>'<div class="choice">'+a+b+'</div>'
  const replay=action('return','回到原镜头','back')
  const jump=(key,name,hot=false)=>action(key,name,'target',hot?'primary full':'alt full')
  const nav='<div class="between"><span class="eyebrow">'+pad(b.events.indexOf(e)+1)+' / '+pad(b.events.length)+'　'+e.name+'</span><div class="row"><button data-do="lastEvent" title="上一处" aria-label="上一处">'+icon('left')+'</button><button data-do="nextEvent" title="下一处" aria-label="下一处">'+icon('right')+'</button></div></div>'
  let content=nav+'<h3>'+e.look+'</h3><p>'+e.see+e.effect+'</p>'
  if(s.quiz){
    content='<div class="eyebrow">'+(q.fixedQuiz?'示范坐姿与镜面 · ':'')+'再看一遍，想一想</div><h3>'+q.question+'</h3>'
    if(s.answer){
      content+='<p>'+(Number(s.answer)===q.answer?'判断正确。':'再看这个细节。')+q.why+'</p>'+
        jump('study-near',q.quizProof?.inspect||q.inspect||'俯看最窄的瞬间',true)
    }else content+=pair(...q.answers.map((text,i)=>action('answer-'+i,text)))
  }else if(s.picking||s.picked){
    content=s.picked&&s.visible?'<h3>找到了</h3>'+action('top','从上面看','layers','primary full'):
      '<div class="eyebrow">找观察点</div><h3>'+b.goal.label+'</h3>'
    content+=!s.visible?'<p>这时目标已被挡住或移出视野。回到观察点再看。</p>'+jump('resetViewAndFind','回到示范观察点'):
      '<p>'+(s.picked?q.confirm:q.tip)+'</p>'+action('hint',s.show?'隐藏提示':'显示提示','eye','alt full')
  }else if(e.id===(q.detailEvent||'mirror')||q.detailEvents?.includes(e.id)){
    content+='<div class="reading" id="studyReading"></div>'+jump('study-near',q.inspect||'看最窄的瞬间')
  }
  if(!s.quiz&&!s.picking&&!s.picked&&q.posture?.events.includes(e.id)){
    const buttons=items=>'<div class="choice">'+items.map(([key,label])=>
      action('posture-'+key,label)).join('')+'</div>'
    content+='<div class="posture"><div class="eyebrow">同一刻换机位</div>'+
      buttons(q.posture.views)+buttons(q.posture.moments)+'</div>'
  }
  const revisit=!s.quiz&&!s.picking&&!s.picked&&(q.along||q.correction)
  const shortcut=revisit?'<div class="revisit">'+
    (q.along?action('study-along','同一刻看白车','eye','primary'):action('study-correction','慢看方向修正','play','primary'))+
    (s.origin?action('return','回原镜头','back'):'')+'</div>':''
  return shortcut+'<div class="eyebrow">'+b.place+'　·　'+(q.category||'低速泊车')+'</div><h1>'+b.name+'</h1><div class="metadata">'+b.car.name+' <span>/</span> 左舵自动挡 <span>/</span> '+stamp(b.duration)+'</div>'+
    '<div class="note'+(s.picked&&s.visible?' found':'')+'">'+content+'</div><div class="actions">'+
    action('find',q.find,'target',s.picked?'alt':'primary')+(s.picked&&s.visible?'':action('top','从上面看','layers'))+
    (q.pause?action('study-pause',q.pause.label,'pause'):'')+action('compare',q.compare,'compare')+(s.origin&&!revisit?replay:'')+'</div><hr><div class="actions">'+
    action('quiz','遮住答案，考考自己','eye')+action('cleanfilm','无标注完整示范','play','small')+'</div>'
}
// A moment occupies exactly one sample. Keep each button under the
// learner's finger when playing and stepping within the same chapter.
export function displayPosture(root,posture,events,i,camera){
  for(const button of root.querySelectorAll('button[data-do^="posture-"]')){
    const id=button.dataset.do.slice(8)
    const view=posture.views.some(([key])=>key===id)
    const on=view?id===camera:events[id]===i
    if(on!==button.classList.contains('active')){
      button.classList.toggle('active',on)
      if(on)button.setAttribute('aria-current',view?'true':'time')
      else button.removeAttribute('aria-current')
    }
  }
}
// The question changes through a lesson. Picked mirror observations
// retain their original reference even when the user scrubs past a cut.
export function section(b,i,picked=false){
  const q=b.study
  if(!q?.sections||picked)return q
  const event=b.events.findLast(e=>b.eventIndex[e.id]<=i)
  const change=q.sections[event?.id]
  return change?{...q,...change}:q
}
export function studyReading(b,i,picked=false,config={},lens){
  const q=section(b,i,picked)
  if(q.reading)return q.reading(b,i,money,q.focus,config,lens)
  const g=clearance(b,q.focus,i)
  return '<div class="eyebrow">本帧至右柱的净距</div><p>车身外接框　'+money(g.body)+'<br>外后视镜　　　'+money(g.mirror)+'</p>'
}
