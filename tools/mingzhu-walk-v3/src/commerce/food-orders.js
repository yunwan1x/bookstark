import {dishFor} from './food-menu.js';

const stamp=value=>Number.isSafeInteger(value)&&value>0&&value<9e14?value:0;
const keyOK=value=>typeof value==='string'&&value.length<54&&/^(retail:-?\d+:-?\d+:\d+|luogang-cafe)$/.test(value);
const nameOK=value=>typeof value==='string'&&value.trim().length>0&&value.length<=40;
export const foodSite=shop=>'retail:'+Math.round(shop.x*10)+':'+Math.round(shop.z*10)+':'+shop.themeId;
export const foodOrder=(state,key)=>state.foodOrders?.find(order=>order.key===key)??null;
export const foodNumber=id=>String(id).padStart(3,'0');

function validRow(value){
  if(!value||!keyOK(value.key)||!nameOK(value.name)||!stamp(value.id)||!stamp(value.at)||
    !dishFor(value.menu,value.sku)||!['dine','pack'].includes(value.mode))return null;
  return {key:value.key,name:value.name,id:value.id,menu:value.menu,sku:value.sku,mode:value.mode,at:value.at};
}
export function restoreFood(raw){
  const foodOrders=[],foodReceipts=[],keys=new Set();
  if(Array.isArray(raw?.foodOrders))for(const rawRow of raw.foodOrders){
    const order=validRow(rawRow);
    if(!order||keys.has(order.key))continue;
    keys.add(order.key);foodOrders.push({...order,served:order.mode==='dine'&&rawRow.served===true});
  }
  if(Array.isArray(raw?.foodReceipts))for(const rawRow of raw.foodReceipts.slice(0,8)){
    const receipt=validRow(rawRow);if(receipt)foodReceipts.push(receipt);
  }
  return {foodOrders,foodReceipts,foodSerial:Math.max(stamp(raw?.foodSerial),0,...foodOrders.map(o=>o.id),...foodReceipts.map(o=>o.id))};
}
export const readyAt=order=>order.at+dishFor(order.menu,order.sku).prep;

export function foodTransaction(state,action){
  const current=foodOrder(state,action.key),at=stamp(action.at);
  if(!at)return null;
  if(action.kind==='food-pay'){
    const next=validRow({...action,id:state.foodSerial+1});
    if(current||!next)return null;
    const {price}=dishFor(next.menu,next.sku);
    if(state.cash<price)return null;
    return {...state,cash:state.cash-price,foodSerial:next.id,foodOrders:[...state.foodOrders,{...next,served:false}]};
  }
  if(!current||current.id!==action.id||current.menu!==action.menu||at<readyAt(current))return null;
  if(action.kind==='food-collect'&&!current.served&&current.mode==='dine'){
    const foodOrders=state.foodOrders.map(order=>order===current?{...order,served:true}:order);
    return {...state,foodOrders};
  }
  if(action.kind==='food-collect'&&current.mode==='pack'||action.kind==='food-eat'&&current.served){
    return {...state,foodOrders:state.foodOrders.filter(order=>order!==current),
      foodReceipts:[validRow(current),...state.foodReceipts].slice(0,8)};
  }
  return null;
}
