import {validateRearLens} from '../camera/camera.js'
import {seatLimits} from '../controls/seat-limits.js'
import { tireWidth } from './footprint.js';

export const fields = [
  ['l','车长',3,5.5], ['w','车宽（不含镜）',1.35,2.25],
  ['h','车高',1.1,2.35], ['eye','基础眼高',.8,2.1],
  ['wb','轴距',1.9,3.7], ['rear','后悬',.38,1.6],
  ['track','前轮距',1.1,2.1], ['rearTrack','后轮距',1.1,2.1], ['ratio','转向比',8,30],
  ['lock','单侧限位（°）',180,900],
];

export function validateDimensions(car) {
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
