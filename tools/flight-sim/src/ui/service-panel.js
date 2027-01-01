import {cabinView} from '../sim/cabin-views.js'
import {dimming,zones,lights,beltModes,exitModes,emergencyStatus,announcements,announcementNames,seatBelts,emergencyOn,servicePower} from '../sim/cabin.js'

const buttons=(attr,labels,code=i=>i)=>labels.map((name,i)=>
  '<button data-'+attr+'="'+code(i)+'">'+name+'</button>').join('')
const row=(...parts)=>'<div class="serviceRow">'+parts.join('')+'</div>'
const lampRow=(name,i)=>row('<span>'+name+'</span>',buttons('cabin',lights,j=>'lighting:'+(i*4+j)))

export function servicePanel(el,operate,observe){
  let zone=0,station='',aircraft,previous
  el.innerHTML=
    '<div class="serviceTitle"><strong>客舱观察</strong><small></small><button id="swapWindow" hidden>换侧</button><button id="foldService" aria-expanded="true">收起</button></div>'+
    row(buttons('zone',[...zones,'上层','头等','左窗','右窗']))+
    '<div class="cabinState"></div>'+
    '<div class="serviceWarning" role="status" hidden></div>'+
    row(buttons('station',['驾驶舱','乘务面板'],i=>i?'crew':'pilot'))+
    '<section class="pilotService" id="pilotService" hidden>'+
    row('<button data-cabin="belts"></button><button data-cabin="emergency"></button>')+
    '<h4>呼叫乘务员</h4>'+row(buttons('cabin',[...zones,'全舱'],i=>'call:'+i))+
    '<h4>全舱广播</h4>'+row(buttons('cabin',announcementNames.slice(0,4),i=>'pa:'+i))+
    '</section><section class="crewService" id="crewService" hidden><h4>分区照明</h4>'+zones.map(lampRow).join('')+
    row('<span>上层</span>',buttons('cabin',lights,j=>'upperLight:'+j))+
    '<h4>乘务应答</h4>'+row(buttons('cabin',zones,i=>'ack:'+i),'<button data-cabin="crewEmergency">应急灯</button>')+
    '</section>'
  const all=[...el.querySelectorAll('button')]
  const query=selector=>el.querySelector(selector)
  const lamp=query('small')
  function select(button,state){
    button.setAttribute('aria-pressed',state?'true':'false')
  }
  function fold(value){
    const toggle=query('#foldService')
    toggle.setAttribute('aria-expanded',String(!value))
    toggle.textContent=value?'展开':'收起'
    el.classList.toggle('folded',value)
  }
  function draw(a){
    if(aircraft!==a){aircraft=a;station='';zone=0;previous=null;fold(false)}
    const c=a.system.cabin,power=servicePower(a),lit=seatBelts(a),emergency=emergencyOn(a)
    const seat=cabinView(a.model,zone),i=zone===3?3:seat.zone
    const setting=i===3?c.upperLight:c.levels[i]
    // Only update the title while dimming. Do not rebuild the live call
    // indicators or touch the focused control on every animation frame.
    const value=power&&dimming(c,i)?Math.round(c.output[i]*100)+'%':lights[setting]
    const label=power?'顶灯 · '+value:'客舱电源断开'
    if(lamp.textContent!==label)lamp.textContent=label
    const signature=[zone,station,power,emergencyStatus(a),c.belts,c.emergency,lit,emergency,c.crewEmergency,...c.calls,...c.levels,c.upperLight,c.message].join()
    if(signature===previous)return
    previous=signature
    query('#swapWindow').hidden=!seat.side
    query('#swapWindow').textContent=seat.side<0?'看右窗':'看左窗'
    query('strong').textContent=seat.side?(seat.side<0?'左侧舷窗':'右侧舷窗'):'客舱观察'
    const warning=query('.serviceWarning')
    warning.hidden=!c.crewEmergency&&power&&c.emergency!==0
    warning.textContent=c.crewEmergency||!power?'应急照明 · '+emergencyStatus(a):'应急照明未预位'
    query('.pilotService').hidden=station!=='pilot'
    query('.crewService').hidden=station!=='crew'
    query('.cabinState').innerHTML=['安全带','应急灯','乘务呼叫'].map((title,i)=>
      '<span class="'+([lit,emergency,c.calls[seat.zone]][i]?'lit':'')+'">'+title+'</span>').join('')
    query('[data-cabin="belts"]').textContent='安全带 · '+beltModes[c.belts]
    query('[data-cabin="emergency"]').textContent='应急灯 · '+exitModes[c.emergency]
    for(const button of all){
      const d=button.dataset
      if(d.zone)select(button,+d.zone===zone)
      if(d.station){
        button.setAttribute('aria-controls',d.station+'Service')
        button.setAttribute('aria-expanded',String(d.station===station))
      }
      if(!d.cabin)continue
      const [key,index]=d.cabin.split(':'),n=Number(index)
      if(key==='upperLight')select(button,power&&c.upperLight===n)
      if(key==='lighting')select(button,power&&c.levels[Math.floor(n/4)]===n%4)
      if(key==='call'||key==='ack')select(button,n===3?c.calls.every(Boolean):c.calls[n])
      if(key==='pa')select(button,n===c.message)
      if(key==='crewEmergency')select(button,c.crewEmergency)
    }
  }
  el.addEventListener('click',e=>{
    const d=e.target.dataset
    if(!aircraft||el.hidden||el.inert||aircraft.ended)return
    if(e.target.id==='foldService')fold(!el.classList.contains('folded'))
    if(e.target.id==='swapWindow'){zone=zone===5?6:5;observe(zone)}
    if(d.zone){
      zone=+d.zone
      observe(zone)
      if(zone>=5){
        fold(true)
        query('#swapWindow').focus({preventScroll:true})
      }
    }
    if(d.station)station=d.station===station?'':d.station
    if(d.cabin){
      const [key,value]=d.cabin.split(':')
      operate(key,value===undefined?undefined:Number(value))
    }
    draw(aircraft)
  })
  return {draw,open(a){draw(a);el.hidden=false;observe(zone)}}
}

export function showPA(el,a,visible){
  const c=a.system.cabin
  el.hidden=!visible||c.remaining<=0
  if(!el.hidden){
    const line='客舱广播　'+announcements[c.message]
    if(el.textContent!==line)el.textContent=line
  }
}
