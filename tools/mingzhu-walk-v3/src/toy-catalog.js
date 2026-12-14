export const toys=[
  {id:'flare',name:'琥珀号机甲',kind:'mech',color:'#ffa533',price:38},
  {id:'tide',name:'潮汐号机甲',kind:'mech',color:'#53c3db',price:42},
  {id:'rabbit',name:'草莓兔',kind:'rabbit',color:'#ff929b',price:12},
  {id:'panda',name:'团子熊猫',kind:'panda',color:'#f7efdc',price:15},
  {id:'bus',name:'青柠小巴',kind:'van',color:'#91ca59',price:8},
  {id:'rocket',name:'星环火箭',kind:'rocket',color:'#fc7052',price:18},
];
export function restoreToys(saved){
  const collection=[];
  if(Array.isArray(saved))for(const record of saved){
    const toy=toys.find(t=>t.id===record?.id);
    if(!toy||collection.some(v=>v.id===toy.id))continue;
    const slot=record.slot;
    collection.push({id:toy.id,alt:toy.kind==='mech'&&record.alt===true,
      slot:Number.isInteger(slot)&&slot>=0&&slot<3&&!collection.some(v=>v.slot===slot)?slot:null});
  }
  return collection;
}
export function toyTransaction(state,action){
  const toy=toys.find(item=>item.id===action.id);
  if(!toy)return null;
  const collection=restoreToys(state.toys),current=collection.find(v=>v.id===toy.id);
  const next={...state,toys:collection};
  if(action.kind==='toy-buy'){
    if(current||state.cash<toy.price)return null;
    next.cash-=toy.price;collection.push({id:toy.id,slot:null,alt:false});
  }else if(!current)return null;
  else if(action.kind==='toy-transform'&&toy.kind==='mech')current.alt=!current.alt;
  else if(action.kind==='toy-display'&&current.slot===null){
    const slot=[1,0,2].find(s=>!collection.some(v=>v.slot===s));
    if(slot===undefined)return null;
    current.slot=slot;
  }else if(action.kind==='toy-carry'&&current.slot!==null)current.slot=null;
  else return null;
  return next;
}
