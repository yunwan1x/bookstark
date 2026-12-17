import {dashuBounds} from './dashu-terrain.js';
import {streetNavigation} from '../../roads/street-navigation.js';
import {laneLoop} from '../swan/swan-mobility.js';

// This in-game loop follows the published tour corridor and stops beside the
// simulated park approaches. The waypoint-only anchors keep the western return on arterial roads.
const stopsAndTurns=[
  [-3947,-8082,'347306491','大蜀山站 C 口'],
  [-4949,-5858,'512320975','动物园东门步行口'],
  [-5778,-5841,'512320975','动物园南门步行口'],
  [-6656,-6454,'909023148'],
  [-6231,-7996,'347306486'],
];

export function dashuShuttle(features,details,bridges){
  const roads=features.filter(([kind,,,,,points])=>kind==='road'&&points.some(([x,z])=>dashuBounds(x,z,-3)));
  const nav=streetNavigation(roads,details,bridges);
  const anchors=stopsAndTurns.map(([x,z,way,name])=>({x,z,way,name}));
  const course=laneLoop(nav,anchors,details,true,bridges);
  if(!course||!course.points.every(({x,z})=>dashuBounds(x,z,-5)))return null;
  const stops=course.stops.filter(s=>anchors[s.stop].name).map(s=>{
    const {way,name}=anchors[s.stop],width=Number(details[way]?.width)||6.5;
    const offset=Math.max(2.0,width*.5+.87-Math.min(1.66,width*.225));
    const c=Math.cos(s.yaw),n=Math.sin(s.yaw);
    return {...s,name,px:s.x-c*offset+n*2.30,pz:s.z+n*offset+c*2.30};
  });
  return {name:'大蜀山游园接驳',prefix:'dashuBus',course,stops,maxSpeed:12.5,scale:.92,
    body:'#437a61',roof:'#d8dfca',destinations:'地铁 C 口 · 动物园东门 · 南门',
    front:'大蜀山　游园接驳',side:'大蜀山站 C 口 · 合肥野生动物园',cameraSeat:[.57,.18],alightOffset:5.2};
}
