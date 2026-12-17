import {streetNavigation} from '../../roads/street-navigation.js';
import {laneCourse,laneLoop} from '../swan/swan-mobility.js';
import {shuttleTrails} from './luogang-terrain.js';

// This in-game shuttle follows the two sides of the old airfield and the paved garden loop.
const anchors=[
  [6790.9,-641.3,'372448186','北草坪'],
  [7517.9,87.4,'372448186','航站楼停机坪'],
  [8340.7,1091.5,'372448186','南入口'],
  [8276.0,1068.2,'1256879712'],
  [7826.4,1108.4,'1256879710'],
  [7832.8,1069.0,'1256879710','黄河路步道'],
  [7362.0,604.1,'1256879710','全向信标台'],
  [6704.7,505.7,'1256879705'],
  [6702.6,-513.7,'372448185'],
  [6648.7,-567.9,'1466365907'],
  [6755.5,-676.8,'372448186'],
];

// Keep this shuttle on the outer garden service loop. The old shortcut at
// the beacon now runs through the fictional T2. On its single-lane bends
// follow the actual road centres, not the usual outer lane offset.
function parkReturn(nav,points,course){
  const path=course.points,from=path.findIndex(p=>p.stop===6);
  const join=p=>Math.hypot(p.x-6566.1,p.z+304.5); // 1256879709, north of the fork
  const to=path.findIndex((p,i)=>i>from&&join(p)<1.4);
  const first=nav.route(points[6],points[7]),last=nav.route(points[7],points[8]);
  if(!first||!last||from<0||to<=from+1)return course;
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
  const line=first.slice(0,-1).concat(last).filter((p,i,a)=>!i||distance(a[i-1],p)>2.4);
  const end=line.findIndex(p=>join(p)<.1);
  if(end<3)return course;
  // Retain the exact platform tangent, including both rider and halt poses.
  const result=path.slice(0,from+1);
  const route=[path[from],path[from+1],...line.slice(2,end),path[to]];
  const angle=(a,b)=>Math.atan2(b.z-a.z,b.x-a.x);
  for(let i=1;i<route.length-1;i++){
    const a=route[i-1],b=route[i],c=route[i+1],u=angle(a,b),v=angle(b,c);
    const bend=Math.atan2(Math.sin(v-u),Math.cos(v-u)),turn=Math.abs(bend),sign=Math.sign(bend);
    if(turn<.035){result.push({x:b.x,z:b.z,turn});continue;}
    // Trim less than half either edge so adjacent fillets cannot overlap.
    const max=.49*Math.min(distance(a,b),distance(b,c)),tan=Math.tan(turn/2);
    const radius=Math.min(turn>1.7?4.1:5,max/tan),cut=radius*tan,r=sign*radius;
    const x=b.x-cut*Math.cos(u)-r*Math.sin(u),z=b.z-cut*Math.sin(u)+r*Math.cos(u);
    const n=Math.ceil(turn/.15);
    for(let j=0;j<=n;j++){
      const h=u+bend*j/n;
      result.push({x:x+r*Math.sin(h),z:z-r*Math.cos(h),turn});
    }
  }
  return laneCourse(result.concat(path.slice(to)));
}

export function luogangTransit(map){
  const roads=[],details={};
  for(const [id,[width,type,path]] of Object.entries(shuttleTrails(map)))if(type==='service'&&width>=4.1){
    roads.push(['road',id,'园区接驳道','service',0,path]);details[id]={width};
  }
  const points=anchors.map(([x,z,way,name])=>({x,z,way,name}));
  const nav=streetNavigation(roads,details),loop=laneLoop(nav,points,details,true);
  if(!loop)return null;
  const course=parkReturn(nav,points,loop);
  const stops=course.stops.filter(p=>points[p.stop].name).map((p,stop)=>{
    const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw);
    return {...p,stop,name:points[p.stop].name,px:p.x-cos*4.15+sin*2.75,pz:p.z+sin*4.15+cos*2.75};
  });
  return {name:'骆岗观光接驳',prefix:'luogangBus',course,stops,scale:.72,maxSpeed:8.2,cameraSeat:[-.51,.62],
    destinations:'北草坪　航站楼　南入口　信标台',front:'园博公园 · 观光接驳',
    side:'北草坪　航站楼　南入口　全向信标台',body:'#deaf71',roof:'#e4ded0'};
}
