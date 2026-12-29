import {FPS} from '../model/vehicle.js'
import {pad,stamp} from './panels.js'

const $=selector=>document.querySelector(selector)
const frameLabel=i=>stamp(i/FPS)+'.'+pad(Math.round(i%FPS*100/FPS))
export function interval(s,record,notify,stop,seek,play){
  let a=null,b=null
  const toggle=on=>{
    $('#loopTools').hidden=!on
    $('#region').setAttribute('aria-expanded',String(on))
  }
  function draw(){
    const n=record().last
    const band=$('#loopBand')
    const current=s.loop||((a!=null&&b!=null)?[a,b]:null)
    $('#setIn').textContent=a===null?'设起点 A':'A '+frameLabel(a)
    $('#setOut').textContent=b===null?'设终点 B':'B '+frameLabel(b)
    $('#beginLoop').disabled=a===null||b===null||a>=b
    $('#repeat').setAttribute('aria-pressed',String(!!s.loop))
    $('#repeat').title=s.loop?'停止循环 '+frameLabel(s.loop[0])+' – '+frameLabel(s.loop[1]):'循环本段'
    band.hidden=!current
    if(current){
      band.style.left=(current[0]/n*100)+'%'
      band.style.width=((current[1]-current[0])/n*100)+'%'
      band.classList.toggle('enabled',!!s.loop)
    }
  }
  function mark(isStart){
    stop();toggle(true)
    if(isStart){
      if(s.i>=record().last)return notify('请选择结束前的画面。')
      a=s.i
      if(b!=null&&b<=a)b=null
    }else{
      if(a===null)a=0
      if(s.i<=a)return notify('终点要晚于起点，请将时间条往后拖。')
      b=s.i
    }
    s.loop=null;draw()
  }
  function clear(close=false){
    a=b=s.loop=null
    if(close)toggle(false)
    draw()
  }
  $('#region').onclick=()=>toggle($('#loopTools').hidden)
  $('#setIn').onclick=()=>mark(true)
  $('#setOut').onclick=()=>mark(false)
  $('#beginLoop').onclick=()=>{
    if(a==null||b==null||b<=a)return
    stop();s.loop=[a,b];seek(a);draw();play()
  }
  $('#clearLoop').onclick=()=>clear()
  return {mark,draw,clear}
}
