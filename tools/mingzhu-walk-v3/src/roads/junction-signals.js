import {city} from '../core/city-kit.js';
import {crossingOccupied,yielding} from '../traffic/intersection-life.js';
import {junctionSites,surveyLights} from './junction-sites.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {approachSpeed} from '../traffic/traffic-flow.js';
import {coordinateSignals,intendedTurn} from '../traffic/signal-plan.js';
import {junctionExits,laneDirections,junctionSurface,junctionSurfaceMaterial} from './junction-surface.js';

const red=0,green=2,cellSize=160;
function approaches(rows,names,roadway){
  return rows.map(([x,z,yaw,width,inbound,reach,axis,name,paint,outbound,authoredZebra],index)=>{
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const match=roadway?.approach?.(x,z,sn,cs,names?.[name]);
    if(match){
      x+=cs*match.shift;z-=sn*match.shift;
      reach=Math.max(reach-match.shift,match.inbound/2+.85);
      width=match.width;inbound=match.inbound;
    }
    const at=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v];
    return {x,z,yaw,width,inbound,reach,axis,name,roadName:names?.[name],paint,index,sn,cs,
      outbound,authoredZebra,cycleTrack:match?.cycleTrack,speed:match?.speed,laneCount:match?.count,way:match?.id,turns:match?.turns,at,oppositePost:paint&1?at(inbound/2-width-.72,-5.53):null};
  });
}

// Traffic lights and pedestrian symbols share a small unlit atlas, also visible at dusk.
function lenses(T){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const g=canvas.getContext('2d');
  const colors=['#ff4841','#ffc33e','#47efa4'],dim=['#4a2728','#49402c','#263e37'];
  for(let state=0;state<3;state++){
    const top=state*64;g.fillStyle='#202825';g.fillRect(0,top,256,64);
    for(let i=0;i<3;i++){
      const x=46+i*82,y=top+32,active=i===state;
      const glass=g.createRadialGradient(x-5,y-7,2,x,y,23);
      glass.addColorStop(0,active?colors[i]:'#444d4a');
      glass.addColorStop(.72,active?colors[i]:dim[i]);
      glass.addColorStop(1,active?dim[i]:'#131b19');
      g.fillStyle='#0b1111';g.beginPath();g.arc(x,y,26,0,Math.PI*2);g.fill();
      g.fillStyle=glass;g.beginPath();g.arc(x,y,23,0,Math.PI*2);g.fill();
      g.strokeStyle=active?'#ffffff54':'#bac3bd2d';g.lineWidth=1.1;
      g.beginPath();g.arc(x,y,21.1,Math.PI*.96,Math.PI*1.71);g.stroke();
      g.fillStyle=active?'#fff9dc86':'#12191765';
      g.beginPath();
      for(let dx=-16;dx<=16;dx+=4)for(let dy=-16;dy<=16;dy+=4)if(dx*dx+dy*dy<355){
        g.moveTo(x+dx+1.28,y+dy);g.arc(x+dx,y+dy,1.28,0,Math.PI*2);
      }
      g.fill();
    }
  }
  for(let walk=0;walk<=1;walk++){
    g.save();g.translate(256,walk*80);g.fillStyle='#1e2827';g.fillRect(0,0,64,80);
    g.strokeStyle=g.fillStyle=walk?colors[2]:colors[0];g.lineWidth=6;g.lineCap='round';g.lineJoin='round';
    g.beginPath();g.arc(32,15,6,0,Math.PI*2);g.fill();
    for(const path of (walk?[[33,28,31,43,20,62],[31,41,44,57],[19,39,32,26,44,36]]:[[32,27,32,46],[25,33,25,45],[39,33,39,45],[31,45,26,64],[34,45,38,64]])){
      g.beginPath();g.moveTo(path[0],path[1]);for(let i=2;i<path.length;i+=2)g.lineTo(path[i],path[i+1]);g.stroke();
    }
    g.restore();
  }
  for(let state=0;state<3;state++)for(let digit=0;digit<10;digit++){
    const [x,y,w,h]=digitCell(state,digit);
    g.fillStyle='#192321';g.fillRect(x,y,w,h);
    g.fillStyle=colors[state];g.font='bold 24px monospace';g.textAlign='center';g.textBaseline='middle';
    g.fillText(digit,x+w/2,y+h/2+.7);
  }
  // One atlas for static wayfinding arrows and the changing LED icons.
  function arrow(x,y,angle,fill){
    g.save();g.translate(x,y);g.rotate(angle);g.strokeStyle=fill;
    g.lineWidth=7;g.lineJoin=g.lineCap='round';g.beginPath();
    g.moveTo(0,20);g.lineTo(0,-18);g.moveTo(-16,-3);g.lineTo(0,-20);g.lineTo(16,-3);
    g.stroke();g.restore();
  }
  for(const [i,angle] of [-Math.PI/2,0,Math.PI/2].entries()){
    g.fillStyle='#246491';g.fillRect(64*i,208,64,64);arrow(i*64+32,240,angle,'#fffde9');
    for(const state of [0,1,2]){
      const y=288+state*72;
      g.fillStyle='#161e1e';g.fillRect(64*i,y,64,64);
      arrow(i*64+32,y+32,angle,colors[state]);
    }
  }
  for(let state=0;state<3;state++){
    g.save();g.translate(216,288+state*72);
    g.fillStyle='#131c1b';g.fillRect(0,0,96,64);
    g.strokeStyle=colors[state];g.lineWidth=4;g.lineJoin='round';
    for(const x of [24,72]){g.beginPath();g.arc(x,42,15,0,Math.PI*2);g.stroke();}
    g.beginPath();g.moveTo(24,42);g.lineTo(36,19);g.lineTo(48,42);g.closePath();
    g.moveTo(48,42);g.lineTo(63,19);g.lineTo(36,19);g.moveTo(72,42);
    g.lineTo(60,10);g.lineTo(71,10);g.moveTo(30,14);g.lineTo(40,14);
    g.stroke();g.restore();
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return new T.MeshBasicMaterial({map:texture,toneMapped:false});
}
const digitCell=(state,digit)=>[324+(digit%5)*36,state*64+Math.floor(digit/5)*29,35,28];
const corners=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
function renderSite(T,scene,site,ground,materials,signAtlas,lampMaterial,hood,surfaceMaterial,roadway){
  const root=new T.Group();root.name='街道灯控路口';root.userData.siteId=site.id;scene.add(root);
  const k=landmarkKit(T,materials,root,()=>0),facePos=[],faceUV=[],lampPos=[],lampUV=[],panels=[];
  const metalPost=(...parts)=>k.part(materials.round,signAtlas.metal,...parts);
  const metalBox=(...parts)=>k.finishBox(signAtlas.metal,...parts);
  function panel(points,uvs,x,y,z,yaw,w,h,region){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for(const [u,v] of corners){
      points.push(x+(u-.5)*w*c,y+(v-.5)*h,z-(u-.5)*w*s);
      uvs.push(region[u?2:0],region[v?3:1]);
    }
  }
  function pedestrianHead(x,y,z,side){
    const s=Math.sin(side),c=Math.cos(side);
    k.box(x,y,z,.37,.57,.20,'#29312f',side);
    k.box(x+s*.164,y+.284,z+c*.164,.40,.050,.22,'#39423e',side);
    for(const offset of [-.180,.180])k.box(x+c*offset+s*.126,y+.058,z-s*offset+c*.126,.035,.47,.125,'#303834',side);
    let start=lampUV.length;
    panel(lampPos,lampUV,x+s*.107,y,z+c*.107,side,.31,.47,[0,0,0,0]);
    panels.push({start,type:'pedestrian'});
    k.box(x,y-.443,z,.43,.291,.204,'#29312f',side);
    for(let digit=0;digit<2;digit++){
      const u=(digit-.5)*.181;start=lampUV.length;
      panel(lampPos,lampUV,x+s*.111+c*u,y-.445,z+c*.111-s*u,side,.175,.243,[0,0,0,0]);
      panels.push({start,digit,type:'pedestrian-digit'});
    }
  }
  for(const arm of site.arms){
    const {yaw,reach,axis,paint}=arm,height=6.25;
    const [px,pz]=arm.at(reach,-5.5),base=ground(px,pz);
    const at=(u,y,v)=>{const [x,z]=arm.at(u,v);return [x,base+y,z];};
    const beam=(u,y,v,w,h,d,color)=>k.box(...at(u,y,v),w,h,d,color,yaw);
    const street=site.arms.find(a=>a.axis!==axis).name;
    const finish=city.district(px,pz);
    if(site.fixture){
      if(paint&1)metalPost(px,base+1.28,pz,.13,2.5,.13,finish.metal);
    }else{
      k.cyl(px,base+.16,pz,.49,.29,.49,'#aaa99e');metalPost(px,base+3.65,pz,.17,7,.17,finish.metal);
      metalPost(px,base+.68,pz,.22,1.26,.22,finish.base);
      const span=site.guide&&arm.exits.size>=2?Math.min(4.25,arm.inbound*.26+1.5):1.06;
      metalBox(...at((reach-span)/2,6.89,-5.5),reach+span+.12,.15,.15,finish.metal,yaw);
      k.rod(...at(reach,7.12,-5.5),...at(reach*.50,6.90,-5.5),.073,'#9da4a0');
      const vertical=site.style!=='horizontal',directional=site.style==='directional';
      const exits=['left','straight','right'].filter(d=>arm.exits.has(d));
      const index=d=>['left','straight','right'].indexOf(d);
      const head=(u,y,w,h,type,dir)=>{
        beam(u,y,-5.50,w+.09,h+.09,.27,'#222b29');
        beam(u,y+h*.5+.066,-5.38,w+.17,.063,.43,'#404845');
        const start=lampUV.length;
        panel(lampPos,lampUV,...at(u,y,-5.351),yaw,w,h,[0,0,0,0]);
        panels.push({start,axis,type,dir});
      };
      if(directional&&exits.length){
        for(const [i,d] of exits.entries()){
          const scale=arm.inbound>=8?1.22:1;
          const u=(i-(exits.length-1)/2)*1.19*scale;
          beam(u,6.68,-5.5,.075,.46,.088,finish.base);
          head(u,6.19,.73*scale,.73*scale,'arrow',index(d));
          for(let digit=0;digit<2;digit++){
            const start=lampUV.length;
            beam(u+(digit-.5)*.30*scale,6.19-.65*scale,-5.5,.315*scale,.44*scale,.20,'#1a2122');
            panel(lampPos,lampUV,...at(u+(digit-.5)*.30*scale,6.19-.65*scale,-5.39),yaw,.30*scale,.425*scale,[0,0,0,0]);
            panels.push({start,axis,digit,type:'digit',dir:index(d)});
          }
        }
      }else if(vertical){
        head(0,6.04,.48,1.54,'vertical');
      }else{
        for(const u of [-.56,.56])beam(u,6.66,-5.5,.084,.39,.09,'#55605c');
        head(0,height,1.81,.53,'vehicle');
        for(const u of [-.58,0,.58])k.part(hood,materials.shape,...at(u,height,-5.246),.88,1,1,'#303a37',yaw);
      }
      if(arm.cycleTrack&&arm.paint&1){
        beam(reach-.39,3.38,-5.5,.83,.08,.12,finish.metal);
        head(reach-.47,3.05,.63,.42,'bike');
      }
      if(!directional||!exits.length){
        beam(1.39,height,-5.50,.79,.60,.23,'#282e2a');
        beam(1.39,height+.322,-5.38,.83,.059,.42,'#404845');
        for(let digit=0;digit<2;digit++){
          const start=lampUV.length;
          panel(lampPos,lampUV,...at(1.22+digit*.34,height,-5.378),yaw,.34,.46,[0,0,0,0]);
          panels.push({start,axis,digit,type:'digit'});
        }
      }
      // Reuse the same name atlas as roadside plates. Put the guide
      // above the beam so a vertical red light never covers the road name.
      const guides=site.guide?exits.filter(d=>arm.exits.get(d).roadName):[];
      if(guides.length){
        const size=arm.inbound>=8?2.94:guides.length>2?2.13:2.43;
        for(const [j,dir] of guides.entries()){
          const u=(j-(guides.length-1)/2)*size;
          metalBox(...at(u,7.21,-5.5),.073,.58,.095,finish.metal,yaw);
          metalBox(...at(u,7.86,-5.5),size-.04,1.60,.106,finish.metal,yaw);
          panel(facePos,faceUV,...at(u,8.12,-5.438),yaw,size-.105,.965,signAtlas.regions[arm.exits.get(dir).name]);
          beam(u,7.39,-5.438,size-.105,.54,.018,'#245b86');
          const left=index(dir)*64;
          panel(lampPos,lampUV,...at(u,7.39,-5.421),yaw,.525,.525,
            [(left+1)/512,1-271/512,(left+63)/512,1-209/512]);
        }
      }else{
        const level=vertical?7.31:5.62;
        metalBox(...at(0,level,-5.51),2.52,.50,.11,'#a5ae9e',yaw);
        for(const u of [-.74,.74])metalBox(...at(u,vertical?7.08:5.78,-5.54),.064,.49,.055,'#89958e',yaw);
        panel(facePos,faceUV,...at(0,level,-5.445),yaw,2.45,.46,signAtlas.regions[street]);
      }
    }
    if(paint&1){
      pedestrianHead(...at(reach-.16,2.22,-5.5),yaw-Math.PI/2);
      const [otherX,otherZ]=arm.oppositePost,otherY=ground(otherX,otherZ);
      metalPost(otherX,otherY+1.265,otherZ,.12,2.46,.12,'#a1ada9');
      k.cyl(otherX,otherY+.125,otherZ,.32,.22,.32,'#aaa99e');
      pedestrianHead(otherX,otherY+2.20,otherZ,yaw+Math.PI/2);
    }
  }
  k.finish();
  const markings=junctionSurface(T,root,site,ground,roadway,surfaceMaterial);
  function mesh(points,uvs,material){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    root.add(new T.Mesh(geo,material));return geo;
  }
  const signs=mesh(facePos,faceUV,signAtlas.material),lights=mesh(lampPos,lampUV,lampMaterial),uv=lights.attributes.uv;
  root.userData.pedestrianHeads=panels.filter(p=>p.type==='pedestrian').length;
  let last;
  return {root,invalidate(){last=undefined;},update(time){
    const clock=Math.floor(time);
    if(clock===last)return;last=clock;
    const pedestrian=site.clock.pedestrian(time);
    for(const {start,axis,digit,type,dir} of panels){
      let region;
      const vehicle=axis==null?null:site.clock.read(time,axis,['left','straight','right'][dir]);
      if(type==='digit'){
        const seconds=Math.min(99,vehicle.seconds);
        region=digitCell(vehicle.state,digit?seconds%10:Math.floor(seconds/10));
      }else if(type==='pedestrian'){
        const shown=pedestrian.walk&&(!pedestrian.flashing||clock%2===0);
        region=[256,shown?80:0,64,80];
      }else if(type==='pedestrian-digit'){
        const seconds=Math.min(99,pedestrian.seconds);
        region=digitCell(pedestrian.walk?green:red,digit?seconds%10:Math.floor(seconds/10));
      }else if(type==='bike')region=[216,288+72*vehicle.state,96,64];
      else if(type==='arrow')region=[64*dir,288+72*vehicle.state,64,64];
      else region=[0,vehicle.state*64,256,64];
      const [left,top,w,h]=region;
      for(const [i,[u,v]] of corners.entries()){
        const [a,b]=type==='vertical'?[1-v,u]:[u,v];
        uv.setXY(start/2+i,(left+1+a*(w-2))/512,1-(top+1+(1-b)*(h-2))/512);
      }
    }
    root.userData.signalClock=clock;
    uv.needsUpdate=true;
  },dispose(){root.removeFromParent();root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});signs.dispose();lights.dispose();markings?.dispose();}};
}
export function streetJunctions(T,scene,ground,materials,register,signAtlas,localArms=[],roadway,options={}){
  const lampMaterial=lenses(T),surfaceMaterial=junctionSurfaceMaterial(T),cells=new Map(),active=new Map();
  const hood=new T.CylinderGeometry(.207,.19,.209,12,1,true,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
  hood.name='信号灯 · 弧形遮光罩';
  const key=(x,z)=>Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
  const survey=new Map();
  function indexArm(site,arm){
    const extent=[[-1,-14],[1,-14],[-1,55],[1,55]].map(([s,v])=>arm.at(s*(arm.width+6),v));
    const xs=extent.map(p=>Math.floor(p[0]/cellSize)),zs=extent.map(p=>Math.floor(p[1]/cellSize));
    for(let i=Math.min(...xs);i<=Math.max(...xs);i++)for(let j=Math.min(...zs);j<=Math.max(...zs);j++){
      const cell=i+','+j;if(!cells.has(cell))cells.set(cell,[]);cells.get(cell).push({site,arm});
    }
  }
  const sites=junctionSites.concat(localArms).map((rows,id)=>{
    const arms=approaches(rows,signAtlas.names,roadway);
    const site={id,arms,source:rows.source??'existing',parts:rows.parts??1,x:arms.reduce((a,e)=>a+e.x,0)/arms.length,z:arms.reduce((a,e)=>a+e.z,0)/arms.length};
    for(const {key} of options.fixtures??[]){
      const [x,z,first,second]=surveyLights[key]??[];
      if(Math.hypot(site.x-x,site.z-z)<26&&[first,second].every(name=>arms.some(a=>a.roadName===name))){
        site.fixture=key;survey.set(key,site);
      }
    }
    const tag=Math.round(site.x)+','+Math.round(site.z);
    const wide=arms.some(a=>a.inbound>=5.5);
    site.style=city.pick(tag,'signals',wide?['vertical','directional','horizontal']:['vertical','horizontal']);
    site.guide=wide||city.pick(tag,'guide',['name','diagram'])==='diagram';
    site.bike=false;
    site.combined=wide&&site.source!=='existing'&&!options.simulation?.protectedAt(site.x,site.z);
    for(const a of arms){
      a.cx=site.x;a.cz=site.z;a.cycleTrack??=a.inbound>=5.5;
      if(a.cycleTrack&&(a.paint&1))site.bike=true;
    }
    for(const arm of arms){
      arm.exits=roadway?junctionExits(site,arm,roadway):new Map();
      arm.lanes=laneDirections(site,arm,roadway);
      if(arm.turns&&!arm.turns.some(t=>!t||t==='none'))for(const d of arm.exits.keys()){
        if(!arm.turns.some(t=>t.split(';').includes(d==='straight'?'through':d)))arm.exits.delete(d);
      }
      const [px,pz]=arm.at(arm.reach,-5.5);
      arm.combined=site.combined&&!!options.lighting?.combine(px,pz,arm.yaw,arm.inbound);
      if(!site.fixture||arm.paint&1)register(px,pz,.24,.24,site.fixture?2.56:arm.combined?10.3:7.15,0,0);
      if(arm.oppositePost)register(...arm.oppositePost,.16,.16,2.52,0,0);
      arm.floor=ground(arm.x,arm.z);
      if(arm.paint&1&&options.shopWall){
        arm.curbLimit=[-1,1].map(side=>{
          const u=(arm.inbound-arm.width+side*(arm.width+1.8))*.5;
          for(let d=0;d<=13;d+=.5)if(options.shopWall(...arm.at(u,d-3.14),.58))return Math.max(0,d-1.45);
          return 13;
        });
      }
      indexArm(site,arm);
    }
    return site;
  });
  // Four purpose-built crossings have their own poles and pavement. Adapt
  // the far-side lamp sightlines to the stop query without adding any mesh.
  const standalone=[];
  for(const {key,arms:heads} of options.fixtures??[]){
    if(survey.has(key)||!surveyLights[key])continue;
    const [x,z,...names]=surveyLights[key],fixed=options.fixed?.[key];
    const site={fixture:key,x,z,arms:[]};
    for(const {head,toward,side:axis} of heads){
      const yaw=Math.atan2(toward[0]-head[0],toward[1]-head[1]),sn=Math.sin(yaw),cs=Math.cos(yaw);
      const reach=Math.max(...heads.map(h=>(h.head[0]-head[0])*sn+(h.head[1]-head[1])*cs))+2;
      let u=head[0]+sn*reach,v=head[1]+cs*reach;
      const roadName=names[axis],match=roadway?.approach?.(u,v,sn,cs,roadName);
      const shift=match?.shift??0;u+=cs*shift;v-=sn*shift;
      const arm={x:u,z:v,cx:x,cz:z,axis,yaw,sn,cs,roadName,way:match?.id,paint:0,floor:ground(u,v),
        width:match?.width??10,inbound:match?.inbound??6.5,laneCount:match?.count,lanes:['straight'],exits:new Map(),
        at:(a,b)=>[u+cs*a+sn*b,v-sn*a+cs*b]};
      indexArm(site,arm);site.arms.push(arm);
    }
    if(fixed)site.clock={read:(t,axis)=>({state:fixed(Math.floor(t),axis)}),frame:()=>({cycle:0})};
    else standalone.push(site);
    survey.set(key,site);
  }
  const timed=sites.concat(standalone);
  coordinateSignals(timed,{minute:()=>720,...options});
  const buckets=new Map();
  for(const site of sites){
    if(site.spec.split.some(Boolean)||site.spec.right.some(Boolean))site.style='directional';
    const k=key(site.x,site.z);
    if(!buckets.has(k))buckets.set(k,[]);
    buckets.get(k).push(site);
  }
  let lastX=Infinity,lastZ=Infinity,wasOverview=false,lastSecond,lastTime;
  const fingerprint=s=>Math.round(s.x)+','+Math.round(s.z);
  function checkpoint(x,z){
    if(!Number.isFinite(lastTime))return;
    // Only preserve the visible area. Distant controllers continue to follow
    // the street schedule. No controller is keyed by a mutable array index.
    const saved={};
    for(const s of timed)if(Math.hypot(s.x-x,s.z-z)<300)saved[fingerprint(s)]=s.clock.snapshot(lastTime);
    return saved;
  }
  function resume(x,z,saved){
    if(!saved||!Number.isFinite(lastTime))return;
    for(const s of timed)if(Math.hypot(s.x-x,s.z-z)<300&&s.clock.restore(lastTime,saved[fingerprint(s)])){
      active.get(s)?.invalidate();
    }
  }
  function update(x,z,overview,time){
    lastTime=time;
    if(Math.floor(time)!==lastSecond){
      lastSecond=Math.floor(time);
      for(const site of timed)site.clock.frame(time);
    }
    if(Math.hypot(x-lastX,z-lastZ)>18||overview!==wasOverview){
      lastX=x;lastZ=z;wasOverview=overview;
      const nearby=new Set(active.keys());
      if(!overview)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
        for(const s of buckets.get(key(x+cellSize*i,z+cellSize*j))??[])nearby.add(s);
      for(const site of nearby){
        const distance=Math.hypot(site.x-x,site.z-z),visible=!overview&&distance<245;
        if(visible&&!active.has(site))active.set(site,renderSite(T,scene,site,ground,materials,signAtlas,lampMaterial,hood,surfaceMaterial,roadway));
        const view=active.get(site);if(!view)continue;view.root.visible=visible;
        if(distance>385){view.dispose();active.delete(site);}
      }
    }
    for(const [site,view] of active)if(view.root.visible)view.update(time);
  }
  function matchesArm(p,arm){
    return (!Number.isFinite(p.y)||Math.abs(p.y-arm.floor)<2.17)&&
      Math.abs((p.x-arm.x)*arm.cs-(p.z-arm.z)*arm.sn)<arm.inbound/2+.36;
  }
  function frontAt(p,arm,alignment){
    return (p.x-arm.x)*arm.sn+(p.z-arm.z)*arm.cs+(p.halfLength??2)*alignment;
  }
  // Right of way for side streets and permitted turns. Only moving
  // conflicting traffic at this elevation can claim a gap.
  const priority=new Map();
  for(const [,,yaw,,,[x,z,inbound,cx,cz]] of options.yieldSigns??[]){
    const rule={x,z,cx,cz,inbound,yaw,cs:Math.cos(yaw),sn:Math.sin(yaw),floor:ground(x,z)};
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const k=key(x+i*cellSize,z+j*cellSize);
      if(!priority.has(k))priority.set(k,[]);
      priority.get(k).push(rule);
    }
  }
  let lastScan=-Infinity,traffic=[];
  function conflict(time,p,a,turn){
    if(!options.traffic)return false;
    if(time<lastScan||time-lastScan>.12){
      traffic=options.traffic();lastScan=time;
    }
    for(const q of traffic){
      if(!q||q===p||!(q.speed>.7)||Math.abs(q.y-a.floor)>1.9||!Number.isFinite(q.heading))continue;
      const dx=a.cx-q.x,dz=a.cz-q.z,dot=Math.cos(q.heading-a.yaw);
      if(turn==='left'?dot<.8:turn==='right'?dot>-.78||!(q.cycling||q.halfWidth<=.56):Math.abs(dot)>.66)continue;
      const ahead=dx*Math.sin(q.heading)+dz*Math.cos(q.heading);
      if(ahead<-(q.halfLength??2)||ahead>Math.min(45,q.speed*3.2+4))continue;
      if(Math.abs(dx*Math.cos(q.heading)-dz*Math.sin(q.heading))<Math.max(9,a.inbound+4))return true;
    }
    return false;
  }
  function giveWay(time,p,wet){
    let cap=Infinity;
    for(const a of priority.get(key(p.x,p.z))??[]){
      if(!matchesArm(p,a))continue;
      const dot=Math.cos(p.heading-a.yaw),gap=frontAt(p,a,dot);
      if(dot>-.85||gap<-.09||gap>31)continue;
      const pace=conflict(time,p,a,'cross')?0:4.1;
      cap=Math.min(cap,Math.max(pace,approachSpeed(gap-.61,pace,3.5-.82*wet,.56+.28*wet)));
    }
    return cap;
  }
  function matchesControl(pose,arm){
    if(matchesArm(pose,arm))return true;
    if(!pose.cycling||!arm.cycleTrack||!(arm.paint&1)||Math.abs(pose.y-arm.floor)>2.17)return false;
    const u=(pose.x-arm.x)*arm.cs-(pose.z-arm.z)*arm.sn-arm.inbound/2;
    return u>=0&&u<=6.8;
  }
  function speedLimit(time,pose,wet=0){
    let limit=Math.min(giveWay(time,pose,wet),options.neighborhood?.crossingLimit(pose,wet)??Infinity);
    for(const {site,arm} of cells.get(key(pose.x,pose.z))??[]){
      if(!matchesControl(pose,arm))continue;
      const alignment=Math.cos(pose.heading-arm.yaw);
      if(alignment>-.74)continue;
      const gap=frontAt(pose,arm,alignment);
      if(gap<-.09||gap>49)continue;
      const turn=intendedTurn(arm,pose);
      if(site.clock.read(time,arm.axis,turn).state===green&&!crossingOccupied(site,arm,time)){
        const permitted=turn!=='straight'&&!pose.cycling&&site.clock.read(time,arm.axis).state===green;
        if(!permitted||!conflict(time,pose,arm,turn))continue;
      }
      limit=Math.min(limit,approachSpeed(gap-.61,0,3.50-.82*wet,.56+.28*wet));
    }
    return limit;
  }
  function stopsTraffic(time,next,prev){
    if(!prev)return false;
    const nearby=cells.get(key(next.x,next.z));if(!nearby)return false;
    for(const {site,arm} of nearby){
      if(!matchesControl(next,arm))continue;
      const alignment=Math.cos(next.heading-arm.yaw);
      if(alignment>-.72)continue;
      const after=frontAt(next,arm,alignment),before=frontAt(prev,arm,alignment);
      if(before>=0&&after<0&&site.clock.read(time,arm.axis,intendedTurn(arm,prev)).state!==green)return true;
    }
    return false;
  }
  function obscures(x,z,radius){
    for(const {arm} of cells.get(key(x,z))??[]){
      const along=(x-arm.x)*arm.sn+(z-arm.z)*arm.cs;
      if(along < -8-radius||along > 16+radius)continue;
      const u=(x-arm.x)*arm.cs-(z-arm.z)*arm.sn;
      if(u>=-3.2-radius&&u<=Math.max(3.6,arm.reach)+radius)return true;
    }
    return false;
  }
  return {update,checkpoint,resume,stopsTraffic,speedLimit,sites,survey,obscures,giveWay,yields:(t,n,p)=>yielding(t,n,p,cells.get(key(n.x,n.z)),intendedTurn)};
}
