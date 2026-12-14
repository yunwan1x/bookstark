import {districtShopThemes as local} from './shop-layout.js';

const minutesPerDay=1440;
const wrap=value=>((value%minutesPerDay)+minutesPerDay)%minutesPerDay;
const allDay=[0,0];
const categoryHours={
  dining:[570,1350],food:[450,1290],cafe:[480,1290],grocery:[420,1320],
  flowers:[480,1230],pharmacy:[480,1395],books:[540,1230],salon:[570,1290],service:[510,1230],
};
const themeHours=new Map([
  [6,[360,1245]],[9,[360,810]],[10,[420,1245]],[15,allDay],[18,allDay],[17,[360,1230]],
  [22,allDay],[36,[990,105]],[39,[480,1275]],
  [local.leiClaypot,[660,70]],[local.leiTea,[690,1350]],[local.leiDeli,[780,45]],
  [local.leiSupper,[1005,120]],[local.leiGrill,[990,135]],[local.leiTable,[675,85]],
  [local.leiCoffee,[735,60]],[local.leiRice,[595,1365]],
  [local.runyuanStudy,[600,1200]],
]);

export const streetGoods=[
  {vendor:'铁板煎饼',name:'鸡蛋煎饼',price:8,color:'#ac573b',hours:[360,870]},
  {vendor:'小笼蒸点',name:'手包小笼',price:10,color:'#987347',hours:[360,870]},
  {vendor:'时令水果',name:'鲜切果盒',price:12,color:'#768445',hours:[480,1290]},
  {vendor:'冰粉凉饮',name:'红糖冰粉',price:8,color:'#44868b',hours:[600,1425]},
  {vendor:'街角咖啡',name:'冰拿铁',price:18,color:'#726052',hours:[450,1290]},
  {vendor:'鲜花小车',name:'当季小花束',price:15,color:'#a77087',hours:[510,1290]},
  {vendor:'炭火烤串',name:'蔬菜烤串',price:5,color:'#924736',hours:[1020,120]},
  {vendor:'旧书小集',name:'一本旧书',price:10,color:'#496879',hours:[570,1305]},
  {vendor:'庐州糖画',name:'手作糖画',price:6,color:'#984e32',hours:[990,45]},
  {vendor:'宁国路夜食',name:'小份麻辣小龙虾',price:24,color:'#953b30',hours:[990,120]},
];

export const signage=['营业中','即将打烊','已打烊','准备营业','全天营业'];
export const shift={open:0,last:1,closed:2,setup:3,always:4};
export const trading=stage=>stage===shift.open||stage===shift.always;

export function shopHours(shop){
  return shop.legacy?allDay:themeHours.get(shop.themeId)??categoryHours[shop.theme.category]??categoryHours.service;
}
export function clockText(minute){
  const value=Math.floor(wrap(minute));
  return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
}
export function hoursText([opens,closes]){
  return opens===closes?'24 小时':clockText(opens)+'–'+(closes<opens?'次日 ':'')+clockText(closes);
}
export function servicePhase([opens,closes],minute){
  if(opens===closes)return shift.always;
  const elapsed=wrap(minute-opens),duration=wrap(closes-opens);
  if(elapsed<duration-20)return shift.open;
  if(elapsed<duration)return shift.last;
  return elapsed>=minutesPerDay-20?shift.setup:shift.closed;
}
export function shopCount(stamps){
  return streetGoods.reduce((n,_,i)=>n+Number(Boolean(stamps&(1<<i))),0);
}
