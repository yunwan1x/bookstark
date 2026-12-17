import {advanceGait,characterReach} from '../characters/characters.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

const clamp=value=>Math.max(0,Math.min(1,value));
const ease=(from,to,t)=>{const f=clamp((t-from)/(to-from));return f*f*(3-2*f);};
const angle=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f;
const floor=-13,track=5.96,screen=4.35;

// The grab loops and screen doors use the same positions as the train geometry.
const straps=[];
for(let x=-7.5;x<8;x+=.63)if(![-6,-2,2,6].some(door=>Math.abs(door-x)<.78))straps.push(x);
function strapNear(x){
  const coach=Math.round(x/17.6+.5)*17.6-8.8;
  return coach+straps.reduce((a,b)=>Math.abs(x-coach-b)<Math.abs(x-coach-a)?b:a,straps[0]);
}
export const strapY=1.96;
export const strapZ=1.34*.64;

function sample(path,t){
  let i=1;
  while(i<path.length-1&&t>=path[i][0])i++;
  const [start,x,z]=path[i-1],[end,nx,nz]=path[i],f=clamp((t-start)/(end-start));
  const moving=Math.hypot(nx-x,nz-z)>.04&&t>=start&&t<end;
  const heading=Math.atan2(nx-x,nz-z),previous=path[i-2];
  const yaw=previous&&Math.hypot(x-previous[1],z-previous[2])>.04?
    angle(Math.atan2(x-previous[1],z-previous[2]),heading,clamp((t-start)*4.6)):heading;
  return {x:x+(nx-x)*f,z:z+(nz-z)*f,yaw,moving};
}

function exchange(door,side,delay,strap){
  const seatX=door+side*1.39,gripX=strap+.15;
  const followExit=(points,stairLane)=>{
    const [time,x]=points.at(-1);
    const landing=door<12?12.25:13.40;
    const turn=time+Math.abs(x-landing)/1.38+.2;
    const stairs=turn+Math.hypot(landing-10.22,2.56-stairLane)/1.26;
    points.push([turn,landing,2.56],[stairs,10.22,stairLane],
      [stairs+12.3,-6.4,stairLane],[stairs+14.6,-9.25,1.52]);
    return points;
  };
  const shift=points=>points.map(([time,x,z])=>[time+delay,x,z]);
  return [
    {
      next:shift([[0,door+side*1.06,3.16],[11.85,door+side*1.06,3.16],
        [12.64,door+side*.49,3.66],[13.76,door,4.83],[14.43,door+side*.45,5.67],[15.40,seatX,6.82]]),
      previous:shift(followExit([[0,seatX,6.82],[8.16,seatX,6.82],[9.12,door+side*.38,5.71],
        [9.80,door,4.77],[10.82,door,3.40],[11.96,door-side*1.00,2.56]],.33)),
      sitting:true,
    },
    {
      next:shift([[0,door+side*1.07,2.43],[12.69,door+side*1.07,2.43],
        [13.57,door+side*.98,3.09],[14.45,door+side*.50,3.82],[15.79,door,4.98],[17.36,gripX,5.34]]),
      previous:shift(followExit([[0,gripX,5.34],[9.92,gripX,5.34],[10.59,door-side*.25,5.08],
        [11.87,door,3.60],[13.01,door-side*1.15,2.56]],.52)),
      sitting:false,
    },
  ];
}

export function platformPassengers(T,root,materials,makePerson,doors){
  const reach=characterReach(T),held=new T.Vector3();
  const rider=(style,door,dir,bag,name,order)=>({style,door,dir,bag,name,order,actor:null});
  function create({style,door,dir,bag,name,order}){
    const actor=makePerson(style);
    actor.group.name=name;root.add(actor.group);
    Object.assign(actor.group.userData,{metroDoor:door,metroSide:dir,metroOrder:order});
    if(bag){
      const kit=landmarkKit(T,materials,actor.rig.torso,()=>0);
      kit.ball(0,.327,-.133,.288,.362,.189,style%2?'#59646b':'#717066');
      kit.box(0,.298,-.218,.184,.100,.036,'#59645e');
      for(const x of [-.102,.102])kit.box(x,.401,.099,.034,.246,.02,'#67706c');
      kit.finish();
    }
    return {...actor,gait:{}};
  }

  function render(rider,train,dir,pose,frame,{show=true,seat=0,strap}={}){
    const aboard=pose.z>screen+.06;
    const near=Math.abs(frame.nearX-pose.x)<(frame.aboard?26:31);
    if(!show||!near||!(aboard?train?.visible:root.visible)){
      if(rider.actor)rider.actor.group.visible=false;
      return;
    }
    const actor=rider.actor??=create(rider),group=actor.group;
    group.visible=true;
    group.userData.metroSeat=aboard&&seat>.35;
    const parent=aboard?train:root;
    if(group.parent!==parent)parent.add(group);
    const seatDrop=seat*(.61-.878*actor.stride-.078);
    const stairRise=pose.x>-9.26&&pose.z<1.54?6*clamp((10-pose.x)/16):0;
    group.position.set(pose.x,(aboard?.078:floor+.025+stairRise)+seatDrop,dir*(pose.z-(aboard?track:0)));
    group.rotation.y=dir===1?pose.yaw:Math.PI-pose.yaw;
    actor.pose(advanceGait(actor.gait,frame.t,pose.x,pose.z,pose.moving?.79:0,actor.stride));
    if(seat){
      for(const side of ['L','R']){
        const thigh=actor.rig['thigh'+side],shin=actor.rig['shin'+side];
        thigh.rotation.x+=(-1.31-thigh.rotation.x)*seat;
        shin.rotation.x+=(1.23-shin.rotation.x)*seat;
        actor.rig['foot'+side].rotation.x=-thigh.rotation.x-shin.rotation.x;
        actor.rig['arm'+side].rotation.x-=.20*seat;
        actor.rig['forearm'+side].rotation.x-=.57*seat;
      }
      actor.rig.head.rotation.x+=.17*seat;
    }else if(strap!==undefined&&aboard){
      actor.rig.torso.rotation.z=.023*Math.sin(frame.t*1.6+strap*.1);
      held.set(strap,strapY-.09,-dir*strapZ);train.localToWorld(held);
      reach(actor.rig,dir===1?'R':'L',held);
    }
    return actor;
  }

  const reserved=new Map([[-1,[]],[1,[]]]);
  const platforms=new Map([-1,1].map(dir=>{
    const side=dir>0?'东':'西';
    const main=dir>0?[1,2,1,3,3,2]:[2,1,0,1,1,2];
    const groups=main.map((index,coach)=>{
      const door=doors[coach*4+index],queueSide=door<12?-1:1,delay=(coach%3)*.16;
      const secondStrap=strapNear(door-queueSide*1.55),fixedStrap=strapNear(door+queueSide*2.75);
      const name=coach===3?side+'侧':side+'侧 '+(coach+1)+' 车 · ';
      const paths=exchange(door,queueSide,delay,secondStrap);
      const [,seatX,seatZ]=paths[0].next.at(-1);
      reserved.get(dir).push({x:seatX,z:dir*(seatZ-track)});
      const pairs=paths.map((routes,i)=>{
        const role=name+(i?'第 2 位':'');
        const off=rider((coach+i+1)%4,door,dir,i===0&&coach%2===0,role+'下车乘客',i);
        const on=rider((coach+i+2)%4,door,dir,i===0&&coach%2!==0,role+'上车乘客',i);
        return {...routes,off,on};
      });
      const seated=rider((coach+2)%4,door,dir,false,name+'车厢座席');
      const standing=rider(coach%4,door,dir,false,name+'车厢拉环');
      const waiting=rider((coach+3)%4,door,dir,false,name+'下一班候车');
      const waitPath=[[25,door+queueSide*3.8,2.56],[28.23,door+queueSide*1.1,2.72],[36,door+queueSide*1.1,3.14]];
      let lastArrival=null;
      return frame=>{
        const {clock,available,train,arrival}=frame;
        if(arrival&&arrival!==lastArrival){
          for(const pair of pairs){
            [pair.off.name,pair.on.name]=[pair.on.name,pair.off.name];
            [pair.off,pair.on]=[pair.on,pair.off];
            for(const r of [pair.off,pair.on])if(r.actor)r.actor.group.name=r.name;
          }
          lastArrival=arrival;
        }
        for(const pair of pairs){
          const leaving=sample(pair.previous,clock),boarding=sample(pair.next,clock);
          const rising=pair.sitting?1-ease(7.37+delay,8.16+delay,clock):0;
          const sitting=pair.sitting?ease(15.34+delay,15.98+delay,clock):0;
          if(rising)leaving.yaw=angle(Math.PI,-dir*.9,1-rising);
          if(!pair.sitting&&clock<9.92+delay)leaving.yaw=Math.PI;
          if(clock>(pair.sitting?14.86:16.83)+delay)boarding.yaw=angle(boarding.yaw,Math.PI,
            ease((pair.sitting?14.86:16.83)+delay,(pair.sitting?15.49:17.48)+delay,clock));
          // Closing doors do not rewind an alighting passenger across the threshold.
          render(pair.off,train,dir,leaving,frame,{show:available&&clock<pair.previous.at(-1)[0]+.45,seat:rising,
            strap:!pair.sitting&&clock<9.73+delay?secondStrap:undefined});
          render(pair.on,train,dir,boarding,frame,{show:frame.boarding,seat:sitting,
            strap:!pair.sitting&&clock>17.28+delay?secondStrap:undefined});
        }
        render(seated,train,dir,{x:door-queueSide*1.37,z:6.82,yaw:Math.PI,moving:false},frame,{seat:1});
        render(standing,train,dir,{x:fixedStrap+.17,z:5.31,yaw:Math.PI,moving:false},frame,{strap:fixedStrap});
        render(waiting,train,dir,sample(waitPath,clock),frame,{show:frame.boarding&&clock>=25&&!frame.aboard});
      };
    });
    return [dir,groups];
  }));
  const benches=[-36.61,-23.39,23.39,39.61].map((x,i)=>rider(i,x,1,i%2===0,'座椅上的候车乘客'));
  return {
    seats:direction=>reserved.get(direction),
    update(direction,frame){
      for(const group of platforms.get(direction))group(frame);
      if(direction!==1)return;
      for(const person of benches){
        const x=person.door;
        const pose={x,z:.028,yaw:.06*Math.sin(frame.t*.7+x),moving:false};
        const actor=render(person,null,1,pose,frame,{seat:1});
        if(actor)actor.rig.head.rotation.y=.34*Math.sin(frame.t*.82+x);
      }
    },
  };
}
