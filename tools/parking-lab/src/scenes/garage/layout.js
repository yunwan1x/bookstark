import {curvature} from '../../physics/physics.js'
import {fleet,credits,trafficFleet as neighbours} from '../../vehicles/fleet.js'
import {outdoorScenes,makeOutdoorLayout} from '../outdoor/outdoor-layout.js'
// Representative dimensions in metres. Eye height is measured from the ground.
export const cars = [
  {name:'家用轿车', w:1.82, l:4.66, h:1.48, wb:2.74, track:1.57, ratio:15, lock:540, rear:.94, suv:false, eye:1.18},
  {name:'中型 SUV', w:1.92, l:4.86, h:1.72, wb:2.87, track:1.65, ratio:16, lock:540, rear:1.03, suv:true, eye:1.43},
  {name:'两厢小车', w:1.74, l:4.12, h:1.51, wb:2.55, track:1.49, ratio:14, lock:490, rear:.77, suv:false, eye:1.21},
];

const halfPi = Math.PI / 2;
const pitch = 2.75;
const postWidth = .52;

// A right-hand bay is at +Z. Its inside edge after turning is at +X,
// as is the inside edge of a left-hand bay at -Z.
function constrainedBay(kind,side){
  const turn=side===1?'右':'左', outside=side===1?'左':'右';
  const [title,width,intrusion,tip]={
    double:['双柱',2.38,0,'交替看两侧后视镜，留意'+outside+'后角与立柱的间距。'],
    single:['单柱',2.50,0,'从'+turn+'镜找库口柱角，再看'+outside+'前角的外摆。'],
    wall:['靠墙',2.50,0,'从'+turn+'镜看墙角和车身的间距，再看'+outside+'侧邻车。'],
    protruding:['突出柱',pitch,.18,'以'+turn+'侧柱角判断余量，留意'+outside+'前角外摆。']
  }[kind];
  return {kind,side,width,intrusion,
    name:kind==='double'&&side===1?'窄位泊车':title+turn+'入库',
    desc:turn+'侧'+title+'车位',
    hint:(intrusion?'柱面越过库线中心 '+Math.round(intrusion*100)+' cm。':'')+
      '向'+turn+'打满倒车，'+tip+'提前减速，摆正时停稳。回正后再直退入位。'};
}

// Keep the first seven indices and names stable for saved lesson points.
export const scenes = [
  {kind:'normal', side:1, width:pitch, name:'倒车入库', desc:'右侧垂直车位', hint:'从起点向右打满倒车，观察左前角。提前减速，车身与车位线平行时停稳。回正后再直退入位。'},
  {name:'直线倒车', desc:'对齐车位后直退', hint:'保持方向盘居中，交替看两侧后视镜，对比左右车位线的间距。'},
  {name:'侧方停车', desc:'沿墙平行车位', hint:'向右打满倒入，按示范的车身角度停稳反打。与墙平行时停稳，回正车轮。'},
  {kind:'normal', side:-1, width:pitch, name:'左侧入库', desc:'左侧垂直车位', hint:'向左打满倒车，留意右前角的外摆。提前减速，与库线平行时停稳。回正后再直退。'},
  constrainedBay('double',1),
  {name:'窄路侧方停车', desc:'对排车旁多次挪车入位', hint:'右打满倒入，观察左前角与对排车。停稳后左打满倒车，再右打满前进，最后左打满倒车摆正。停稳回正，挂 P 挡。'},
  {name:'窄路侧方出库', desc:'从前后夹车中驶入窄路', hint:'左打满短进，停稳后右打满后退。再左打满驶出，留意右前角与前车。停稳后右打满驶入达标区，摆正回正，挂 P 挡。'},
  constrainedBay('double',-1),
  ...['single','wall','protruding'].flatMap(kind=>[constrainedBay(kind,1),constrainedBay(kind,-1)]),
  ...outdoorScenes
];

const colors = [0xe5ebf0, 0x324b68, 0xadafae, 0x972c35, 0x252931, 0xdde1dd, 0x6d777f, 0x356673, 0xe7e3da];

// The rear axle follows constant-radius arcs. Work backwards from the target
// to place the car at the exact turn-in point for each wheelbase and lock.
function reference(index, car, bay) {
  const {side=1,kind}=scenes[index];
  const R = 1 / Math.abs(curvature(car, side * car.lock));
  const offset = car.l / 2 - car.rear;
  if (index === 1) {
    const start = {x:0, z:-.65, yaw:0};
    return {start, route:[{wheel:0, ds:start.z - bay.z}]};
  }
  if (index === 2) {
    const shift = 2.65;
    const leftR = -1 / curvature(car, -car.lock);
    const theta = Math.acos(1 - shift / (R + leftR));
    const start = {x:(R + leftR) * Math.sin(theta), z:bay.z - shift, yaw:halfPi};
    return {start, route:[
      {wheel:car.lock, ds:-R * theta},
      {wheel:-car.lock, ds:-leftR * theta},
    ]};
  }
  // Leave enough run-up to square the car before the mirror reaches the post.
  const start = {x:R + offset, z:kind==='normal' ? 0 : -side*.65, yaw:halfPi};
  return {start, route:[
    {wheel:side * car.lock, ds:-R * halfPi},
    {wheel:0, ds:R - offset - side * (bay.z - start.z)},
  ]};
}

function perimeter() {
  return [-1, 1].flatMap(side => [
    {x:side*23.1, z:0, w:.2, l:18.2, yaw:0,kind:'perimeter'},
    {x:0, z:side*9.2, w:46, l:.2, yaw:0,kind:'perimeter'},
  ]);
}

// Course layouts use seven placement codes, independently of showroom order.
const hybrid=fleet.find(c=>c.id==='sealdmi')
function neighbour(type,n,modsOnly,localIds) {
  // Add the hybrid at the far end of B2 without moving either car next to
  // a practice bay. Outdoor layouts use their own explicit vehicle types.
  const model=n===1?hybrid:neighbours[type];
  return modsOnly&&!credits[model.id]&&!localIds.includes(model.id)
    ? fleet[[2,1,0,2,1,0,1][n % 7]] : model;
}

// Begin parked, take a short left arc and a right-lock reverse arc to
// create room. Continue forward on left then right lock to align in the
// aisle. A, B, C are cumulative left heading changes at the three stops.
// Integrating rear-axle dz over the arcs gives a total shift toward the
// opposite row of (L+R)*(1-cos(A)+cos(B)-cos(C)). Both ends are parallel
// so the centre-to-axle offset cancels, even with unequal lock radii.
function narrowReference(exit, car, slot, aisle) {
  const L=-1/curvature(car,-car.lock), R=1/curvature(car,car.lock);
  const A=6*Math.PI/180, B=16*Math.PI/180;
  const shift=slot.z-(aisle.right-slot.w/2);
  const C=Math.acos(Math.max(-1,1-Math.cos(A)+Math.cos(B)-shift/(L+R)));
  const leave=[
    {wheel:-car.lock,ds:L*A},
    {wheel:car.lock,ds:-R*(B-A)},
    {wheel:-car.lock,ds:L*(C-B)},
    {wheel:car.lock,ds:R*C},
  ];
  const inSlot={x:slot.x,z:slot.z,yaw:slot.yaw};
  const inLane={x:slot.x+(L+R)*(Math.sin(A)-Math.sin(B)+Math.sin(C)),
    z:slot.z-shift,yaw:slot.yaw};
  if(exit)return {start:inSlot,route:leave,
    target:{...inLane,w:slot.w,l:6.25,id:'出库',exit:true,target:true}};
  return {start:inLane,route:leave.reverse().map(({wheel,ds})=>({wheel,ds:-ds})),target:slot};
}

function narrowLayout(exit,car,modsOnly,localIds) {
  const bays=[], pillars=[], parked=[];
  const rowZ=-.25, slotLength=5.65;
  for(const side of [-1,1]){
    const parallel=side===1, count=parallel?3:7;
    for(let i=-count;i<=count;i++){
      const n=(parallel?26:8)+i;
      const bay={id:String(n).padStart(3,'0'),target:!exit&&parallel&&i===0,...(parallel
        ? {x:i*slotLength,z:7.6,w:2.6,l:slotLength,yaw:halfPi}
        : {x:i*pitch,z:rowZ,w:pitch,l:5.5,yaw:Math.PI})};
      bays.push(bay);
      if(parallel&&i===0)continue;
      const adjacent=parallel&&Math.abs(i)===1;
      const model=neighbour(adjacent?0:[3,2,0,5,1,6,4][n%7],n,modsOnly,localIds);
      parked.push({...model,x:bay.x,z:bay.z,yaw:bay.yaw,
        color:adjacent?(i>0?0x252931:0x324b68):n%2?model.color:colors[n%colors.length]});
    }
  }
  const slot=bays.find(b=>b.id==='026');
  const left=rowZ+bays[0].l/2, right=slot.z-slot.w/2;
  const aisle={left,right,center:(left+right)/2};
  for(const i of [-7.5,-4.5,-1.5,1.5,4.5,7.5])
    pillars.push({x:i*pitch,z:left-.3,w:.52,l:.52,yaw:0});
  return {narrowLane:true,exit,slot,aisle,bays,pillars,parked,walls:[],
    obstacles:[...pillars,...parked,...perimeter()],...narrowReference(exit,car,slot,aisle)};
}

export function makeLayout(index, car = cars[0], modsOnly=false, localIds=[]) {
  if(scenes[index]?.outdoor)return makeOutdoorLayout(scenes[index],car,(t,n)=>neighbour(t,n,modsOnly,localIds));
  if(index===5||index===6)return narrowLayout(index===6,car,modsOnly,localIds);
  const bays = [], pillars = [], parked = [], walls=[];
  const {side:targetSide=1,kind,width=pitch,intrusion=0}=scenes[index];
  for (const side of [-1, 1]) {
    const parallel = side === 1 && index === 2;
    const restricted = side===targetSide && kind && kind!=='normal';
    const count = parallel ? 3 : 7;
    // Saved reference points include the exact coordinates of every bay.
    // Keep the original millimetre spacing, including the 185 mm inset.
    const inset = restricted ? Math.round((pitch-width)*500)/1000 : 0;
    for (let i = -count; i <= count; i++) {
      // Leave an unmarked buffer on the far side of the partition.
      if(restricted && kind==='wall' && i===1)continue;
      const id = String((side === 1 ? 26 : 8) + i).padStart(3, '0');
      const target = side === targetSide && i === 0;
      const bay = parallel
        ? {x:6.5*i, z:7.6, w:2.6, l:6.5, yaw:halfPi, id, target}
        : {x:pitch*i - Math.sign(i)*inset, z:side*6.15, w:pitch-(i===0 ? 2*inset : 0),
           l:5.5, yaw:side === 1 ? 0 : Math.PI, id, target};
      bays.push(bay);
      if (target || i === -3 || (!parallel && i === (side === 1 ? 5 : 4))) continue;
      const n = Number(id);
      const type = parallel && i===3 ? 6 : (parallel || restricted) && Math.abs(i) === 1 ? 1 : [3,2,0,5,1,6,4][n % 7];
      const model=neighbour(type,n,modsOnly,localIds);
      const yaw = !parallel && n % 4 === 0 ? bay.yaw + Math.PI : bay.yaw;
      let color=n%2?model.color:colors[n % colors.length];
      // Adjacent cars can share a model. A second factory-style paint
      // colour keeps the practice car identifiable when reviewing a bay.
      if(side===targetSide&&Math.abs(i)===1&&car.id&&car.id===model.id&&color===car.color)
        color=i>0?0x616978:0x8a303a;
      parked.push({...model, x:bay.x, z:bay.z, yaw, color});
    }
    if (!parallel) {
      const post=x=>pillars.push({x,z:side*3.63,w:postWidth,l:postWidth,yaw:0});
      if(restricted){
        if(kind==='wall'){
          const w=.2;
          walls.push({x:(width+w)/2,z:side*6.25,w,l:5.7,h:3.6,yaw:0,name:'侧墙',kind:'wall'});
        }else{
          const x=width/2+postWidth/2-intrusion;
          if(kind==='double')post(-x);
          post(x);
        }
      }
      const columns = restricted ? [3.5*pitch-inset, 6.5*pitch-inset] : [1.5*pitch, 4.5*pitch, 7.5*pitch];
      for (const x of columns) {post(-x);post(x)}
    }
  }
  const obstacles = [...pillars, ...parked, ...walls, ...perimeter()];
  const target = bays.find(b => b.target);
  if(intrusion)target.intrusion=intrusion;
  return {kind,side:targetSide,bays,target,pillars,parked,walls,obstacles,...reference(index, car, target)};
}
