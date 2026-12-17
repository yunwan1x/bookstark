import {streetNavigation} from '../../roads/street-navigation.js';
import {laneLoop} from '../swan/swan-mobility.js';

const routes=[
  ['南艳湖西岸 · 清潭路',[
    [2392,893,'1305654364'],[2545,1110,'195695461'],
    [2687,1958,'nanyan-road-195695461-0'],[2320,2099,'nanyan-road-800677065-0'],[2179,1580,'195844299'],
  ]],
  ['南艳湖东岸 · 习友南路',[
    [3200,701,'nanyan-road-846184320-0'],[3665,1290,'nanyan-road-846184320-0'],
    [4090,1992,'nanyan-road-846184320-0'],[4318,1887,'729956773'],[4167,1400,'89905565'],[3633,1214,'320128355'],
  ]],
];

// Stop lines are fitted to the separate inbound carriageways.
export const nanyanJunctions=[
  [
    [2669.4,1477,.236,6.8,6.8,4.05,0,'清潭路',3],
    [2681.3,1517.9,-3.117,6.8,6.8,4.0,0,'清潭路',3],
    [2653.0,1501.2,1.562,7.5,7.5,4.47,1,'丹霞路',3],
  ],
  [
    [3199.3,2769.8,.660,7.8,7.8,4.80,0,'清潭路',3],
    [3241.6,2816.7,-2.513,7.8,7.8,4.85,0,'清潭路',3],
    [3196.4,2801.1,1.581,10.6,10.6,6.12,1,'锦绣大道',3],
    [3242.8,2782.5,-1.520,10.6,10.6,6.12,1,'锦绣大道',3],
  ],
];
export function nanyanTraffic(features,details){
  const roads=features.filter(f=>f[0]==='road'&&f[5].some(([x,z])=>x>1710&&z> -460));
  const nav=streetNavigation(roads,details);
  return routes.flatMap(([name,points])=>{
    const course=laneLoop(nav,points.map(([x,z,way])=>({x,z,way})),details,false);
    return course?[{name,course,spacing:214,pace:8.7}]:[];
  });
}
