// A clip ends at a local offset along a checked strip. Offsets are metres,
// durations seconds. The same clock can be sampled after a cell was unloaded.
export const actions={
 walk:[3.8,0], queue:[2.3,0], call:[4,0], pay:[1.5,0], open:[1.4,0],
 collect:[1.7,0], carry:[4,-3.8], return:[3.9,-3.8], idle:[2,-3.8],
 browse:[3.5,0], stretch:[5.1,0], unload:[2.1,0], deliver:[3.8,0],
};
const routines={
 locker:['walk','queue','open','collect','carry','idle'],
 kiosk:['walk','queue','pay','collect','carry','idle'],
 site:['deliver','unload','return','idle'],
 advert:['walk','browse','call','return','idle'],
 fitness:['walk','stretch','return','idle'],
 bench:['walk','call','return','idle'],
};
export function routine(kind){return routines[kind];}
export function behaviorAt(sequence,time,seed,rain){
 const duration=sequence.reduce((t,k)=>t+actions[k][0],0);
 let t=(time+seed%1013*.13)%duration,from=actions[sequence.at(-1)][1];
 for(const key of sequence){
  const [seconds,to]=actions[key];
  if(t<seconds){
   const f=t/seconds,parcel=['carry','deliver'].includes(key);
   return {key,f,along:from+(to-from)*f,turn:to===from?0:Math.sign(to-from),
    parcel,umbrella:rain&&!parcel&&!['unload','collect'].includes(key),phone:key==='call'||key==='pay'};
  }
  t-=seconds;from=to;
 }
}
export function transitStop(demand,seed){
 // Leave enough time for the authored passenger paths through the doors.
 const board=Math.max(1,Math.round(demand*(2+seed%4)));
 return {board,dwell:12+Math.min(5,Math.max(0,board-3)*.85)};
}
export function boardingAt(seconds,dwell){
 return {doors:Math.max(0,Math.min(1,seconds*2,(dwell-seconds)*2)),
  phase:seconds<3?'下车':seconds<dwell-1?'上车':'准备发车'};
}

import {occasion,quarter,roll,climate} from '../world/district-mods.js';
// Every route stays on the approach strip checked by detailPlan. Elapsed time,
// rather than frame count, decides the active pose when the tile streams in.
Object.assign(actions,{wave:[3.2,0],check:[4.6,0],wait:[6.7,0],run:[1.9,0],
 jog:[2.1,-3.8],read:[7.5,0],shelter:[9,0],look:[2.2,0],scan:[1.8,0]});
Object.assign(routines,{
 square:['walk','browse','wait','return','idle'],
 stop:['walk','check','wait','wave','return','idle'],
 parcel:['deliver','scan','unload','return','idle'],
 guard:['walk','look','wave','return','idle'],
 charge:['walk','scan','wait','collect','return','idle'],
 board:['walk','read','return','idle'],
 rack:['walk','scan','collect','return','idle'],
 water:['walk','stretch','return','idle'],
 bed:['walk','look','return','idle']
});
const shifts={
 rain:['walk','shelter','call','return','idle'],
 class:['walk','read','wave','return','idle'],
 pickup:['walk','check','wait','wave','return','idle'],
 train:['run','stretch','jog','idle'],
 browse:['walk','browse','look','pay','carry','idle'],
 commute:['walk','check','call','return','idle'],
 show:['walk','wave','look','wave','return','idle'],
 night:['walk','check','return','idle','idle','idle']
};
export function shiftFor(p,minute,days,rain,event){
 const h=minute/60,k=p.kind,d=quarter(p.x,p.z,p.zone),id=roll(p.seed,'job',10);
 const weekend=(days%7+7)%7>=5,peak=!weekend&&(h>=6&&h<9||h>=16&&h<19);
 let role=id<6?d.role:id<8?'neighbor':id===8?'office':'runner',script=p.behavior?.script??routine(k)??routines.bench;
 if(k==='site'||event==='move'||event==='repair'||k==='locker'&&id<4){role='worker';script=routines.parcel;}
 else if(rain)script=shifts.rain;
 else if(h<6||h>=22)script=shifts.night;
 else if(event==='evening')script=shifts.show;
 else if(event==='fair')script=shifts.browse;
 else if(d.key==='school'&&!weekend&&h>=6&&h<18){role=id<6?'student':'parent';script=role==='student'?shifts.class:shifts.pickup;}
 else if(k==='fitness'||role==='runner'&&!peak)script=shifts.train;
 else if(peak&&id<7)script=shifts.commute;
 else if(weekend&&id%2===0&&k==='kiosk')script=shifts.browse;
 const speed=(role==='runner'?1.12:role==='parent'?.92:1)*(.9+roll(p.seed,'pace',21)*.01);
 return {role,script,speed};
}
export function neighborhoodBehavior(p,t,wet){
 const {day,minute}=climate;
 const phase=day*200+Math.floor(minute/60)*2+Number(!!wet);
 if(p.phase!==phase){
  const event=occasion(p.x,p.z,p.zone,day,minute,wet);
  p.shift=shiftFor(p,minute,day,wet,event.kind);p.event=event;p.phase=phase;
 }
 const {role,script,speed}=p.shift;
 const state=behaviorAt(script,t*speed,p.seed,wet);
 state.role=role;state.speed=speed;state.phone||=state.key==='check'||state.key==='scan';
 return state;
}
