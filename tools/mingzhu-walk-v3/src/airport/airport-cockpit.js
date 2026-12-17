import {feet,knots} from './airport-flight.js';

import {applyFinish,interiorFinish} from '../buildings/interior-finishes.js';

const rad=Math.PI/180,ink='#a6ffcb',frost='#e1eeec',panel='#535d67',bezel='#303c46';
const digits=(n,w=3)=>String((n+w*360)%360).padStart(w,'0');
const degree=yaw=>Math.round(540-yaw/rad)%360;

function background(g,w,h){
  g.fillStyle='#0b1319';g.fillRect(0,0,w,h);
  g.lineWidth=1.4;g.font='bold 13px monospace';g.fillStyle=frost;g.strokeStyle=frost;
}
function text(g,word,x,y,color=frost){
  g.fillStyle=color;g.fillText(word,x,y);
}
function stroke(g,points,color,width=1.3){
  g.strokeStyle=color;g.lineWidth=width;g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
}
function pfd(g,w,h,p){
  background(g,w,h);
  const speed=knots(p.speed),altitude=feet(p.altitude),cx=w*.5,cy=h*.53;
  g.fillStyle='#26343f';g.fillRect(7,35,46,h-69);g.fillRect(w-52,35,45,h-69);
  g.save();g.beginPath();g.rect(56,27,w-112,h-63);g.clip();
  g.translate(cx,cy);g.rotate(p.bank);
  const y=p.pitch/rad*2.65;
  g.fillStyle='#367db6';g.fillRect(-w,-h,w*2,h+y);
  g.fillStyle='#8a6347';g.fillRect(-w,y,w*2,h);
  stroke(g,[[-w,y],[w,y]],frost,2);
  for(let n=-3;n<=3;n++)if(n){
    const Y=y+n*15,span=n%2?17:30;
    stroke(g,[[-span,Y],[span,Y]],frost);
    if(!(n%2)){text(g,Math.abs(n)*5,-span-24,Y+4);text(g,Math.abs(n)*5,span+7,Y+4);}
  }
  g.restore();
  stroke(g,[[cx-32,cy+3],[cx-15,cy+3],[cx-15,cy+9]],'#f4d976',2.3);
  stroke(g,[[cx+32,cy+3],[cx+15,cy+3],[cx+15,cy+9]],'#f4d976',2.3);
  g.fillStyle='#f2d578';g.fillRect(cx-2.5,cy+1,5,5);
  for(let i=-3;i<=3;i++){
    const s=Math.round(speed/10)*10+i*10,y=cy+(speed-s)*2.38;
    if(y>=43&&y<h-38&&s>=0){stroke(g,[[42,y],[52,y]],frost);text(g,s,12,y+4);}
    const f=Math.round(altitude/100)*100+i*100,a=cy+(altitude-f)*.26;
    if(a>=43&&a<h-38&&f>=0){stroke(g,[[w-51,a],[w-42,a]],frost);text(g,f,w-41,a+4);}
  }
  g.fillStyle='#0e181c';g.fillRect(2,cy-13,49,25);g.fillRect(w-50,cy-13,49,25);
  g.font='bold 19px monospace';text(g,speed,6,cy+7,ink);text(g,altitude,w-47,cy+7,ink);
  g.font='bold 13px monospace';text(g,'IAS',9,22);text(g,'ALT',w-36,22);
  text(g,digits(degree(p.heading))+'°',cx-16,h-13,ink);
  text(g,p.ground?'RWY '+(p.end??'--'):'V/S '+Math.round(feet(p.climb)*60),cx-39,17,ink);
}
function navigation(g,w,h,p,trace){
  background(g,w,h);
  const x=w/2,y=h-45;
  g.strokeStyle='#7d9fa6';g.setLineDash([4,4]);
  for(const r of [38,71,104]){
    g.beginPath();g.arc(x,y,r,-Math.PI+rad*13,-rad*13);g.stroke();
  }
  g.setLineDash([]);g.fillStyle='#314246';g.fillRect(5,h-24,w-10,20);
  g.save();g.translate(x,y);g.rotate(p.heading-Math.PI);g.strokeStyle='#a0b7a7';g.lineWidth=3;
  if(trace){
    const project=pt=>[(pt[0]-p.x)*.045,(pt[1]-p.z)*.045];
    stroke(g,[project(trace[0]),project(trace[1])],'#9fe4b6',3.2);
  }else stroke(g,[[0,-76],[0,36]],'#81aba5',2.3);
  g.restore();
  stroke(g,[[x,y+12],[x,y-14],[x-12,y-7],[x+12,y-7]],'#edd77c',2);
  text(g,'HDG '+digits(degree(p.heading)),8,18,ink);
  text(g,'HFE · 骆岗',w-91,18);
  text(g,knots(p.speed)+' KT',w-64,h-9);
  text(g,'合肥全景',10,h-9);
}
function engines(g,w,h,p,systems){
  background(g,w,h);
  if(systems){
    text(g,'SYSTEM',9,19,ink);
    text(g,p.gear?(p.gearTravel>.98?'GEAR   DOWN':'GEAR   MOVING'):(p.gearTravel<.02?'GEAR   UP':'GEAR   MOVING'),13,50,ink);
    for(const x of [43,w/2,w-43]){
      g.fillStyle=p.gearTravel>.82?'#7ddca6':'#495459';g.beginPath();g.roundRect(x-8,63,16,11,2);g.fill();
    }
    text(g,'FLAPS  '+p.flap,13,101,ink);text(g,p.ground?'ON GROUND':'AIRBORNE',13,125,ink);
    text(g,p.brake?'PARK BRK':p.footBrake?'BRAKING':'BRAKES FREE',13,151);
    return;
  }
  text(g,'ENGINE',10,17,ink);
  for(const x of [w*.28,w*.72]){
    g.strokeStyle='#96afaf';g.lineWidth=2;g.beginPath();g.arc(x,91,w*.166,Math.PI*.82,tau-.55);g.stroke();
    const a=Math.PI*.82+clampPower(p.power)*3.65;
    stroke(g,[[x,91],[x+Math.cos(a)*w*.15,91+Math.sin(a)*w*.15]],ink,2);
    text(g,Math.round(24+73*p.power)+'%',x-17,134,ink);
  }
  text(g,'THR '+Math.round(100*(p.thrust??0))+'%',10,h-11);
}
const tau=Math.PI*2;
const clampPower=x=>Math.max(0,Math.min(1,x));
export const cockpitStill={speed:0,altitude:0,climb:0,bank:0,pitch:0,heading:2.35,ground:true,brake:true,gear:true,gearTravel:1,flap:1,power:0,seconds:0};

export function cockpitModel(v,root,trace,airline){
  const {T}=v,k=v.kit(root),screens=[];
  // One game cabin. Use the same finish on the walk-in and seated views.
  const sample=airline?.gate==='B07'&&airline.code==='JD'&&airline.model==='A320neo';
  let coated=k.box,matte=k.box;
  if(sample){
    const paint=interiorFinish(T,'powderCoat');
    // Borrow the fine grain, not the passenger seats' shared reflectance.
    const grain=applyFinish(T,v.material({}),'seatVinyl');
    grain.roughness=.96;grain.bumpScale=.00036;
    coated=(...a)=>k.finishBox(paint,...a);
    matte=(...a)=>k.finishBox(grain,...a);
  }
  function display(x,y,z,w,h,type){
    // The side-by-side frames are .452 apart. Leave a slim reveal between painted rims.
    coated(x,y,z,w+(sample?.047:.055),h+.056,.106,sample?'#3e5163':bezel);
    matte(x,y,z-.052,w+.014,h+.014,.034,sample?'#343e46':'#202931');
    // Catch a trace of sky along the glass edge, without a layer over the live face.
    // The four returns fit the .007 matte margin and stay behind z-.074.
    if(sample)for(const s of [-1,1]){
      coated(x,y+s*(h/2+.0034),z-.071,w,.007,.0015,s>0?'#88a3b5':'#425668',0,s*.62);
      coated(x+s*(w/2+.0034),y,z-.071,.007,h+.014,.0015,s>0?'#627a8c':'#4c6375',-s*.62);
    }
    const draw=(g,w,h,p)=>type==='pfd'?pfd(g,w,h,p):type==='nav'?navigation(g,w,h,p,trace):engines(g,w,h,p,type==='sys');
    const repaint=k.face(x,y,z-.074,w,h,(g,w,h)=>draw(g,w,h,cockpitStill),Math.PI,true,192);
    screens.push({repaint,draw});
  }
  // A shallow glareshield, six avionics screens and a central throttle quadrant.
  coated(0,.53,1.59,2.76,1.06,.62,sample?'#7890a5':panel);
  if(sample){
    // An 18 mm chamfer inside the original hood bounds. Reuse the vinyl grain.
    const r=.018,edge=r*Math.SQRT2;
    matte(0,1.153-r/2,1.51,2.95,.133-r,.81,'#414b56');
    matte(0,1.2195-r/2,1.51+r/2,2.95,r,.81-r,'#515e6a');
    matte(0,1.2195-r,1.105+r,2.948,edge,edge,'#657381',0,Math.PI/4);
  }else k.box(0,1.153,1.51,2.95,.133,.81,'#282f37');
  coated(0,1.245,1.30,1.60,.111,.23,sample?'#536a81':'#38454f');
  k.box(0,1.24,1.16,1.48,.042,.039,'#84969e');
  function control(name,x,y,z){
    const group=new T.Group();group.name=name;group.position.set(x,y,z);root.add(group);
    return {group,kit:v.kit(group)};
  }
  const sticks=[],lever=control('双油门',0,.634,.48),pedals=control('方向脚蹬',-.62,.25,.89);
  const y=.859,z=1.25;
  for(const side of [-1,1]){
    display(side*1.014,y,z,.406,.365,'pfd');
    display(side*.562,y,z,.401,.361,'nav');
    k.box(side*1.15,1.018,1.49,.44,.12,.24,'#495865');
    k.cyl(side*1.22,.889,.28,.117,.15,.117,'#1b252e');
    const stick=control('操纵杆',side*1.22,.931,.28);sticks.push(stick.group);
    stick.kit.rod(0,0,0,-side*.03,.154,.11,.085,'#4b525a');
    stick.kit.ball(-side*.037,.14,.134,.117,.17,.139,'#242c35');
    pedals.kit.box(side*.14,0,0,.19,.19,.048,'#84929a');
    k.box(side*1.20,.621,.34,.33,.15,1.14,'#475461');
    k.box(side*1.31,.882,1.24,.175,.216,.31,'#73838b');
    k.box(side*.96,.589,1.151,.08,.105,.054,'#677784');
    k.cyl(side*.882,1.271,1.141,.044,.034,.046,'#b3b5aa');
    k.cyl(side*.806,1.271,1.141,.044,.034,.046,'#b3b5aa');
    k.box(side*.618,.441,.095,.43,.16,.403,'#5a6875');
    k.box(side*.619,.707,-.144,.459,.52,.124,'#576574',0,.15);
    k.box(side*.619,.993,-.195,.305,.206,.127,'#667481');
    for(const u of [-.13,.13]){
      k.box(side*.62+u,.192,.04,.038,.37,.041,'#8f999e');
      k.box(side*.62+u,.073,.008,.045,.061,.54,'#303b42');
    }
  }
  display(0,.864,z,.363,.314,'engine');
  display(0,.492,z,.363,.297,'sys');
  for(let i=-3;i<=3;i++){
    k.box(i*.159,1.266,1.229,.105,.043,.046,'#a5bcab');
    k.cyl(i*.16,1.261,1.146,.05,.035,.05,i%2?'#9ea8ab':'#687780');
  }
  coated(0,.276,.523,.504,.547,1.506,sample?'#72899e':panel);
  matte(0,.568,.578,.479,.051,1.379,sample?'#4c5b68':'#293640');
  for(const side of [-1,1]){
    k.box(side*.12,.60,.997,.195,.062,.37,'#101f23');
    for(let r=0;r<5;r++)for(let c=0;c<4;c++)k.box(side*.12+(c-1.5)*.038,.636,.88+r*.044,.025,.017,.021,'#758a89');
    k.box(side*.105,.597,.52,.143,.072,.393,'#3d4a56');
    lever.kit.rod(side*.106,0,0,side*.106,.201,-.09,.038,'#a6afb0');
    lever.kit.rod(side*.158,.201,-.09,side*.053,.201,-.09,.059,'#202831');
    k.box(side*.19,.627,.14,.094,.068,.24,'#62747c');
    k.box(side*.198,.677,.19,.066,.045,.089,side>0?'#d7cabb':'#292f37');
  }
  // Physical frames around clear windscreens. The exterior is rendered beyond them.
  const frame='#5b6874';
  for(const side of [-1,1]){
    k.rod(side*.065,1.265,1.86,side*.055,2.13,2.02,.095,frame);
    k.rod(side*1.44,1.178,1.15,side*.966,2.10,1.80,.123,frame);
    k.rod(side*1.49,1.09,-.22,side*1.29,2.09,.49,.115,frame);
    k.rod(side*.95,2.09,1.80,side*.06,2.13,2.02,.097,frame);
    k.rod(side*1.43,1.181,1.15,side*.074,1.265,1.86,.107,'#5c6970');
    k.rod(side*1.49,1.103,-.24,side*1.43,1.18,1.15,.105,frame);
    k.box(side*1.53,.558,.49,.24,1.10,2.32,'#73818c');
    coated(side*1.39,1.02,.92,.32,.124,1.12,sample?'#849cac':'#65737c');
    k.box(side*1.45,1.74,-.773,.19,1.15,.70,'#8b989f');
  }
  k.box(0,2.238,.302,2.903,.213,3.48,'#78838b');
  coated(0,2.132,.925,1.076,.168,1.52,sample?'#617889':'#4c5a63',0,-.11);
  for(let i=0;i<11;i++){
    k.box(0,2.049,.36+i*.099,1.046,.054,.007,'#7a898d');
    for(let j=0;j<6;j++){
      const X=(j-2.5)*.147,Z=.403+i*.097;
      k.box(X,2.016,Z,.069,.047,.037,'#3a4650');
      k.box(X,1.989,Z,.043,.011,.025,(i+j*5)%9===0?'#90ae98':'#b2b8ae');
    }
  }
  k.box(0,-.08,.476,3.20,.16,2.73,'#5a6571');
  let painted=-1;
  return {paint(p){
    for(const stick of sticks)stick.rotation.set(-.42*(p.stickY??0),0,-.38*(p.stickX??0));
    lever.group.rotation.x=.8*(p.thrust??0);
    pedals.group.rotation.y=-.43*(p.pedal??0);
    pedals.group.rotation.x=p.footBrake?.24:0;
    if(p.seconds<painted+.142&&p.seconds>=painted)return;
    painted=p.seconds;
    for(const {repaint,draw} of screens)repaint((g,w,h)=>draw(g,w,h,p));
  }};
}
