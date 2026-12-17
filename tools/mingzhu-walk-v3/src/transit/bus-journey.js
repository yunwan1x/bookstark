export function busJourney(bus,getMetro,toast,openPanel){
  const root=document.getElementById('bus-journey');
  const toggle=document.getElementById('bus-journey-toggle');
  const list=document.getElementById('bus-journey-stops');
  const seat=document.getElementById('bus-seat');
  function vehicle(){
    if(bus.aboard)return bus;
    const metro=getMetro();
    return metro?.active?metro:null;
  }
  let route='',last='',buttons=[];
  function close(){
    if(list.hidden)return false;
    list.hidden=true;toggle.setAttribute('aria-expanded','false');return true;
  }
  toggle.onclick=()=>{
    if(close())return;
    if(!vehicle())return;
    openPanel();list.hidden=false;toggle.setAttribute('aria-expanded','true');
  };
  seat.onclick=()=>{if(bus.aboard)bus.sitPassenger();};
  return {close,update(){
    const current=vehicle();
    root.hidden=!current;
    if(!current){close();route=last='';return;}
    const isBus=current===bus;
    const mode=isBus?'bus':'metro';
    if(root.dataset.vehicle!==mode)root.dataset.vehicle=mode;
    if(seat.hidden===isBus)seat.hidden=!isBus;
    if(isBus){
      const disabled=!bus.cabin.seated&&!bus.cabin.canSit,label=bus.cabin.seated?'起身':'坐下';
      if(seat.disabled!==disabled){
        seat.disabled=disabled;seat.title=disabled?'沿过道走到空座旁':'坐下或起身（X）';
      }
      if(seat.textContent!==label)seat.textContent=label;
    }
    if(route!==current.name){
      route=current.name;last='';close();
      list.setAttribute('aria-label',isBus?'选择下车站点':'选择到站提醒');
      buttons=current.stops.map((s,i)=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=s.name;button.dataset.stop=String(i);
        button.onclick=()=>{
          if(vehicle()!==current||!current.reserve(s.id))return;
          const selected=current.status.requestedStop!==null;
          toast(isBus?'已预约下车':selected?'已设置到站提醒':'已取消到站提醒',s.name);
          close();toggle.focus({preventScroll:true});
        };
        return button;
      });
      list.replaceChildren(...buttons);
    }
    const {next,stop,requestedStop}=current.status,signature=[route,next,stop,requestedStop].join('|');
    if(signature===last)return;
    last=signature;
    const stops=current.stops;
    const here=stop>=0?stops[stop].name:'下一站 '+stops[next].name;
    const target=requestedStop!==null?(isBus?'已预约 ':'提醒 ')+stops[requestedStop].name:'';
    toggle.textContent=route+' · '+(target||here);
    buttons.forEach((b,i)=>{
      b.disabled=!current.canReserve(stops[i].id);
      b.setAttribute('aria-pressed',String(i===requestedStop));
      if(i===stop)b.setAttribute('aria-current','location');else b.removeAttribute('aria-current');
    });
  }};
}
