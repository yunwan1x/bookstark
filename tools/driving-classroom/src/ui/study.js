import {icon} from './icons.js'
import {clearance} from '../model/measures.js'
import {money} from './overlays.js'
export const labels=c=>c.branchLabels||['基准','提前','推迟']
export function studyCard(s,b,e,action,pad,stamp){
  const q=b.study
  const pair=(a,b)=>'<div class="choice">'+a+b+'</div>'
  const replay=action('return','回到原镜头','back')
  const jump=(key,name,hot=false)=>action(key,name,'target',hot?'primary full':'alt full')
  const nav='<div class="between"><span class="eyebrow">'+pad(b.events.indexOf(e)+1)+' / '+pad(b.events.length)+'　'+e.name+'</span><div class="row"><button data-do="lastEvent" title="上一处" aria-label="上一处">'+icon('left')+'</button><button data-do="nextEvent" title="下一处" aria-label="下一处">'+icon('right')+'</button></div></div>'
  let content=nav+'<h3>'+e.look+'</h3><p>'+e.see+e.effect+'</p>'
  if(s.quiz){
    content='<div class="eyebrow">再看一遍，想一想</div><h3>'+q.question+'</h3>'
    if(s.answer){
      content+='<p>'+(Number(s.answer)===q.answer?'判断正确。':'再看这个细节。')+q.why+'</p>'+
        jump('study-near',q.inspect||'俯看最窄的瞬间',true)
    }else content+=pair(...q.answers.map((text,i)=>action('answer-'+i,text)))
  }else if(s.picking||s.picked){
    content='<div class="eyebrow">找观察点</div><h3>'+(s.picked?'找到了':b.goal.label)+'</h3>'
    content+=!s.visible?'<p>这时目标已被挡住或移出视野。回到观察点再看。</p>'+jump('resetViewAndFind','回到示范观察点'):
      '<p>'+(s.picked?q.confirm:q.tip)+'</p>'+action('hint',s.show?'隐藏提示':'显示提示','eye','alt full')
  }else if(e.id===(q.detailEvent||'mirror')){
    content+='<div class="reading" id="studyReading"></div>'+jump('study-near',q.inspect||'看最窄的瞬间')
  }
  return '<div class="eyebrow">'+b.place+'　·　'+(q.category||'低速泊车')+'</div><h1>'+b.name+'</h1><div class="metadata">'+b.car.name+' <span>/</span> 左舵自动挡 <span>/</span> '+stamp(b.duration)+'</div>'+
    '<div class="note">'+content+'</div><div class="actions">'+
    action('find',q.find,'target',s.picked?'alt':'primary')+action('top','从上面看','layers',s.picked?'primary':'alt')+
    action('compare',q.compare,'compare')+(s.origin?replay:'')+'</div><hr><div class="actions">'+
    action('quiz','遮住答案，考考自己','eye')+action('cleanfilm','无标注完整示范','play','small')+'</div>'
}
export function studyReading(b,i){
  const q=b.study
  if(q.reading)return q.reading(b,i,money)
  const g=clearance(b,q.focus,i)
  return '<div class="eyebrow">本帧至右柱的净距</div><p>车身外接框　'+money(g.body)+'<br>外后视镜　　　'+money(g.mirror)+'</p>'
}
