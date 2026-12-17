import {streetNavigation} from '../../roads/street-navigation.js';
import {laneLoop} from '../swan/swan-mobility.js';

// Campus roads follow OpenStreetMap. The published campus stopping areas inform
// the in-game loop and the curve through the north side of the sports hall.
const anchors=[
  [-3487.3,2115,'feicui-road-89381349-1','南门（校内）'],
  [-3750.6,2102.3,'feicui-road-89381349-1','梧桐园食堂'],
  [-4058.1,1684.6,'qingyuan-road-89381349-0','桂园食堂'],
  [-4272.7,1366.9,'qingyuan-road-89381349-0','文典阁西门'],
  [-3948,388.56,'feicui-road-486371439-1'],
  [-3878.9,483,'89381349','磬苑体育馆'],
];

export function qingyuanTransit(features,details){
  const roads=features.filter(row=>row[0]==='road'&&row[5].some(([x,z])=>x< -3410&&z>220&&z<2210));
  const campusDetails=Object.fromEntries(roads.map(([,id])=>{
    const tags=details[id]??{};
    return [id,tags.access==='private'?{...tags,access:'destination'}:tags];
  }));
  const nav=streetNavigation(roads,campusDetails);
  const course=laneLoop(nav,anchors.map(([x,z,way])=>({x,z,way})),campusDetails,true);
  if(!course)return null;
  const stops=course.stops.filter(p=>anchors[p.stop][3]).map((p,i)=>{
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),edge=3.6;
    return {...p,stop:i,name:anchors[p.stop][3],
      px:p.x-c*edge+s*1.90,pz:p.z+s*edge+c*1.90};
  });
  return {name:'磬苑环线',prefix:'qingyuanBus',course,stops,scale:.82,maxSpeed:8.5,
    destinations:'南门　梧桐园　文典阁　体育馆',
    front:'磬苑环线　校园接驳',side:'安徽大学磬苑校区　南门 ↔ 体育馆',body:'#699789',roof:'#d2d6bc'};
}
