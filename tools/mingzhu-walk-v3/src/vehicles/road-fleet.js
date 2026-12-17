// Models use metres. These are game tuning values, not manufacturer data.
// One identity for a distant proxy, street shell, borrowed car and cockpit.
import {chooseForm,bodyMass,isBox,trailers,roofs,titles} from './fleet-forms.js';
export {personalCars,forms,roofs,titles,trailers} from './fleet-forms.js';
const makes=[
  ['星澜','SL','#77e0df',0x3c6463],['庐驰','LC','#9fc9ff',0x424f65],
  ['江岳','JY','#ffc277',0x815f43],['云帆','YF','#91e4ab',0x395b52],
];
const classes={
  // mass, chassis pitch, drive acceleration, approximate sill and waist
  sedan:[1490,1,1,.265,.93],suv:[1880,1.16,.94,.32,1.11],
  sport:[1470,.71,1.12,.21,.8],hatch:[1230,.88,1.04,.26,.89],
  bus:[11700,1.28,.56,.44,1.474],shuttle:[7200,1.17,.64,.56,1.365],
  truck:[4160,1.2,.73,.94,3.046],scooter:[118,.6,.74,0,1],
};
export function roadProfile(plate,kind,opts={}){
  const model=({saloon:'sedan',utility:'suv',taxi:'sedan'})[kind]??kind;
  let seed=2166136261;
  for(const ch of String(plate))seed=Math.imul(seed^ch.charCodeAt(0),16777619);
  seed=(seed^(seed>>>16))>>>0;
  const [kg,roll,torque,sill,waist]=classes[model]??classes.sedan;
  const transit=model==='bus'||model==='shuttle',freight=model==='truck';
  const taxi=kind==='taxi'||!!opts.taxi;
  const form=chooseForm(model,seed,{...opts,taxi});
  const trailer=trailers[form],tools=freight&&!isBox(form)&&!trailer;
  const service=opts.service||(taxi?'出租':transit?'公交':freight?titles[form]:'');
  const [make,code,accent,trim]=makes[(seed>>>5)%makes.length];
  const green=opts.electric??/[DF]\d{5}$/.test(plate);
  const drive=transit||model==='scooter'?'纯电':green?(seed%4?'纯电':'插混'):freight?'柴油':'燃油';
  const axle=freight||transit||model==='sport'?'后驱':model==='suv'&&seed%3?'四驱':'前驱';
  const ev=drive==='纯电',hybrid=drive==='插混',awd=axle==='四驱';
  const kit=(service==='巡检'||service==='巡修')?'beacon':service==='医疗转运'?'medic':taxi?'taxi':
    roofs[form]?'':model==='suv'&&seed%3!==0?'rack':!opts.personal&&model==='sedan'&&seed%7===0?'lip':'';
  const campaign=transit||freight||(!opts.personal&&!service&&['sedan','hatch','suv'].includes(model)&&seed%6===1);
  const paintMode=tools?(form==='rescue'?8:3):campaign?0:taxi?1:service==='医疗转运'?7:service==='巡检'||service==='巡修'?8:
    opts.personal?({sedan:4,sport:5,suv:3})[model]??2:2+(seed>>>8)%5;
  const scheme=['全车联名','翡翠银翼','极光渐变','破风','流星','双竞速线','棱镜','医疗转运','工程巡检'][paintMode];
  return {plate,model,form,title:titles[form],make:trailer?'解放风格':make,code:trailer?'6×4':code,accent,trim,drive,axle,kit,service,scheme,trailer,
    style:[paintMode,(seed>>>16)%6,opts.personal?1:0],wrapped:model!=='scooter',sill,waist,
    mass:kg+bodyMass(form)+(ev?160:hybrid?94:0)+(awd?74:0),roll,
    torque:trailer?.54:torque*(1-Math.max(-.08,bodyMass(form)/kg)*.25)*(ev?1.08:hybrid?1.04:1),grip:awd?.81:axle==='后驱'?1.08:1,
    regen:ev?1.17:hybrid?1.09:1,temper:(seed>>>10)%3,seed};
}
// A single extra traffic role is selected on eligible streets. Preserve
// the pedestrian, taxi and neighbourhood populations and the visible cap.
export function districtRole(zone,role,id,minute){
  if(role!=='sedan'&&role!=='suv')return role;
  const shift=((Math.imul(id,0x9e3779b1)>>>12)%24);
  if(zone==='works'&&shift<9)return 'utility';
  if((zone==='business'||zone==='mixed')&&shift<(minute>=350&&minute<1100?3:1))return 'utility';
  if((zone==='park'||zone==='lake')&&shift===0)return 'utility';
  return role;
}
// Keep a driver's purpose for the trip. Do not reroll at tile boundaries.
export function dutyFor(zone,role,id,minute){
  if(role==='taxi')return {service:'出租',trip:'接送',goal:'business'};
  if(role==='utility'){
    const jobs=zone==='works'?['tipper','mixer','tipper','water','stake','mixer']:
      zone==='industry'?['box','curtain','cage','chill','stake','rescue','parcel','curtain']:
      zone==='park'||zone==='lake'?['water','stake']:['chill','box','parcel','parcel','rescue','box'];
    const form=jobs[id%jobs.length];
    const service=({chill:'商超配送',parcel:'快递',curtain:'城际货运',tipper:'土方运输',mixer:'混凝土运输',water:'道路洒水',rescue:'道路救援'})[form]??'货运';
    const municipal=form==='water'||form==='rescue';
    const goal=municipal?zone:form==='parcel'||form==='chill'?'business':'industry';
    return {service,form,trip:municipal?'市政服务':'送货',goal};
  }
  if(zone==='hospital'&&id%4===0)return {service:'医疗转运',trip:'转运',goal:'hospital'};
  if(['works','industry','park'].includes(zone)&&id%5===0)return {service:'巡检',trip:'巡检',goal:zone};
  const home=minute>=990||minute<335;
  return {service:'',trip:home?'返家':minute<555?'上班':id%3?'办事':'休闲',
    goal:home?'home':minute<555?'business':id%3?'mixed':'park'};
}
export function propulsion(spec,speed,wet){
  if(!spec)return 1-wet*.2;
  const boost=spec.drive==='纯电'?1.12-.19*Math.min(1,Math.max(0,speed)/38):1;
  return spec.torque*boost*(1-.20*wet*spec.grip);
}

// Each compatible accessory is batched once per renderer. No geometry is
// allocated on a frame or per paint combination.
const kits=new WeakMap();
export function fitGear(T,root,profile,customRoof=false){
  const k=customRoof?'':profile.kit;
  const old=root.children.find(o=>o.userData.roofKit);
  const height=roofs[profile.form]?.[0]??(profile.model==='suv'?1.724:1.44);
  if(old?.userData.roofKit===k&&old.userData.mount===height)return;
  if(old)root.remove(old);
  if(!k)return;
  let shelf=kits.get(T);if(!shelf)kits.set(T,shelf=new Map());
  const key=k+'/'+height;
  if(!shelf.has(key)){
    const cabin=height;
    const points=[],colours=[];
    function block(x,y,z,w,h,l,hex){
      const c=new T.Color(hex);
      for(const order of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]){
        for(const j of [0,1,2,0,2,3]){
          const i=order[j];
          points.push(x+(i&1?.5:-.5)*w,y+(i&2?.5:-.5)*h,z+(i&4?.5:-.5)*l);
          colours.push(c.r,c.g,c.b);
        }
      }
    }
    const dark=0x26343b;
    if(k==='rack'){
      for(const x of [-.49,.49]){
        for(const z of [-1.16,.39])block(x,1.693,z,.062,.148,.12,dark);
        block(x,1.762,-.385,.052,.05,1.69,0xb4bdc3);
      }
      for(const z of [-.8,.18])block(0,1.794,z,1.19,.042,.089,dark);
    }else if(k==='lip'){
      for(const x of [-.48,.48])block(x,.981,-1.99,.041,.146,.079,dark);
      block(0,1.052,-1.99,1.58,.031,.152,dark);
    }else{
      const cab=k==='taxi';
      block(0,cabin+.018,-.14,cab?.57:.886,.077,.248,dark);
      block(0,cabin+.12,-.14,cab?.52:.86,cab?.146:.09,.192,cab?0xffdc72:0xf1f2f4);
      if(!cab)for(const x of [-.31,.31])block(x,cabin+.12,-.14,.248,.11,.21,k==='beacon'?0xff880a:0x008ae7);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colours,3));g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.25}));
    m.userData.roofKit=k;m.userData.mount=height;m.name=({taxi:'出租顶灯',medic:'转运灯',beacon:'巡检灯',lip:'尾翼',rack:'行李架'})[k];
    shelf.set(key,m);
  }
  root.add(shelf.get(key).clone());
}
