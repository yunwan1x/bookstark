import {FPS} from '../model/vehicle.js'
import {stamp,pad} from './panels.js'

// Time and position only survive in this open reader. No storage access
// is needed in a sandboxed, disconnected BookStark iframe.
export function directory(courses,record,current,history){
  const rows=courses.map((item,i)=>{
    const on=item.id===record.id
    const moment=on?current:history.get(item.id)?.i
    const state=on?'正在学':moment?'继续':'开始'
    const offset=moment?' · '+stamp(moment/FPS)+'.'+pad(Math.round(moment%FPS*100/FPS)):''
    return '<button data-course="'+item.id+'" class="course-entry"'+(on?' aria-current="true"':'')+'>'+
      '<span class="sequence">'+pad(i+1)+'</span><span class="course-heading"><strong>'+item.name+
      '</strong><small>'+item.place+'　'+state+offset+'</small><span>'+item.objective+'</span></span>'+
      '<span aria-hidden="true" class="course-go">›</span></button>'
  }).join('')
  return '<div class="course-list">'+rows+'</div><button id="replayCourse" class="alt full">从头重看本课</button>'
}
export function showTimeline(record){
  const $=id=>document.getElementById(id)
  $('scrub').max=record.last
  $('currentCourse').textContent=record.place+' · '+record.name
  $('shortCourse').textContent=record.name
  $('courseSwitch').setAttribute('aria-label','课程目录，'+record.place+record.name)
  $('chapters').innerHTML=record.events.map(e=>'<button data-event="'+e.id+'"><small>'+stamp(e.t)+'</small> '+e.name+'</button>').join('')
  $('marks').innerHTML=record.events.slice(1).map(e=>'<span style="left:'+e.t/record.duration*100+'%"></span>').join('')
}
