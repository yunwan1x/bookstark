import {actor,walk} from '../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';

const mix=(a,b,t)=>a+(b-a)*t;
const hall=-7,platform=-13;

function route(points,riding){
  let total=0;
  const legs=points.slice(1).map((to,i)=>{
    const from=points[i],start=total;
    const length=Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2]);
    total+=length;
    return {from,to,start,length,yaw:Math.atan2(to[0]-from[0],to[2]-from[2]),ride:riding&&i===2};
  });
  return {total,at(s){
    const leg=legs.findLast(row=>row.start<=s)??legs[0],{from,to,start,length,yaw,ride}=leg;
    const f=Math.max(0,Math.min(1,(s-start)/length));
    return {x:mix(from[0],to[0],f),y:mix(from[1],to[1],f)+.033,z:mix(from[2],to[2],f),yaw,ride};
  }};
}

function stairTrip(up,z,escalator,i){
  const across=Math.sign(z),extra=(i%2)*.38;
  const points=[[-12.25-i*.62,hall,across*(4.04+extra)],[-8.37,hall,across*2.85],
    [-6,hall,z],[10,platform,z],[12.54,platform,across*(1.46+extra)],
    [17.95+i*1.36,platform,across*(2.39+extra)]];
  return route(up?points.reverse():points,escalator);
}

export function stationCirculation(T,materials,parent,makePerson){
  const root=new T.Group();root.name='站厅到站台 · 换层乘客';parent.add(root);
  const signage=landmarkKit(T,materials,root,()=>0);
  let floors=['B1','B2'];
  const faces=[[-7.36,hall,-Math.PI/2,'下楼去站台','乘车',1],[11.78,platform,Math.PI/2,'上楼去站厅','出站与换乘',0]];
  const signs=faces.map(([x,y,yaw,title,sub,index])=>{
    signage.box(x,y+2.66,0,.11,.54,3.27,'#3d5556');
    const draw=floors=>printBoard({tag:floors[index]+'　'+sub,title,color:'#395a58'});
    const repaint=signage.face(x+.062*Math.sin(yaw),y+2.66,0,3.18,.49,draw(floors),yaw,true,384);
    for(const z of [-1.34,1.34])signage.box(x,y+3.075,z,.082,.294,.072,'#6f817c');
    return {draw,repaint};
  });
  signage.finish();
  const walkers=Array.from({length:6},(_,i)=>{
    const up=i%2===1,lane=up?-1:1;
    const plain=stairTrip(up,lane*(.39+(i>3?.16:0)),false,i);
    const moving=stairTrip(up,lane*1.29,true,i);
    const rider=actor({seated:makePerson},root,i+1);
    rider.group.name=up?'换层客流 · 站台往站厅':'换层客流 · 站厅往站台';
    if(i%3!==1){
      const bag=landmarkKit(T,materials,rider.rig.torso,()=>0);
      bag.ball(0,.32,-.149,.316,.38,.196,i%2?'#676c61':'#566f7a');
      bag.box(0,.306,-.234,.225,.11,.029,i%2?'#838175':'#818c8e');
      for(const x of [-.108,.108])bag.box(x,.42,.095,.032,.242,.022,'#56635e');
      bag.finish();
    }
    return {rider,plain,moving,offset:i*4.69,pace:.93+i%3*.17};
  });
  return {
    setFloors(next){
      if(next[0]===floors[0]&&next[1]===floors[1])return;
      floors=next;
      for(const {draw,repaint} of signs)repaint(draw(floors));
    },
    update(t,x,y,z,visible,escalators){
      root.visible=visible&&x>-36&&x<44&&y< -3.6;
      if(!root.visible)return;
      for(const {rider,plain,moving,offset,pace} of walkers){
        const line=escalators?moving:plain,distance=(t*pace+offset)%(line.total+4.6);
        const pose=line.at(distance);
        rider.group.visible=distance<line.total&&Math.hypot(x-pose.x,z-pose.z)<32;
        if(!rider.group.visible)continue;
        walk(rider,t,pose.x,pose.y,pose.z,pose.yaw,pose.ride?0:.66);
        if(pose.ride){
          const arm=rider.rig.armR,elbow=rider.rig.forearmR;
          arm.rotation.x=-.25;arm.rotation.z=-.39;elbow.rotation.x=-.72;
        }
      }
    },
  };
}
