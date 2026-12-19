import {validateRearLens} from '../camera/camera.js'
import {seatLimits} from '../controls/seat-limits.js'
import { makeLayout, scenes } from '../scenes/garage/layout.js';
import { createState, demoFrames } from './motor.js';
import { assess, curvature } from './physics.js';
import { tireWidth } from './footprint.js';

const fields = [
  ['l','车长',3,5.5], ['w','车宽（不含镜）',1.35,2.25],
  ['h','车高',1.1,2.35], ['eye','基础眼高',.8,2.1],
  ['wb','轴距',1.9,3.7], ['rear','后悬',.38,1.6],
  ['track','前轮距',1.1,2.1], ['rearTrack','后轮距',1.1,2.1], ['ratio','转向比',8,30],
  ['lock','单侧限位（°）',180,900],
];

export function geometryKey(car) {
  return fields.map(([key])=>car[key]??car.track).join('/');
}

function validate(car) {
  const errors = [];
  for (const [key,label,min,max] of fields) {
    const value = car[key]??(key==='rearTrack'?car.track:undefined);
    if (!Number.isFinite(value) || value < min || value > max)
      errors.push(label+'须在 '+min+' 至 '+max+' 之间');
  }
  if(car.rearLens){
    const e=validateRearLens(car,car.rearLens)
    if(e) errors.push('后摄 '+e+'，请先恢复默认镜头')
  }
  if (errors.length) return errors;
  const {l,w,h,wb,rear,track,eye,lock,ratio} = car;
  const arch = car.suv ? .41 : .37;
  if (rear < arch || l-wb-rear < arch-1e-9)
    errors.push('当前车型的前悬和后悬各需至少 '+arch+' m，才能容纳轮拱');
  if (Math.max(track+tireWidth(car),(car.rearTrack??track)+tireWidth(car,true)) > w+1e-9) errors.push('前后轮距分别加上对应胎宽均不能超过车宽');
  if (eye < h*.56+.13)errors.push('眼高需高于模拟引擎盖并保留坐高调节空间')
  if (eye > h-.12+1e-9) errors.push('基础眼高需比车顶至少低 0.12 m');
  const limits=seatLimits(car)
  if(limits.min>0||limits.max<0) errors.push('基础眼高超出座舱可视范围，请避开仪表台、前挡和顶棚')
  if (lock/ratio >= 60) errors.push('单侧限位除以转向比需小于 60°，请核对转向比和限位');
  if (l <= wb + rear) errors.push('轴距与后悬之和必须小于车长');
  return errors;
}

function collisionName(layout,pose,car) {
  const check = group => createState({...layout,start:pose,obstacles:group},car).gap===0;
  if (check(layout.pillars)) return '立柱';
  if (layout.decor?.length && check(layout.decor)) return '路障';
  if (layout.walls.length && check(layout.walls)) return layout.outdoor ? '围墙或路牙' : '侧墙';
  if (check(layout.parked)) return '邻车';
  return '墙面';
}

function evaluate(car,modsOnly=false,localIds=[]) {
  const errors = validate(car);
  if (errors.length) return {errors,warnings:scenes.map(()=>errors.join('。'))};
  const warnings = scenes.map(({name},index)=>{
    const layout = makeLayout(index,car,modsOnly,localIds);
    layout.includeMirrors=true;
    if(Math.abs(layout.start.x)+car.l/2>=23){
      errors.push('当前转向比与限位对应的起点超出车库长度')
      return '起点超出车库'
    }
    if (createState(layout,car).gap===0) {
      const reason = '起点车身或后视镜与'+collisionName(layout,layout.start,car)+'重叠';
      errors.push(name+'的'+reason);
      return reason;
    }
    if (layout.route.some(segment=>!Number.isFinite(segment.ds)))
      return '请核对转弯半径和方向盘限位';
    if (!layout.narrowLane && !layout.outdoor && layout.route.some(segment=>segment.ds>0))
      return '当前转弯半径无法按预设路线全程倒入';
    const frames = demoFrames(layout,car,{keyframesOnly:true});
    const hit = frames.find(f=>f.hit || f.gap===0);
    if (hit) return '示范第 '+hit.t.toFixed(1)+' 秒，'+(hit.contact?.part||'车辆')+'会碰到'+(hit.contact?.name||collisionName(layout,hit.pose,car));
    const result = assess(frames.at(-1).pose,car,layout.target);
    if (!result.inside || Math.abs(result.angle)>5) return '示范结束时车身未完全进入'+(layout.exit?'出库达标区':'目标车位')+'或朝向超出 5°';
    return '';
  });
  return {errors,warnings};
}

// The saved profile is plain data. Fall back to the original evaluator for
// anything JSON could round, omit, or replace (NaN, -0, sparse arrays, etc.).
// Check descriptors so a getter or toJSON cannot supply a different key than
// the values the physics check reads.
function exactData(value,parents) {
  if(value===null || typeof value==='string' || typeof value==='boolean') return true;
  if(typeof value==='number') return Number.isFinite(value) && !Object.is(value,-0);
  if(typeof value!=='object' || parents.has(value)) return false;
  const array=Array.isArray(value);
  if(Object.getPrototypeOf(value)!==(array?Array.prototype:Object.prototype)) return false;
  const keys=Reflect.ownKeys(value),count=array?value.length:keys.length;
  if(array && (keys.length!==count+1 || keys[count]!=='length')) return false;
  parents.add(value);
  try {
    for(let i=0;i<count;i++) {
      const key=keys[i];
      if(typeof key!=='string' || array && key!==String(i)) return false;
      const d=Object.getOwnPropertyDescriptor(value,key);
      if(!d.enumerable || !Object.hasOwn(d,'value') || !exactData(d.value,parents)) return false;
    }
    return true;
  } finally { parents.delete(value) }
}

// The scene table and stock physics geometry are fixed by the module. The
// complete vehicle profile and current neighbour filter/IDs are its inputs,
// not the dimension-form display key. Preview, submit and the subsequent
// scene reset all use the same immutable result for one exact configuration.
const assessmentCache = new Map();
function assessment(car,modsOnly,localIds) {
  const data=[car,modsOnly,localIds];
  const key=exactData(data,new Set())?JSON.stringify(data):null;
  if(key!==null && assessmentCache.has(key)) return assessmentCache.get(key);
  const result=evaluate(car,modsOnly,localIds);
  if(key===null || result.errors.length) return result;
  Object.freeze(result.errors);
  Object.freeze(result.warnings);
  if(assessmentCache.size>=24) assessmentCache.delete(assessmentCache.keys().next().value);
  assessmentCache.set(key,Object.freeze(result));
  return result;
}
export function routeWarnings(car,modsOnly=false,localIds=[]) {
  return assessment(car,modsOnly,localIds).warnings.slice();
}

export function setupDimensions(parent,car,onSave,onDefault,modsOnly=false,localIds=[]) {
  const details = document.createElement('details');
  details.style.cssText='margin:10px 0 16px;border-block:1px solid #ffffff24;padding:12px 0;font-size:14px';
  details.innerHTML=`
    <summary style="cursor:pointer;color:var(--mint);font-weight:600">按实车参数调整</summary>
    <p style="font-size:13px">尺寸和眼高用米填写。后悬从后轴量到车尾。基础眼高从地面量到眼睛。转向比填方向盘转角与等效前轮转角的比值。应用时会一起保存修改过的转向曲线。</p>
    <form novalidate>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px"></div>
      <output style="display:block;font-size:13px;margin:12px 0;line-height:1.8;white-space:pre-line"></output>
      <div role="status" style="font-size:13px;line-height:1.65;white-space:pre-line;color:#ffca89"></div>
      <button type="submit" class="wide primary">应用尺寸并重新开始</button>
      <button type="button" class="wide">恢复车型默认参数</button>
    </form>`;
  const form=details.querySelector('form');
  const grid=form.querySelector('div');
  const result=form.querySelector('output');
  const status=form.querySelector('[role=status]');
  const inputs={};
  for(const [key,label,min,max] of fields) {
    const row=document.createElement('label');
    row.style.cssText='display:block;font-size:13px;margin:0;color:#cadae4';
    row.textContent=label;
    const field=document.createElement('input');
    Object.assign(field,{name:key,type:'number',inputMode:'decimal',min,max,step:'any',value:car[key]??car.track,required:true});
    field.style.cssText='width:100%;min-width:0;padding:7px 9px;margin-top:4px;background:#0f1519;color:white;font-size:16px;border:1px solid #ffffff38;border-radius:8px;user-select:text;cursor:text';
    inputs[key]=field;
    row.append(field);
    grid.append(row);
  }
  function read() {
    const candidate={...car,custom:true};
    for(const [key] of fields) candidate[key]=inputs[key].valueAsNumber;
    if (['wb','track','ratio','lock'].some(key=>candidate[key]!==car[key])) {
      delete candidate.steeringMap
      delete candidate.calibrationDatum
    }
    candidate.front=candidate.l-candidate.wb-candidate.rear
    return candidate;
  }
  function check(candidate) {
    const {errors,warnings}=assessment(candidate,modsOnly,localIds);
    if(errors.length) status.textContent=errors.join('。\n')+'。';
    else {
      const notes=warnings.flatMap((why,i)=>why ? [scenes[i].name+' · '+why] : []);
      status.textContent=notes.length ? '可手动练习，以下示范将停用。\n'+notes.join('。\n') : '';
    }
    return !errors.length;
  }
  let timer;
  function preview() {
    clearTimeout(timer);
    const candidate=read();
    const {l,rear,wb,lock,track,w}=candidate;
    const front=l-rear-wb;
    const m=n=>Number.isFinite(n)&&n>=0?n.toFixed(3)+' m':'—';
    const radii=sign=>{
      const r=sign/curvature(candidate,sign*lock);
      return '后轴中点 '+m(r)+'\n外前轮中心 '+m(Math.hypot(r+track/2,wb))+
        '\n外前车角 '+m(Math.hypot(r+w/2,l-rear));
    };
    result.textContent='前悬 = 车长 − 轴距 − 后悬 = '+m(front)+'\n'+
      (candidate.steeringMap ? '左打满时的转弯半径\n'+radii(-1)+'\n右打满时的转弯半径\n'+radii(1)
        : '打满时的转弯半径\n'+radii(1));
    status.textContent='';
    if (details.open) timer=setTimeout(()=>{if(details.isConnected) check(candidate)},250);
  }
  form.oninput=preview;
  function readDraft(){
    clearTimeout(timer);
    const candidate=read();
    if(geometryKey(candidate)===geometryKey(car))return car;
    const errors=validate(candidate);
    if(!errors.length)return candidate;
    status.textContent=errors.join('。\n')+'。';
    details.open=true;
    status.scrollIntoView({block:'nearest'});
    return null;
  }
  function accept(candidate){
    if(check(candidate))return true;
    details.open=true;
    status.scrollIntoView({block:'nearest'});
    return false;
  }
  // calibrationForm connects both submit buttons to the same validation pass.
  form.querySelector('[type=button]').onclick=()=>{clearTimeout(timer);onDefault()};
  parent.append(details);
  preview();
  function inspect(){
    const candidate=read();
    return validate(candidate).length ? null : candidate;
  }
  return {form,readDraft,accept,onSave,inspect};
}
