import {plazaPhysics} from './expressway-kit.js';
import {tollPlaza} from './toll-plaza.js';
import {elevatedPlan} from './elevated-guide.js';
import {elevatedFleet} from './elevated-fleet.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

const floor=5.38;
const font='"Noto Sans CJK SC","Microsoft YaHei","PingFang SC",sans-serif';
const white='#fffef5';
const rampKinds=new Set(['confirm','entry','exit','ramp']);
const weather=(dark,wet)=>wet>.22?'雨天路滑　减速慢行':dark>.42?'夜间行车　注意车距':'保持车距　谨慎驾驶';

function arrow(g,x,y,size,side){
  g.save();g.translate(x,y);g.scale(size,size);
  if(side)g.scale(side,1);
  const points=side?[[-.43,.5],[-.43,.09],[.05,-.39],[-.13,-.39],[-.13,-.56],[.4,-.56],[.4,-.03],[.23,-.03],[.23,-.27],[-.23,.18],[-.23,.5]]:
    [[-.104,.5],[-.104,-.12],[-.36,.075],[-.36,-.15],[0,-.5],[.36,-.15],[.36,.075],[.104,-.12],[.104,.5]];
  g.beginPath();for(const [a,b] of points)g.lineTo(a,b);g.closePath();g.fillStyle=white;g.fill();g.restore();
}
function draw(p,branch,message){
  return (g,w,h)=>{
    g.save();g.scale(h,h);
    const width=w/h,c=width/2;
    const text=(s,x,y,size,max,fill=white)=>{
      g.fillStyle=fill;g.textAlign='center';g.textBaseline='middle';
      g.font='700 '+size+'px '+font;g.fillText(s,x,y,max);
    };
    if(p.kind==='led'){
      g.fillStyle='#101818';g.fillRect(0,0,width,1);
      g.shadowColor='#e89229';g.shadowBlur=h*.024;
      text(message,c,.48,.58,width-.24,'#ffba35');
      g.shadowBlur=0;g.fillStyle='#0003';for(let j=0;j<60;j++)g.fillRect(0,j/60,width,.005);
      g.restore();return;
    }
    const dest=branch??p.dest;
    const ref=dest?.route||(dest?.main||!dest?p.ref:null);
    const green=ref||p.motorway||p.kind==='tollAhead';
    const bg=g.createLinearGradient(0,0,0,1);bg.addColorStop(0,green?'#118564':'#116ac5');bg.addColorStop(1,green?'#006b51':'#034799');
    g.fillStyle=bg;g.fillRect(0,0,width,1);g.lineWidth=.022;g.strokeStyle=white;
    g.beginPath();g.roundRect(.033,.033,width-.066,.934,.062);g.stroke();
    function badge(x,y){
      g.save();g.translate(x,y);
      g.fillStyle='#005b40';g.strokeStyle=white;g.lineWidth=.014;
      g.beginPath();g.roundRect(-.36,-.165,.72,.33,.03);g.fill();g.stroke();
      g.fillStyle='#c83b30';g.fillRect(-.35,-.155,.7,.063);text(ref,0,.02,.20,.66);g.restore();
    }
    function limit(x,y,scale,value){
      g.save();g.translate(x,y);g.scale(scale,scale);
      g.fillStyle=white;g.beginPath();g.arc(0,0,.34,0,Math.PI*2);g.fill();
      g.strokeStyle='#cc2823';g.lineWidth=.055;g.beginPath();g.arc(0,0,.30,0,Math.PI*2);g.stroke();
      text(value,0,-.01,.29,.5,'#172125');g.restore();
    }
    if(p.kind==='tollAhead'){
      text(p.name,c,.302,.344,width-.18);
      text('前方 '+p.distance+' m',c,.706,.268,width-.3);
    }else if(['mergeAhead','bendAhead','rampAhead'].includes(p.kind)){
      const merge=p.kind==='mergeAhead',bend=p.kind==='bendAhead';
      const desc=merge?'前方并入主线':bend?(p.side<0?'前方左弯':'前方右弯'):'前方上匝道';
      const sub=bend?'减速慢行':p.guide;
      text(desc,c,.30,.342,width-.18);
      if(merge){
        // A pair of converging lanes, not a lane-change instruction.
        g.strokeStyle=white;g.lineWidth=.046;g.beginPath();g.moveTo(.35,.88);g.lineTo(.35,.56);
        g.moveTo(.53,.87);g.quadraticCurveTo(.53,.75,.35,.67);g.stroke();
      }else arrow(g,.40,.72,.32,bend?p.side:0);
      text(sub,c+.22,.705,.253,width-.88);
    }else if(branch){
      const name=branch.name||'连接匝道';
      const direction=branch.toward?'向'+branch.toward:'';
      const sub=branch.main?'直行':p.kind==='advance'?
        (direction?direction+'  ':'')+(p.distance>=1000?p.distance/1000+' km':p.distance+' m'):
        direction||(ref?'高速入口':'出口');
      text(name,c,.302,.352,width-.18);
      if(ref){
        const left=branch.side===-1;
        badge(left?width-.51:.51,.723);
        text(sub,c+(left?-.23:.23),.714,.20,Math.max(.38,width-1.46));
        arrow(g,left ? .29 : width-.29,.72,.34,branch.side);
      }else{
        const sign=branch.side||1;
        const x=branch.side?c-sign*.22:c+.19;
        const ax=branch.side?c+sign*(c-.32):c-.49;
        arrow(g,ax,.715,.36,branch.side);
        text(sub,x,.703,.287,width-.78);
      }
    }else if(rampKinds.has(p.kind)){
      const sub=dest.toward?'向'+dest.toward:ref?'高速入口':dest.via?'经'+dest.via:
        p.kind==='entry'?'高架入口':p.kind==='exit'?'驶出高架':dest.high?'接入高架':'连接匝道';
      text(dest.name||sub,c,.306,.35,width-.17);
      if(ref)badge(.50,.72);
      else if(p.limits.length)limit(.355,.707,.667,p.limits[0]);
      else arrow(g,.32,.72,.35,0);
      text(dest.name?sub:'沿匝道行驶',c+(ref ? .39 : .18),.707,.224,width-(ref?1.04:.70));
    }else{
      const show=p.kind==='main';
      const limits=p.limits.slice(0,2);
      const space=limits.length*.7+(ref ? .9 : 0);
      const aw=show ? .82 : .1;
      text(p.name,(width+space)/2,.466,.5,width-space-aw-.22);
      if(ref)badge(.5,.5);
      if(show)for(const x of [.29+space,width-.29])arrow(g,x,.5,.52,0);
      for(const [i,value] of limits.entries())limit(.43+i*.7+(ref ? .9 : 0),.5,1,value);
    }
    g.restore();
  };
}

// All dimensions are in local metres. +Z faces approaching traffic, +X
// points towards the driver's right. Nothing here registers a collision box.
function mount(T,materials,p,message,ground){
  const group=new T.Group(),k=landmarkKit(T,materials,group,()=>0);
  group.name='高架指引 · '+p.kind+' · '+(p.name||p.way);
  group.position.set(p.x,p.y,p.z);group.rotation.y=Math.atan2(-p.dx,-p.dz);
  if(p.kind==='toll'){
    tollPlaza(T,k,group,p,ground);k.finish();
    return {group};
  }
  const steel=p.steel;
  const trim='#526269',arm=p.frame==='arm'||p.frame==='brace',truss=p.frame==='truss';
  const post=p.width*.5-.195,spacing=post*2;
  const split=!!p.exits,ramp=rampKinds.has(p.kind)||p.kind==='tollAhead',led=p.kind==='led';
  const span=split?Math.min(14.8,Math.max(7.8,p.width+.24)):
    led?Math.min(10.6,p.width*.9):ramp?Math.min(6.9,Math.max(4.8,p.width-.12)):Math.min(p.width*.92,9.6);
  const height=split?Math.min(3.25,Math.max(2.36,span*.243)):
    led?1.65:ramp?Math.min(2.55,span*.455):Math.min(2.25,span*.28);
  const mid=floor+height/2;
  const side=arm?1:0;
  const center=arm?Math.max(0,(p.width-span)*.43):0;
  const left=arm?center-span/2-.12:-post-.15,right=post+.14;
  const bar=(y,z,w,d)=>k.box((left+right)/2,y,z,right-left,w,d,steel);
  for(const sign of arm?[side]:[-1,1]){
    const x=post*sign,top=mid+(truss ? .55 : .36);
    k.cyl(x,top/2,0,.255,top,.255,steel);
    k.box(x,.88,0,.32,.25,.38,trim);
    for(const y of [1.12,1.44,top-.25,top-.07])k.cyl(x,y,0,.294,.063,.294,trim);
    for(const y of [1.2,1.35])k.box(x,y,.14,.188,.095,.034,'#f2bd39');
    k.cyl(x,top,0,.284,.06,.284,steel);
    if(!arm)k.rod(x,mid-.78,0,x-sign*.93,mid-.28,0,.095,steel);
  }
  if(truss){
    for(const z of [-.21,.18])for(const dy of [-.41,.41])bar(mid+dy,z,.115,.115);
    const n=Math.ceil(spacing/.91);
    for(let i=0;i<=n;i++){
      const x=-post+spacing*i/n;
      k.box(x,mid,0,.075,.86,.43,steel);
      if(i<n)k.rod(x,mid-.4,-.21,x+spacing/n,mid+.4,-.21,.085,steel);
    }
  }else{
    bar(mid-.24,0,.205,.23);
    if(p.frame!=='arm')bar(mid+.25,0,.144,.18);
    if(arm)k.rod(post,mid-.92,0,post-Math.min(2.55,p.width*.62),mid-.24,0,.13,steel);
  }
  let refresh;
  const offset=truss ? .42 : .30;
  function board(x,w,b){
    k.box(x,mid,offset,w+.07,height+.07,.155,led?'#212e33':'#a4b0b2');
    if(!p.both)for(const t of [-.39,0,.39]){
      k.box(x,mid+height*t,offset-.106,w,.066,.074,trim);
      for(const u of [-.34,.34])k.box(x+w*u,mid+height*t/2,offset-.15,.088,height*.48,.11,steel);
    }
    const pixels=split||ramp?512:led?768:640;
    refresh=k.face(x,mid,offset+.086,w,height,draw(p,b,message),0,true,pixels);
    if(p.both)k.face(x,mid,-offset-.086,w,height,draw(p,b,message),Math.PI,true,pixels);
    if(p.both)k.box(x,mid,-offset,w+.07,height+.07,.155,'#a4b0b2');
    if(!led&&p.lamps)for(const f of [-.32,.32]){
      k.box(x+w*f,floor-.06,offset+.21,.061,.076,.68,steel);
      k.box(x+w*f,floor-.027,offset+.52,.51,.09,.19,trim);
      k.box(x+w*f,floor+.022,offset+.52,.45,.024,.17,'#f4e8cd');
    }
  }
  if(split){
    p.exits.forEach((b,j)=>board((j-.5)*(span/2+.085),span/2-.085,b));
  }else board(center,span,null);
  k.finish();
  for(const mesh of group.children)mesh.castShadow=false;
  return {group,change:led?value=>refresh(draw(p,null,value)):null};
}

// Fanhua at Jinzhai: the municipal opening photo shows twin pale box
// portals with a continuous coping and a dark balustrade. Keep the game's
// existing portal chainages, deck levels and skylights; details are scaled,
// not surveyed. https://imagepphcloud.thepaper.cn/pph/image/234/522/711.jpg
export function fanhuaFrames(k,ground,tunnels){
  let count=0;
  for(const id of ['1209430390','1209430392']){
    const section=tunnels?.get(id);
    if(section?.site!==0)continue;
    const {line,enter,exit,width}=section;
    for(const station of [enter,exit]){
      const i=line.findIndex(p=>p.s===station),p=line[i],q=line[i+(station===enter?-1:1)];
      if(!p||!q)continue;
      const yaw=Math.atan2(q.x-p.x,q.z-p.z),c=Math.cos(yaw),s=Math.sin(yaw),y=ground(p.x,p.z);
      const piece=(u,h,v,w,t,d,color)=>k.box(p.x+c*u+s*v,y+h,p.z-s*u+c*v,w,t,d,color,yaw);
      // Place all details outside the original 5.2 m vertical opening.
      const top=p.rise+5.2;
      piece(0,top+.23,.14,width+.24,.42,.28,'#dce1df');
      piece(0,top+.48,.16,width+.25,.07,.29,'#65797b');
      piece(0,.46,.04,width+.14,.18,.5,'#ccd3d1');
      for(const h of [.66,1.02,1.39])piece(0,h,0,width,.05,.06,'#46585b');
      for(let j=0;j<=16;j++)piece(width*(j/16-.5),.99,0,.05,.86,.05,'#57676a');
      for(const side of [-1,1]){
        const u=side*(width/2+.13);
        piece(u,top/2,.09,.21,-top,.34,'#c7d3d5');
        piece(u,top-2.55,.09,.21,5.1,.31,'#adbabb');
        for(let j=0;j<4;j++)piece(u,top-4.6+j*.24,.257,.19,.12,.02,j%2?'#f1ce5e':'#343e46');
      }
      count++;
    }
  }
  return count;
}
export function elevatedSigns({T,materials},world,ground,nav,features,details,transport,guidance,widthOf,existing,blocked,tunnels){
  let roads;
  const {plans,forks,plazas}=elevatedPlan(nav,features,details,transport,ground,undefined,guidance,widthOf,existing,blocked,r=>{roads=r;});
  const plaza=plazaPhysics(plazas,ground),fleet=elevatedFleet(roads,nav,ground,plaza.distribute);
  const stats={guideSites:plans.length,diverges:forks.length,rampSigns:0};
  stats.deckFleetWays=fleet.ways;stats.deckFleetSlots=fleet.slots;
  stats.mergeWarnings=plans.filter(p=>p.kind==='mergeAhead').length;
  stats.bendWarnings=plans.filter(p=>p.kind==='bendAhead').length;
  stats.rampApproaches=plans.filter(p=>p.kind==='rampAhead').length;
  stats.tolls=plans.filter(p=>p.kind==='toll').length;
  for(const p of plans)if(rampKinds.has(p.kind))stats.rampSigns++;
  const root=new T.Group();root.name='城市快速路 · 指路标志';root.userData.streamedRoadSigns=true;world.add(root);
  // One instanced draw for all four frontages; no new texture or asset.
  const portals=new T.Group(),kit=landmarkKit(T,materials,portals,()=>0);
  stats.fanhuaFrames=fanhuaFrames(kit,ground,tunnels);
  if(stats.fanhuaFrames){
    portals.name='繁华大道下穿金寨路 · 双孔洞门';
    kit.finish();for(const mesh of portals.children)mesh.castShadow=false;root.add(portals);
  }
  let lastX=Infinity,lastZ=Infinity,message='',queue=[];
  const active=new Map();
  function update(x,z,dark,wet){
    const now=weather(dark,wet);
    if(now!==message){
      message=now;
      for(const s of active.values())s.change?.(message);
    }
    if((x-lastX)**2+(z-lastZ)**2>38**2){
      lastX=x;lastZ=z;
      const dist=p=>(x-p.x)**2+(z-p.z)**2;
      for(const [p,s] of active){
        s.group.visible=dist(p)<510**2;
        if(dist(p)<690**2)continue;
        root.remove(s.group);active.delete(p);
        const released=new Set();
        for(const child of s.group.children){
          if(child.isInstancedMesh)child.dispose();
          else if(child.userData.plaza){child.geometry.dispose();child.material.dispose();}
          else if(!released.has(child.material)){
            released.add(child.material);child.material.map.dispose();child.material.dispose();
          }
        }
      }
      queue=plans.filter(p=>dist(p)<510**2&&!active.has(p)).sort((a,b)=>dist(b)-dist(a));
    }
    for(let i=0;i<2&&queue.length;i++){
      const p=queue.pop(),s=mount(T,materials,p,message,ground);
      root.add(s.group);active.set(p,s);
    }
  }
  return {...plaza,fleet,plazas,update,stats,plans,forks,active,get message(){return message;}};
}
