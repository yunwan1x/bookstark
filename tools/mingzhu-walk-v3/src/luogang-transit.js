import {streetNavigation} from './street-navigation.js';
import {laneLoop} from './swan-mobility.js';

// This in-game shuttle follows the two sides of the old airfield and the paved garden loop.
const anchors=[
  [6790.9,-641.3,'372448186','北草坪'],
  [7517.9,87.4,'372448186','航站楼停机坪'],
  [8340.7,1091.5,'372448186','南入口'],
  [8276.0,1068.2,'1256879712'],
  [7826.4,1108.4,'1256879710'],
  [7832.8,1069.0,'1256879710','黄河路步道'],
  [7362.0,604.1,'1256879710','全向信标台'],
  [6559.4,-278.0,'1256879709'],
  [6702.6,-513.7,'372448185'],
  [6648.7,-567.9,'1466365907'],
  [6755.5,-676.8,'372448186'],
];

export function luogangTransit(map){
  const roads=[],details={};
  for(const [id,[width,type,path]] of Object.entries(map.trails))if(type==='service'&&width>=4.1){
    roads.push(['road',id,'园区接驳道','service',0,path]);details[id]={width};
  }
  const points=anchors.map(([x,z,way,name])=>({x,z,way,name}));
  const course=laneLoop(streetNavigation(roads,details),points,details,true);
  if(!course)return null;
  const stops=course.stops.filter(p=>points[p.stop].name).map((p,stop)=>{
    const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
    return {...p,stop,name:points[p.stop].name,px:p.x-cos*4.15+sin*2.75,pz:p.z+sin*4.15+cos*2.75};
  });
  return {name:'骆岗观光接驳',prefix:'luogangBus',course,stops,scale:.72,maxSpeed:8.2,cameraSeat:[-.51,.62],
    destinations:'北草坪　航站楼　南入口　信标台',front:'园博公园 · 观光接驳',
    side:'北草坪　航站楼　南入口　全向信标台',body:'#deaf71',roof:'#e4ded0'};
}
