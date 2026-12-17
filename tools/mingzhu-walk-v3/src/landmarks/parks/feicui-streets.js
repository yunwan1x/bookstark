import {streetNavigation} from '../../roads/street-navigation.js';
import {laneLoop} from '../swan/swan-mobility.js';

const bridgeWays=new Set(['89416280']);
// The courier uses the cycle lane on the north side of the divided Danxia carriageway.
export const danxiaCycleLane={courier:372,loop:[-2810.62,625.37,-1.70402,14.1,2.05]};
const sectors=[
  ['云外路 · 玫瑰园',[
    [-2995,120,'1515964578'],[-3220,-114,'feicui-road-87475934-0'],
    [-3800,-96,'739699330'],[-3775,120,'87487411'],
    [-3534,458,'1239130752'],[-3280,325,'1239130752'],
  ]],
  ['翡翠公园 · 丹霞西路',[
    [-2850,535,'89416277'],[-2630,352,'512460880'],
    [-2480,545,'512460891'],[-2730,625,'512460892'],
  ]],
];

// The OSM signals at the two ends of the westbound Danxia Road segment have
// independent stop lines on the divided carriageways.
export const feicuiJunctions=[
  [
    [-2837.3,621.6,.16,7,3.5,3.17,0,'环翠路',3],
    [-2845.4,663.2,-2.92,7,3.5,3.17,0,'环翠路',3],
    [-2817.2,637.5,1.66,7,7,4.40,1,'丹霞西路',3],
  ],
  [
    [-2506.8,564.1,-.85,7.4,7.4,4.81,0,'丹霞西路',3],
    [-2467.1,522.7,2.16,7.4,7.4,4.81,0,'丹霞西路',3],
    [-2491.5,524.9,-2.43,6.5,6.5,4.01,1,'光明顶路',3],
  ],
];

export function feicuiTraffic(features,details){
  const roads=features.filter(f=>f[0]==='road'&&f[5].some(([x,z])=>x< -2160&&z> -740));
  const nav=streetNavigation(roads,details,bridgeWays);
  return sectors.flatMap(([name,anchors])=>{
    const course=laneLoop(nav,anchors.map(([x,z,way])=>({x,z,way})),details,false,bridgeWays);
    return course?[{name,course,spacing:148,pace:8.2}]:[];
  });
}

// Long, uninterrupted parts of the mapped roads next to the campus and lake.
export function feicuiCycleStreets(features){
  const corridors=[
    ['feicui-road-89416277-0',-2870,1072],
    ['89416277',-2634,1410],
    ['1239130752',-3604,1575],
    ['1239130752',-3238,1930],
    ['1515964578',-3001,218],
  ];
  return corridors.flatMap(([id,x,z])=>{
    let best=null,score=Infinity;
    for(const row of features){
      if(row[0]!=='road'||row[1]!==id)continue;
      const points=row[5];
      for(let i=1;i<points.length;i++){
        const [a,b]=points[i-1],[c,d]=points[i],len=Math.hypot(c-a,d-b);
        if(len<36)continue;
        const gap=Math.hypot((a+c)/2-x,(b+d)/2-z);
        if(gap<score&&gap<180){score=gap;best=[(a+c)/2,(b+d)/2,Math.atan2(c-a,d-b),Math.min(45,len/2-5),1.78];}
      }
    }
    return best?[best]:[];
  });
}
