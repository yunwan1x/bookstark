// Local x points to the right of runway 14, local z runs along its centreline.
import {core,front,wingGates} from './terminal-plan.js';
import {equipment,schedule} from './airport-fleet.js';
import {flightRunway,thresholdExtension} from './airport-flight.js';
import {randomStream} from '../core/city-simulation.js';
const mod=(a,n)=>(a%n+n)%n,pi=Math.PI,clamp=v=>Math.min(1,Math.max(0,v)),mix=(a,b,f)=>a+(b-a)*f;
const cities=['海口','青岛','成都','北京','厦门','广州','昆明','重庆','西安','大连','深圳','长沙','珠海','贵阳','哈尔滨'];
export function airportPlan(points,seed='luogang/T2',options={}){
 const axis=flightRunway(points),r=randomStream(seed);
 const count=wingGates.length,remotes=3;
 const center=options.center??1230,wall=core,depth=-front;
 const spans=224;
 const destinationStart=Math.floor(r()*cities.length);
 const fleet=schedule(randomStream(seed+"/equipment"));
 const slots=Array.from({length:count+remotes},(_,i)=>{
  const remote=i>=count,id=remote?i-count:i;
  const gate=(remote?'C':'B')+String(id+1).padStart(2,'0');
  const layout=wingGates[i];
  const x=remote?-118:core+layout.stand[1],z=remote?1724+id*56:center-layout.stand[0];
  const spec=equipment(fleet[i],gate,remote,r),{airline}=spec;
  const destination=cities[(i*7+destinationStart)%cities.length];
  return {...spec,...layout,gate,remote,id,i,x,z,yaw:-pi/2+(layout?.angle??0),flight:airline.code+(1120+Math.floor(r()*7480)),destination,
   cargo:remote&&id===2,jetway:!remote,
   accent:['#157879','#135681','#236c91','#326457'][Math.floor(r()*4)],load:68+Math.floor(r()*41),offset:-1};
 });
 const main=slots.filter(s=>!s.remote),other=slots.filter(s=>s.remote&&!s.cargo);
 const movements=[main[4],main[7],other[0],main[10]].filter(Boolean);
 const period=movements.length*146;
 movements.forEach((s,i)=>{s.offset=i*146;});
 // One runway. At each 146 s interval a departure clears it before
 // an inbound flight flares. Arrivals turn off before the next departure.
 function state(s,time){
  const phase=s.offset<0?null:mod(time+109-s.offset,period);
  const t=phase==null?303+mod(time+s.i*33,period-304):phase>=308?phase-146:phase;
  const result={x:s.x,z:s.z,yaw:s.yaw,alt:0,pitch:0,gear:true,phase:t,docked:phase==null||phase>=437,bridge:0,stage:'靠桥',boarding:false};
  function place(stage,x,z,yaw=-pi/2,alt=0,pitch=0){
   return Object.assign(result,{stage,x,z,yaw,alt,pitch,gear:alt<78});
  }
  const L=axis.length,n=152-thresholdExtension,far=L-452,turn=31;
  if(t<24){
   const f=t/24;
   if(f<.54)return place('推出',mix(s.x,-80,f/.54),s.z);
   const a=(f-.54)/.46*pi/2;
   return place('推出',-80+18*Math.sin(a),s.z+18*(1-Math.cos(a)),-pi/2-a);
  }
  if(t<94)return place('滑出',-62,mix(s.z+18,n,(t-24)/70),-pi);
  if(t<104){
   const a=(t-94)/10*pi;
   return place('进入跑道',-turn-turn*Math.cos(a),n-turn*Math.sin(a),pi-a);
  }
  if(t<162){
   const u=t-104,d=n+8*u+1.15*Math.min(26,u)**2+Math.max(0,u-26)*59.8;
   return place(u<25?'滑跑':'起飞',0,d,0,Math.max(0,u-25)*9.3,-.126*clamp((u-22)/3));
  }
  // A wide circuit around the east side keeps both ends of the flight
  // continuous from the ground, the control tower and the pilot camera.
  if(phase!==null&&phase>=162&&phase<308){
   const f=(phase-162)/146,u=1-f;
   const start=n+8*58+1.15*26**2+32*59.8,end=331-22*(2*(far-331)/38-10);
   const x=2950*(1-Math.cos(2*pi*f)),z=start*u+end*f+2500*Math.sin(2*pi*f);
   const yaw=Math.atan2(2950*2*pi*Math.sin(2*pi*f),end-start+2500*2*pi*Math.cos(2*pi*f));
   return place('盘旋',x,z,yaw,33*9.3*u+22*6.1*f+510*Math.sin(pi*f),-.12*Math.cos(pi*f));
  }
  if(t<222){
   const u=t-162;
   // At 22 s the main gear touches. Integrate a smooth braking run.
   const rest=38,top=2*(far-331)/rest-10,f=clamp((u-22)/rest);
   const z=u<22?331+top*(u-22):331+rest*(top*f-(top-10)*f*f*.5);
   return place(u<22?'进近':'着陆',0,z,0,Math.max(0,22-u)*6.1,-.053*clamp((26-u)/5));
  }
  if(t<232){
   const a=(t-222)/10*pi;return place('脱离跑道',-turn+turn*Math.cos(a),far+turn*Math.sin(a),-a);
  }
  if(t<283)return place('滑入',-62,mix(far,s.z+24,(t-232)/51),-pi);
  if(t<291){
   const f=(t-283)/8,a=clamp(f*1.62)*pi/2;
   return place('入位',-62-24*(1-Math.cos(a))+(s.x+86)*clamp((f*1.62-1)/.62),s.z+24-24*Math.sin(a),-pi+a);
  }
  const left=phase==null?period-t:period-phase;
  result.bridge=s.remote?0:phase==null?1:clamp(Math.min(t-291,left)/8);
  result.boarding=!s.cargo&&left<104&&left>10;
  result.stage=s.cargo?'装卸货物':t<320?'下客':left<10?'关舱':result.boarding?'登机中':'地面保障';
  return result;
 }
 return {axis,slots,main,other,movements,period,state,center,wall,depth,spans,
   at:(x,z)=>axis.at(z,x),yaw:axis.yaw,seed};
}
