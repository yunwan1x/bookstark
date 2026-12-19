import {impacts} from './drive-impact.js';
import {actor,day,model,streetBike,walk} from '../gameplay/daily-life.js';
import {foldUmbrella,pramPassenger} from '../world/neighborhood-scenes.js';
import {turnAngle} from './traffic-flow.js';

export const crossingCycle = 68;
export const walkStart = 56;
export const walkEnd = 65;
const stripe = -3.14;
const slots = [
  {lane: -.74, delay: .22, speed: 1.24, out: 12.0},
  {lane: .58, delay: .90, speed: 1.36, out: 11.4},
  {lane: -.19, delay: 2.04, speed: 1.21, out: 10.6},
  {lane: .26, delay: 2.95, speed: 1.29, out: 10.2},
];
const plans = new WeakMap();
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function frameAt(site,time){
  if(site.clock)return site.clock.frame(time);
  const t=time+site.offset-walkStart,cycle=Math.floor(t/crossingCycle);
  return {cycle,elapsed:t-cycle*crossingCycle,current:{total:crossingCycle}};
}
const epoch=(site,time)=>frameAt(site,time).cycle;
const walkReadout=(site,time)=>site.clock?.pedestrian(time)??pedestrianReadout(time,site.offset);
const key = (x, z) => Math.floor(x / 96) + ',' + Math.floor(z / 96);

export function pedestrianReadout(time, offset) {
  const clock = ((Math.floor(time + offset) % crossingCycle) + crossingCycle) % crossingCycle;
  const walk = clock >= walkStart && clock < walkEnd;
  return {
    walk,
    flashing: walk && clock >= walkEnd - 3,
    seconds: walk ? walkEnd - clock : walkStart - clock + (clock >= walkEnd ? crossingCycle : 0),
  };
}

export function pedestrianDemand(minute, seed) {
  if (minute >= 1350 || minute < 360) return seed % 4 === 0 ? 2 : 1;
  if (minute >= 430 && minute < 570 || minute >= 1005 && minute < 1170) return seed % 3 === 0 ? 3 : 4;
  return seed % 3 === 1 ? 3 : 2;
}

function countFor(site, arm, cycle) {
  let row = plans.get(arm);
  if (row?.cycle !== cycle) {
    const seed = site.id * 7 + (arm.index ?? Math.round(Math.abs(arm.yaw) * 13));
    row = {cycle, count: pedestrianDemand(day.minute, seed)};
    plans.set(arm, row);
  }
  return row.count;
}

function travel(arm, index) {
  const slot = slots[index], span = arm.width + 1.80;
  return {slot, span, end: slot.delay + span / slot.speed};
}

// Preserve the whole swept area including the two waiting areas and
// the return trip along the pavement, independently of the current phase.
export function reserveCrossings(sites,lanes){
  const first=stripe+Math.min(...slots.map(s=>s.lane));
  const last=stripe+Math.max(...slots.map(s=>s.lane+s.out));
  for(const site of sites)for(const arm of site.arms){
    if(!(arm.paint&1))continue;
    const center=-(arm.width-arm.inbound)/2,half=travel(arm,0).span/2;
    lanes.line(...arm.at(center-half,stripe),...arm.at(center+half,stripe),1.55);
    for(const side of [center-half,center+half])
      lanes.line(...arm.at(side,first),...arm.at(side,last),1.06);
  }
}

export function crossingOccupied(site, arm, time) {
  if (!(arm.paint & 1)) return false;
  const {cycle,elapsed}=frameAt(site,time);
  if (elapsed < slots[0].delay || elapsed > arm.width / 1.20 + 4.6) return false;
  const count = countFor(site, arm, cycle);
  for (let i = 0; i < count; i++) {
    const {slot, end} = travel(arm, i);
    if (elapsed >= slot.delay && elapsed < end) return true;
  }
  return false;
}

export function crossingPose(site, arm, time, index = 0, sidewalkReach=arm.curbLimit) {
  const {cycle,elapsed,current}=frameAt(site,time);
  const {slot, span, end} = travel(arm, index);
  const dir = (cycle + site.id + index) % 2 === 0 ? 1 : -1;
  const center = -(arm.width - arm.inbound) / 2, v = stripe + slot.lane;
  const across = arm.yaw + dir * Math.PI / 2;
  if (elapsed < end) {
    const f = clamp((elapsed - slot.delay) * slot.speed / span, 0, 1);
    const [x,z] = arm.at(center + dir * (f - .5) * span, v);
    const active = elapsed >= slot.delay;
    return {x,z,heading:across,active,moving:active,stage:active?'crossing':'waiting',direction:dir};
  }

  // After reaching the curb, follow the pavement away from the junction and return for
  // the next phase. Opposing streams use separate stripes and separate curb paths.
  const away = elapsed - end, before = Math.max(0, current.total - elapsed - 2.15);
  const limit = Math.min(slot.out, sidewalkReach?.[dir > 0 ? 1 : 0] ?? slot.out);
  const outward = away <= before, distance = Math.min(limit, (outward ? away : before) * slot.speed);
  const moving = distance < limit && distance > .001;
  const [x,z] = arm.at(center + dir * span * .5, v + distance);
  const nextAcross = arm.yaw - dir * Math.PI / 2;
  const turnBack = clamp((away - before + .9) / 1.8, 0, 1);
  let heading = arm.yaw + Math.PI * turnBack;
  if (away < .7) heading = across + turnAngle(across,arm.yaw) * away / .7;
  if (before < .75) heading = nextAcross + turnAngle(nextAcross,arm.yaw + Math.PI) * before / .75;
  return {x,z,heading,active:false,moving,stage:moving?'sidewalk':distance>.05?'resting':'waiting',direction:dir};
}

export function yielding(time,next,prev,nearby,turn) {
  if (!prev || !nearby) return false;
  const sin = Math.sin(next.heading), cos = Math.cos(next.heading);
  const front = next.halfLength ?? 2;
  for (const {site,arm} of nearby) {
    if (Number.isFinite(next.y) && Number.isFinite(arm.floor) && Math.abs(next.y-arm.floor)>2.17) continue;
    const dx=next.x-arm.x,dz=next.z-arm.z,u=dx*arm.cs-dz*arm.sn,v=dx*arm.sn+dz*arm.cs;
    if (Math.abs(u)>arm.width+6 || v < -13 || v > 29) continue;
    const cycle = Math.floor(epoch(site,time)), alignment=Math.cos(next.heading-arm.yaw);
    if (crossingOccupied(site,arm,time)) {
      const nose=v+front*alignment;
      const previousNose=(prev.x-arm.x)*arm.sn+(prev.z-arm.z)*arm.cs+front*alignment;
      if (alignment<-.74 && Math.abs(u)<arm.inbound*.5+.36 && previousNose>=0 && nose<0) return true;
      if (Math.abs(v-stripe)>=front+4) continue;
      const count = countFor(site,arm,cycle);
      for (let i=0;i<count;i++) {
        const p = crossingPose(site,arm,time,i);
        if (!p.active) continue;
        const rx=p.x-next.x,rz=p.z-next.z;
        const ahead=rx*sin+rz*cos,side=Math.abs(rx*cos-rz*sin);
        if (ahead>-.15 && ahead<front+1.42 && side<(next.halfWidth??1)+.60 &&
          (p.x-prev.x)*sin+(p.z-prev.z)*cos>=ahead-.0001) return true;
      }
    }
    if (alignment>=-.86||Math.abs(u)>=arm.inbound*.5+.2||v<front-.3||v>=27||(prev.speed??8)>=.35)continue;
    const greenAge = site.clock ? site.clock.read(time,arm.axis,turn?.(arm,prev)).age :
      ((time + site.offset) % crossingCycle + crossingCycle) % crossingCycle - (arm.axis===0 ? 0 : 28);
    if (greenAge>=0 && greenAge<3.2 && greenAge<.33+Math.max(0,v-front)*.106) return true;
  }
  return false;
}

function accessories(ctx,root) {
  const pram = model(ctx,root,'过街婴儿车',p=>{
    for(const x of [-.24,.24])for(const z of [-.25,.25])p.ball(x,.13,z,.087,.22,.22,'#384544');
    p.ball(0,.54,0,.52,.41,.70,'#97aaa0');p.ball(0,.73,.17,.54,.39,.46,'#799789');
    for(const x of [-.23,.23])p.rod(x,.24,.19,x,1.01,-.43,.042,'#697578');
    p.rod(-.23,1.01,-.43,.23,1.01,-.43,.041,'#4e5d58');
  });
  const bike = streetBike(ctx,root,'推行过街的共享单车',false,'#5b90a2');
  return {pram,bike,animateBaby:pramPassenger(ctx,pram)};
}

export function crossingViews(ctx,world,ground,sites,{clear,glow,cue}) {
  const {T,materials}=ctx;
  const cells=new Map(),used=new Map(),spare=[];
  for (const site of sites) for (const arm of site.arms) {
    if (!(arm.paint&1)) continue;
    const k=key(arm.x,arm.z);
    if (!cells.has(k)) cells.set(k,[]);
    cells.get(k).push({site,arm});
  }
  const shadowMaterial=new T.MeshBasicMaterial({
    map:glow,color:0x322c23,transparent:true,opacity:.36,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-2,
  });
  const shadows=new T.InstancedMesh(materials.panel,shadowMaterial,24);
  const stamp=new T.Object3D();
  shadows.name='过街行人接地阴影';shadows.frustumCulled=false;shadows.count=0;world.add(shadows);

  function rig() {
    const root=new T.Group();root.name='路口过街客流';world.add(root);
    const people=[1,3,0,2].map((style,i)=>{
      const person=actor(ctx,root,style);
      person.group.name=i%2?'对向行人':'同向行人';
      const umbrella=foldUmbrella(T,person,['#5c7a89','#a55650','#d3ad78','#62897a'][i]);
      const bag=model(ctx,person.rig.torso,'行人背包',b=>{
        b.ball(0,.32,-.142,.25,.35,.186,'#475964');
        b.box(0,.237,-.233,.159,.106,.020,'#8e9a93');
        for(const x of [-.075,.075])b.box(x,.405,.115,.035,.25,.024,'#485862');
      });
      return {person,umbrella,bag};
    });
    return {root,people,...accessories(ctx,root)};
  }

  function sidewalk(arm) {
    const center=-(arm.width-arm.inbound)/2,span=arm.width+1.80;
    return [-1,1].map(dir=>{
      const side=center+dir*span*.5;
      let reach=0;
      for (let d=1.5;d<=13.5;d+=1.5) {
        if ([-.75,.59].some(lane=>!clear(...arm.at(side,stripe+lane+d)))) break;
        reach=d;
      }
      return reach;
    });
  }

  let selected=[],lastX=Infinity,lastZ=Infinity,lastMode='',lastNote='';
  function select(x,z,mode) {
    if (mode===lastMode && (x-lastX)**2+(z-lastZ)**2<16) return;
    lastX=x;lastZ=z;lastMode=mode;
    const close=[],a=Math.floor(x/96),b=Math.floor(z/96);
    if (mode!=='overview') for (let i=a-1;i<=a+1;i++) for (let j=b-1;j<=b+1;j++)
      for (const row of cells.get(i+','+j)??[]) {
        const dist=(row.arm.x-x)**2+(row.arm.z-z)**2;
        if (dist<84**2) close.push({...row,dist});
      }
    selected=close.sort((a,b)=>a.dist-b.dist).slice(0,mode==='smooth'?4:6);
    const wanted=new Set(selected.map(e=>e.arm));
    for (const [arm,view] of used) if (!wanted.has(arm)) {
      view.root.visible=false;used.delete(arm);spare.push(view);
    }
    for (const {arm} of selected) if (!used.has(arm)) {
      arm.walkReach??=sidewalk(arm).map((d,i)=>Math.min(d,arm.curbLimit?.[i]??Infinity));
      const view=spare.pop()??rig();
      view.root.visible=true;used.set(arm,view);
    }
  }

  function update(x,z,t,overview,{rain,smooth,y,yaw,listen}) {
    select(x,z,overview?'overview':smooth?'smooth':'detail');
    let shadowCount=0,near=null;
    for (const {site,arm} of selected) {
      const view=used.get(arm),cycle=Math.floor(epoch(site,t));
      const count=countFor(site,arm,cycle);
      const pattern=(site.id*11+arm.index*3)%7;
      view.pram.visible=pattern===0||pattern===5;
      if(view.pram.visible)view.animateBaby(t);
      view.bike.visible=count===4&&pattern%3===1;
      for (const [index,{person,umbrella,bag}] of view.people.entries()) {
        person.group.visible=index<count;
        if (!person.group.visible) continue;
        const pose=crossingPose(site,arm,t,index,arm.walkReach);
        let {x:X,z:Z,heading,moving}=pose;
        const Y=ground(X,Z)+.177,q=impacts.pedestrian('cross:'+site.id+':'+arm.index+':'+index,X,Y,Z,heading,person.group);
        if(q){X=q.x;Z=q.z;}
        walk(person,t,X,Y,Z,heading,moving?.80:0);
        const usePram=index===0&&view.pram.visible,useBike=index===3&&view.bike.visible;
        const open=rain&&!usePram&&!useBike&&(index!==2||pattern%2===0);
        umbrella(open,3.4);
        bag.visible=index===1||index===2&&pattern%2===1;
        if (open) {
          person.rig.armR.rotation.x=-.43;person.rig.forearmR.rotation.x=-1.14;
        } else if (usePram || useBike) {
          const prop=usePram?view.pram:view.bike,forward=usePram?.68:.33,side=useBike?.59:0;
          const sin=Math.sin(heading),cos=Math.cos(heading);
          prop.position.set(X+sin*forward+cos*side,Y,Z+cos*forward-sin*side);
          prop.rotation.y=heading;
          person.rig.armR.rotation.x=-.76;
          if (usePram) person.rig.armL.rotation.x=-.76;
        } else if (!moving && pose.stage==='waiting') {
          person.rig.head.rotation.y=.42*Math.sin(t*1.48+index);
        }
        stamp.position.set(X,Y+.035,Z);stamp.rotation.set(-Math.PI/2,0,0);
        stamp.scale.set(.91,.78,1);stamp.updateMatrix();shadows.setMatrixAt(shadowCount++,stamp.matrix);
      }
      const distance=Math.hypot(x-arm.x,z-arm.z);
      if (listen && distance<14 && Math.abs(y-arm.floor)<1.8 && (!near||distance<near.distance) &&
          walkReadout(site,t).walk) near={site,arm,distance};
    }
    shadows.count=shadowCount;shadows.visible=shadowCount>0;
    if (shadowCount) shadows.instanceMatrix.needsUpdate=true;
    shadowMaterial.opacity=rain?.25:.36;
    if (near) {
      const {site,arm,distance}=near,beat=walkReadout(site,t).flashing?.33:.71;
      const tag=site.id+'/'+arm.index+'/'+Math.floor(t/beat);
      if (tag!==lastNote) {
        lastNote=tag;
        const pan=clamp(((arm.x-x)*Math.cos(yaw)-(arm.z-z)*Math.sin(yaw))/13,-.76,.76);
        cue(.53*(1-distance/14),pan);
      }
    }
  }
  return update;
}
