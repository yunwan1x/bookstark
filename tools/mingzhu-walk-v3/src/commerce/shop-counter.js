import {day} from '../gameplay/daily-life.js';
import {servicePhase,trading,signage,hoursText,clockText} from './city-commerce.js';
import {goods} from './tenants.js';
export function shopStatus(t){
 const phase=servicePhase(t.hours,day.minute);
 return {open:trading(phase),text:signage[phase]+' · '+hoursText(t.hours)};
}
export function counter(t,dispatch){
 if(document.querySelector('.mz-counter'))return;
 const panel=document.createElement('dialog');panel.className='mz-counter';panel.setAttribute('aria-label',t.name);
 panel.style.setProperty('--ink',t.tone);
 const add=(parent,tag,text)=>{
  const node=document.createElement(tag);node.textContent=text??'';parent.append(node);return node;
 };
 const head=add(panel,'header');
 add(head,'strong',t.name);
 const back=add(head,'button','返回');back.onclick=()=>panel.close();
 const status=add(panel,'p'),rows=add(panel,'section');
 const info=add(panel,'output');info.setAttribute('aria-live','polite');
 const pack=add(panel,'details'),label=add(pack,'summary'),list=add(pack,'div');
 const buttons=t.items.map(item=>{
  const button=add(rows,'button');
  add(button,'span',item.name);add(button,'b','购买  ¥'+item.price);
  button.dataset.sku=item.id;
  button.onclick=()=>{
   if(!shopStatus(t).open)return refresh('已停止售卖');
   if(dispatch.state.cash<item.price)return refresh('余额不足');
   if((dispatch.state.cityLife.bag[item.id]??0)>=99)return refresh('这件商品已达携带上限');
   const ok=dispatch.building({service:'purchase',item:item.id});
   refresh(ok?'已装入购物袋 · '+item.name:'付款未完成，请重试');
  };
  return button;
 });
 function refresh(message){
  const {open,text}=shopStatus(t),{cash,cityLife:{bag}}=dispatch.state;
  status.textContent=clockText(day.minute)+'　'+text;
  buttons.forEach(b=>b.disabled=!open);
  info.textContent=(message??(open?'请选择商品':'休息中'))+'　·　余额 ¥'+cash;
  label.textContent='我的购物袋　'+Object.values(bag).reduce((a,b)=>a+b,0)+' 件';
  list.replaceChildren();
  for(const [id,n] of Object.entries(bag))add(list,'p',goods.get(id).name+' × '+n);
 }
 panel.onkeydown=e=>e.stopPropagation();
 panel.onclose=()=>{clearInterval(timer);panel.remove();};
 document.body.append(panel);refresh();panel.showModal();
 let previous=day.minute;
 const timer=setInterval(()=>{if(!panel.isConnected){clearInterval(timer);return;}
  if(servicePhase(t.hours,previous)!==servicePhase(t.hours,day.minute))refresh();previous=day.minute;
 },500);
 return panel;
}
