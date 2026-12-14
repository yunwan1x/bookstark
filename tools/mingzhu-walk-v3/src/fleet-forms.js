// One entry per silhouette. The key identifies geometry, not paint, a roof kit
// or a different plate. Positive z is the nose. Distances are in metres.
// Roof height, windscreen top Z, last roof station, rear glass foot,
// top half-width, D-pillar width, body mass delta, roof equipment.
export const roofs={
  coupe:[1.375,.16,-.71,-1.61,.618,.24,-90,'lip'],
  lift:[1.51,.36,-1.23,-1.83,.67,.23,32,'fin'],
  estate:[1.553,.38,-1.76,-2.055,.711,.13,86,'rail'],
  shuttleVan:[1.72,.65,-1.65,-1.96,.731,.25,172,'sliding'],
  cross:[1.596,.27,-1.08,-1.97,.687,.33,-85,'fin'],
  trail:[1.85,.67,-1.87,-2.058,.806,.14,198,'basket'],
  mpv:[1.904,.68,-1.789,-2.067,.787,.16,221,'sliding'],
  pickup:[1.794,.57,-.894,-1.112,.769,.121,225,'bed'],
  panel:[2.117,.596,-1.93,-2.071,.808,.152,230,'solid'],
  camper:[1.922,.588,-1.897,-2.075,.804,.13,452,'tent'],
};
export const forms={
  sedan:['sedan','coupe','lift','estate','shuttleVan'],
  suv:['suv','cross','trail','mpv','pickup','panel','camper'],
  truck:['box','chill','curtain','parcel','stake','cage','tipper','water','rescue','mixer','freightSemi','curtainSemi','containerSemi'],
  bus:['bus','rapid','coach'],
};
export const titles={
  sedan:'流线轿跑',coupe:'双门轿跑',lift:'掀背轿车',estate:'旅行车',shuttleVan:'紧凑 MPV',
  suv:'城市 SUV',cross:'轿跑 SUV',trail:'越野车',mpv:'商务 MPV',pickup:'双排皮卡',panel:'高顶厢式车',camper:'升顶房车',
  freightSemi:'解放风格 · 厢式半挂',curtainSemi:'解放风格 · 侧帘半挂',containerSemi:'解放风格 · 集装箱半挂',
  truck:'货车',box:'厢式货车',chill:'冷藏车',curtain:'侧帘车',parcel:'快递卷帘车',stake:'栏板货车',
  cage:'仓栅货车',tipper:'自卸车',water:'洒水车',rescue:'平板清障车',mixer:'混凝土搅拌车',
  bus:'城市公交',rapid:'快速公交',coach:'通勤客车',shuttle:'社区接驳车',sport:'烈焰超跑',hatch:'两厢车',scooter:'电动车',
};
export const isBox=form=>forms.truck.indexOf(form)>=0&&forms.truck.indexOf(form)<4;
export const trailers={freightSemi:13,curtainSemi:13,containerSemi:12.192};
const rigidCount=forms.truck.length-Object.keys(trailers).length;
const loads={freightSemi:18600,curtainSemi:16300,containerSemi:20900,box:0,chill:640,curtain:-230,parcel:-450,stake:-480,cage:70,tipper:2480,water:3100,rescue:570,mixer:3690};
export function chooseForm(model,seed,opts){
  const list=forms[model];
  if(!list)return model;
  if(list.includes(opts.form))return opts.form;
  if(opts.personal||opts.customRoof)return list[0];
  if(opts.taxi||opts.service==='出租')return model==='sedan'&&seed%3===0?'shuttleVan':model;
  if(model==='suv'&&opts.service==='医疗转运')return 'panel';
  if(opts.service==='巡检'||opts.service==='巡修')return model==='suv'?'trail':model;
  if(model==='truck'&&opts.service)return ({'商超配送':'chill','快递':'parcel','城际货运':'curtain'})[opts.service]??'box';
  if(model==='truck'&&opts.fleetNumber==null)return list[seed%rigidCount];
  if(model==='bus'||model==='truck')return list[(opts.fleetNumber??seed)%list.length];
  // Fewer specialty vehicles than everyday commuter vehicles.
  const pool=model==='suv'?[0,0,0,0,0,1,1,2,2,3,3,4,5,6]:[0,0,0,0,1,2,2,3,4];
  return list[pool[(seed>>>12)%pool.length]];
}
export function bodyMass(form){return loads[form]??roofs[form]?.[6]??0}
export function personalCars(base){
  const paints=[0x87293e,0x91cfc8,0x38665d,0xe6dbbf,0x734ca4,0xb97737,0x364c70,0x447482,0xe5eee9,0x9f664c];
  return Object.keys(roofs).map((form,i)=>{
    const model=forms.sedan.includes(form)?base[0]:base[1];
    return {...model,form,name:titles[form],short:titles[form],plate:'皖A·'+(model===base[0]?'D':'H')+(i+(model===base[0]?21783:5173)),color:paints[i]};
  });
}
