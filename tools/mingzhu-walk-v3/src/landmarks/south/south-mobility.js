import {laneLoop} from '../swan/swan-mobility.js';

const flows=[
  ['合肥南站北广场 · 龙川路',[[5600,-2579,'512331059'],[6426,-2576,'512331037']],118,9.6],
  ['合肥南站南广场 · 繁华大道',[[6842,-2007,'513484695'],[5960,-1625,'114279916']],139,8.3],
];
export const southJunctions=[[
  [5768.7,-2580.2,1.62,7.1,7.1,4.8,0,'龙川路',3],
  [5823.9,-2610.5,-1.51,7.1,7.1,4.8,0,'龙川路',3],
  [5796.3,-2558.1,3.16,6.2,3.15,4.2,1,'北海云路',3],
]];

export function southTraffic(nav,details,bridges){
  return flows.flatMap(([name,points,spacing,pace])=>{
    const course=laneLoop(nav,points.map(([x,z,way])=>({x,z,way})),details,false,bridges);
    return course?[{name,course,spacing,pace}]:[];
  });
}
