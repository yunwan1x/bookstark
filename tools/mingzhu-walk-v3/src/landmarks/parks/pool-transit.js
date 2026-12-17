import {botanicBounds} from './botanic-terrain.js';
import {streetNavigation} from '../../roads/street-navigation.js';
import {laneLoop} from '../swan/swan-mobility.js';

export const poolTransferYaw=1.75;
const shegang='804833157',northShegang='botanic-road-804833157-1';
const shuxin='91996612',northShuxin='botanic-road-91996612-1';
const frontage='536212395';
// Stops follow Hefei's published 2002 route. Their curb positions fit the surveyed game streets.
const anchors=[
  [-1814,-8558,frontage,1,'科学大道站 C 口'],
  [-1901,-8958,shegang,-1,'蜀苑新村东门'],
  [-1671,-9156,'botanic-road-91996613-1',1,'观山隐秀南门'],
  [-1551,-9227,northShuxin,-1,'蜀创路口'],
  [-1841,-9607,northShegang,-1,'太阳湾东门'],
  [-1860,-9769,northShegang,-1,'金色池塘东区西门'],
  [-1878,-9915,northShegang,-1,'金色池塘西区东门（植物园南门）'],
  [-1913,-9989.2,'pool-turnaround',1],
  [-1864,-9801,northShegang,1,'金色池塘东区西门（返程）'],
  [-1845,-9635,northShegang,1,'太阳湾东门（返程）'],
  [-1823,-9457,northShegang,1,'樊社路口'],
  [-1569,-9404,northShuxin,1,'蜀熙府 A 区西门'],
  [-1539,-9134,shuxin,1,'蜀创路口（返程）'],
  [-1660,-8583,frontage,1,'科学大道（返程）'],
];

export function poolTransit(features,details){
  const kinds=new Set(['长江西路辅路','樊洼路','社岗路','创业大道','蜀鑫路','蜀鑫路口','植物园接驳回车场']);
  const roads=features.filter(([kind,,name,,level,path])=>kind==='road'&&level===0&&kinds.has(name)&&
    path.some(([x,z])=>x>-2760&&x< -1175&&z< -8370&&z> -10140));
  const points=anchors.map(([x,z,way,direction,name])=>({x,z,way,direction,name}));
  const course=laneLoop(streetNavigation(roads,details),points,details,true);
  if(!course||!course.points.every(({x,z})=>botanicBounds(x,z,-5)))return null;
  const stops=course.stops.filter(s=>points[s.stop].name).map((s,stop)=>{
    const {name,way}=points[s.stop],width=Number(details[way]?.width)||7;
    const yaw=s.yaw,c=Math.cos(yaw),n=Math.sin(yaw),curb=Math.max(3.30,width/2+.38);
    return {...s,stop,name,way,px:s.x-c*curb+n*2.25,pz:s.z+n*curb+c*2.25};
  });
  return {name:'2002 路',prefix:'poolBus',course,stops,maxSpeed:11.8,scale:.91,body:'#43877d',roof:'#d6e4dd',
    destinations:'科学大道站 C 口 ↔ 植物园南门',front:'2002　金色池塘 · 植物园南门',
    side:'2002　科学大道站 C 口 ↔ 金色池塘',cameraSeat:[.55,.12],alightOffset:5.3,
    returnDisplay:{from:7,text:'2002　科学大道站 C 口'}};
}
