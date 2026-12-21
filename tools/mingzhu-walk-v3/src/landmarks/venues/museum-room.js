import {actor,walk} from '../../gameplay/daily-life.js';
import {venueScene,venueWalker,venueMap,inRect} from './venue-walk.js';
import {historyFloors,historyInterior,geologyInterior,liftPoint} from './museum-interiors.js';
import {museumExhibits} from './museum-collection.js';

const distance=(p,x,z)=>Math.hypot(x-p.x,z-p.z);
const pi=Math.PI;
const studyPrompt='查看地质研学卡';

// Paraphrased from the museum's public research: ahgm.org.cn/display.php?id=177
// (the Huangshan sauropod) and ahgm.org.cn/display.php?id=1007 (marine fossils).
// These describe the animals, not where any real specimen is on display today.
const studyCards=[
  ['蜥脚类恐龙','陆地 · 蜥脚类恐龙','地博安徽龙属于蜥脚类恐龙，研究材料来自黄山地区的中侏罗世地层。看看游戏里复原骨架的长颈，以及支撑身体的四肢。'],
  ['巢湖鱼龙','海洋 · 巢湖鱼龙','巢湖鱼龙是海生爬行动物，不是恐龙。安徽巢湖的早三叠世海相地层保存了这类化石。看看游戏模型的细长头骨与桨状四肢。'],
];

function geologyStudyPanel(releaseInput){
  const add=(tag,text='')=>{
    const el=document.createElement(tag);el.textContent=text;return el;
  };
  const panel=add('dialog');panel.id='museum-study';
  const title=add('h2','地质研学 · 陆地和海洋');title.id='museum-study-title';
  panel.setAttribute('aria-labelledby',title.id);
  const header=add('header'),dismiss=add('button','返回展厅');
  dismiss.type='button';header.append(title,dismiss);
  const intro=add('p','游戏模拟 · 选一类来比较，不计入展品印章。');
  const choices=add('div');choices.className='study-choices';
  const result=add('section');result.className='study-result';
  result.setAttribute('aria-live','polite');
  const heading=add('strong'),body=add('p');
  result.append(heading,body);
  const foot=add('small','科普资料：安徽省地质博物馆。');
  const buttons=studyCards.map(([label,caption,text])=>{
    const button=add('button',label);button.type='button';
    button.onclick=()=>{
      if(!panel.open)return;
      for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
      heading.textContent=caption;body.textContent=text;result.hidden=false;
    };
    choices.append(button);return button;
  });
  panel.append(header,intro,choices,result,foot);
  document.body.append(panel);
  let previousFocus;
  function restore(){
    if(panel.open||previousFocus===undefined)return;
    const previous=previousFocus;previousFocus=undefined;releaseInput();
    if(previous?.isConnected&&!document.querySelector('dialog[open]'))previous.focus({preventScroll:true});
  }
  function close(){
    if(panel.open){panel.close();restore();}
  }
  dismiss.onclick=close;
  panel.addEventListener('close',restore);
  panel.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.key==='Escape'){event.preventDefault();close();}
  });
  return {show(){
    previousFocus=document.activeElement??null;
    if(document.pointerLockElement)document.exitPointerLock?.();
    releaseInput();result.hidden=true;heading.textContent=body.textContent='';
    for(const b of buttons)b.setAttribute('aria-pressed','false');
    panel.showModal();buttons[0].focus({preventScroll:true});
  },get open(){return panel.open;},dispose(){close();panel.remove();}};
}

function museumElevator(v,chime){
  const shaft=liftPoint;
  const cab=new v.T.Group();cab.name='安徽博物院 · 客梯';v.root.add(cab);
  const k=v.kit(cab),doors=[];
  const leaf=v.material({color:'#8c8f85',roughness:.34,metalness:.52});
  const jamb='#666e63',x=shaft.x,face=shaft.face,back=shaft.back;
  const lists=(g,z,y)=>{
    const out=[];
    for(const sign of [-1,1]){
      const panel=v.mesh(g,v.materials.unit,leaf,'电梯滑门');
      panel.scale.set(1.57,2.80,.064);panel.position.set(x+sign*.786,1.40,z);out.push([panel,sign]);
    }
    doors.push({panels:out,y});return out;
  };
  const roof=-.5*(face-back);
  k.box(x,-.086,face+roof,shaft.half*2,.17,-roof*2,'#85887d');
  k.box(x,2.87,face+roof,shaft.half*2,.16,-roof*2,'#d8d7c8');
  k.box(x,1.43,back,shaft.half*2,2.84,.15,'#87928d');
  for(const sign of [-1,1]){
    const a=x+sign*shaft.half;
    k.box(a,1.43,face+roof,.15,2.84,-roof*2,jamb);
    k.box(a-sign*.13,1.02,face+roof,.098,.068,-roof*1.52,'#aab0a2');
  }
  k.box(x,2.77,face+roof,1.54,.062,2.41,'#fff0d1');
  k.box(x+1.49,1.39,face-.66,.051,.64,.15,'#adb5aa');
  for(let i=0;i<4;i++)k.box(x+1.46,1.195+i*.12,face-.66,.048,.064,.064,i===0?'#e6bf79':'#637d76');
  lists(cab,face-.080,null);

  const panel=document.createElement('section');panel.id='museum-lift';panel.hidden=true;
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','安徽博物院电梯选层');
  const header=document.createElement('header');header.textContent='安徽博物院电梯';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='关闭选层';header.append(cancel);
  const buttons=document.createElement('div');panel.append(header,buttons);
  document.body.append(panel);
  const close=()=>{panel.hidden=true;if(panel.contains(document.activeElement))document.activeElement.blur();};
  cancel.onclick=close;
  panel.addEventListener('keydown',e=>{
    e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();}
  });
  let open=0,height=0,target=0,phase='closed',aboard=false,current=1;
  function call(y){
    target=y;phase=Math.abs(target-height)<.01?'opening':'closing';
    if(phase==='opening')chime();
  }
  for(const floor of historyFloors){
    const button=document.createElement('button');button.type='button';button.textContent=floor.id+'F';
    button.dataset.floor=String(floor.id);button.title=floor.label;
    button.setAttribute('aria-label',floor.id+'F '+floor.label);
    button.onclick=()=>{if(panel.hidden||!aboard||phase!=='open')return;close();call(floor.y);};
    buttons.append(button);
  }
  function landing(g,k,floor){
    for(const sign of [-1,1]){
      k.box(x+sign*(shaft.half+.11),1.43,face,.23,2.87,.26,jamb);
      k.box(x+sign*2.32,1.53,face+.03,.068,.40,.158,'#565f55');
    }
    k.box(x,2.85,face,3.93,.23,.23,jamb);
    k.box(x,1.50,back,.92,3.02,.15,jamb);
    lists(g,face+.04,floor.y);
  }
  function envelope(p){
    return inRect(p.x,p.z,[x-shaft.half+.08,back+.11,x+shaft.half-.08,face-.11]);
  }
  function support(x,z,y){
    if(Math.abs(x-shaft.x)>shaft.half+.24||z>face+.05||z<back-.18)return undefined;
    if(Math.abs(x-shaft.x)>shaft.half-.16||z<back+.25||Math.abs(y-height)>.35)return null;
    return open>.94||aboard?height:null;
  }
  function update(p,dt){
    aboard=envelope(p);
    if(phase==='closing'){
      open=Math.max(0,open-dt*1.65);if(!open)phase='moving';
    }else if(phase==='moving'){
      const delta=target-height;
      height+=Math.sign(delta)*Math.min(Math.abs(delta),dt*(1.25+Math.min(3.85,Math.abs(delta)*1.12)));
      if(Math.abs(target-height)<.01){height=target;phase='opening';chime();}
    }else if(phase==='opening'){
      open=Math.min(1,open+dt*1.62);if(open===1)phase='open';
    }
    current=1+Math.round(height/5.10);
    cab.position.y=height;
    if(aboard)p.y=height;
    for(const doorsAt of doors){
      const access=doorsAt.y===null||Math.abs(height-doorsAt.y)<.01?open:0;
      for(const [mesh,sign] of doorsAt.panels)mesh.position.x=x+sign*(.785+access*1.57);
    }
  }
  function prompt(p,storey){
    if(aboard)return phase==='open'?'电梯选层':'';
    const close=distance(p,x,face+1.40)<2.04;
    return close&&!(phase==='open'&&Math.abs(height-storey.y)<.01)?'呼叫电梯':'';
  }
  function use(command,storey){
    if(command==='呼叫电梯'&&(phase==='closed'||phase==='open'||phase==='opening'))call(storey.y);
    if(command!=='电梯选层')return;
    panel.hidden=false;
    for(const b of buttons.children)b.setAttribute('aria-current',String(Number(b.dataset.floor)===storey.id));
    (buttons.querySelector('[aria-current="true"]')??buttons.firstChild).focus({preventScroll:true});
  }
  return {landing,update,support,prompt,use,dispose:()=>panel.remove(),get modal(){return !panel.hidden;},
    get locked(){return aboard&&phase!=='open';},get aboard(){return aboard;},
    get status(){return {floor:current,phase,open,height};}};
}

function visitors(v,makePerson,history){
  const plans=history?[
    {y:0,route:[[-23.9,21.7],[-19.4,11.4],[-12.6,5.9],[-13.2,-9.8],[-14.8,-17],[-20.5,-14.9]]},
    {y:0,route:[[9.5,24.8],[14.1,16.3],[15.2,8.3],[14.9,-1.7],[18.9,-11.8],[22.8,-.5]]},
    {y:5.1,route:[[-24.1,18.8],[-23.2,4.2],[-23.5,-12.5],[-17.2,-13.7],[-13.3,-6.8],[-14.1,12.6]]},
    {y:15.3,route:[[-14.2,16.0],[-11.4,9.92],[-12.65,-1.6],[-12.8,-12.2],[-20.1,-13.1],[-24.7,-11.9],[-24.7,2.6]]},
    {y:20.4,route:[[-24.1,16.1],[-23.5,-11.1],[-14.2,-12.0],[-13.2,-3.4],[-11.3,10.42],[-20.5,12.42]]}
  ]:[
    {y:0,route:[[-11.9,23.7],[-10.0,11.7],[-9.6,2.8],[-9.4,-7.8],[-11.2,-13.5],[-17.9,-7.3],[-16.4,8.1]]},
    {y:0,route:[[8.3,22.0],[12.0,16.0],[12.6,4.6],[10.1,-6.2],[7.7,-14.5],[2.2,-15.8],[-9.9,-15.36]]},
    {y:4.95,route:[[19.6,3.1],[17.9,-4.8],[16.5,-14.8],[8.2,-21.5],[-.5,-21.62],[-12.6,-21.23],[-17,-15.72]]}
  ];
  const crowd=plans.flatMap((plan,index)=>[0,1].map(j=>{
    const model=actor({seated:makePerson},v.root,(index+j+1)%4);
    model.group.name='博物馆参观者 '+(index*2+j+1);
    const open=plan.route.concat(plan.route.slice(1,-1).reverse(),[plan.route[0]]);
    const lengths=[0];
    for(let i=1;i<open.length;i++)lengths.push(lengths[i-1]+Math.hypot(open[i][0]-open[i-1][0],open[i][1]-open[i-1][1]));
    return {model,open,lengths,offset:j*21+index*8.0,y:plan.y};
  }));
  return (p,time)=>{
    for(const person of crowd){
      const {model,open,lengths,y,offset}=person,elapsed=(time*.91+offset)%lengths.at(-1);
      model.group.visible=Math.abs(y-p.y)<8.3;
      if(!model.group.visible)continue;
      const i=Math.max(0,lengths.findIndex(d=>d>elapsed)-1),a=open[i],b=open[i+1],f=(elapsed-lengths[i])/(lengths[i+1]-lengths[i]);
      const x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;
      walk(model,time+offset,x,y,z,Math.atan2(b[0]-a[0],b[1]-a[1]),.55);
    }
  };
}

export function museumRoom(T,materials,entry,makePerson,audio,journal){
  const history=entry.key==='visit-cultureHistory';
  const geology=entry.key==='visit-cultureGeology';
  const v=venueScene(T,materials,entry,history?'#a9a498':'#788f89');
  const lift=history?museumElevator(v,()=>audio.playDoorChime()):null;
  const plan=history?historyInterior(v,lift.landing):geologyInterior(v);
  const entrance=history?[0,25.0,pi,0,.084]:[0,23.55,pi,0,.063];
  const visitGuests=visitors(v,makePerson,history);
  const floorAt=height=>plan.levels.reduce((a,b)=>Math.abs(b.y-height)<Math.abs(a.y-height)?b:a);
  function support(x,z,y){
    if(!history)return plan.support(x,z,y);
    const level=floorAt(y),inside=lift.support(x,z,y);
    if(inside!==undefined)return inside;
    return lift.locked?null:plan.support(x,z,y,level);
  }
  const walker=venueWalker(v,entrance,support),p=walker.p;
  let level=history?plan.levels[0]:null,spin=0,angle=0;
  let study,held;
  const area=()=>history?level.id+'F · '+level.label:plan.section(p.x,p.z,p.y);
  const exhibit=()=>history?level.spots.find(s=>distance(p,s.x,s.z)<s.range):
    p.y<.75?plan.spots.find(s=>distance(p,s.x,s.z)<s.range):null;
  const onExit=()=>p.y<.4&&distance(p,plan.exit.x,plan.exit.z)<2.0;
  const atDesk=()=>history&&level.id===1&&distance(p,plan.desk.x,plan.desk.z)<1.82;
  // The real game cabinet faces the entrance (+Z). Do not reach through it
  // from the gallery, or from the overlook directly above the desk.
  const atStudy=()=>geology&&Math.abs(p.y)<.25&&p.z>22.9&&distance(p,-17.39,24.14)<1.5;
  function action(){
    if(study?.open)return '';
    if(onExit())return '走出展馆';
    const call=lift?.prompt(p,level);if(call)return call;
    const near=exhibit();
    if(near)return near.id==='mineral-cluster'?'转动紫水晶晶簇':'查看 '+museumExhibits.find(row=>row.id===near.id).name;
    return atDesk()?'查看参观路线':atStudy()?studyPrompt:'';
  }
  function use(toast){
    if(study?.open)return true;
    if(onExit())return false;
    const command=action();
    if(command==='呼叫电梯'||command==='电梯选层')lift.use(command,level);
    const spot=exhibit();
    if(spot){
      const info=museumExhibits.find(row=>row.id===spot.id),result=journal.stampExhibit(info.id);
      if(spot.id==='mineral-cluster')spin+=pi/3;
      const mark=result.fresh?(result.count===result.total?'　双馆印章已集齐。':'　印章 '+result.count+'/'+result.total+'。'):'';
      toast(info.name,info.text+mark);
    }else if(atDesk()){
      toast('安徽博物院 · 参观路线','从电梯前往 2F 青铜展陈、4F 徽州古宅和 5F 文房四宝。双馆印章可在街区手记里查看。');
    }else if(command===studyPrompt&&!document.querySelector('dialog[open]')){
      study??=geologyStudyPanel(()=>held?.clear());
      study.show();
    }
    return true;
  }
  function frame(renderer,aspect,keys,dt,time){
    if(history)lift.update(p,dt);
    if(geology)held=keys;
    if(!lift?.modal&&!lift?.locked&&!study?.open)walker.step(keys,dt);
    if(history){
      level=floorAt(p.y);
      v.sky.intensity=level.id===2?1.55:1.92;v.key.intensity=level.id===2?1.01:1.29;
    }else{
      angle+=(spin-angle)*(1-Math.exp(-5.4*dt));plan.sample.rotation.y=angle;
      v.sky.intensity=p.x< -19.8?1.46:1.72;v.sky.color.set('#d9e5e4');v.key.intensity=1.16;
    }
    visitGuests(p,time);walker.look(renderer,aspect,dt);
  }
  const mapZones=history?[[-27.5,-25.5,27.5,28.5,'#807465',''],[-9,-11,9,10,'#6d7169','中庭']]:
    [[-19.7,-25.5,22.5,26.5,'#697c77','恐龙厅'],[-19.7,-25.5,22.5,-15.6,'#5e7478','生命演化厅'],[-29.4,-25.5,-19.7,26.5,'#8b8070','矿物厅']];
  v.finish();
  const orbit=geology?(dx,dy,center)=>{if(!study?.open)walker.orbit(dx,dy,center);}:walker.orbit;
  return {visit:entry,frame,use,orbit,positionAt:walker.place,support,
    get position(){return walker.position;},get mode(){return entry.name+' · '+area();},get prompt(){return action();},
    get detail(){return history?(lift.locked?'客梯运行中':level.id===1?'从右侧廊道搭电梯上楼':'靠近展品导览牌收集印章'):
      '恐龙厅可上二楼俯看骨架。往前到生命演化厅，左侧通往矿物厅。';},
    get status(){return {area:area(),floor:history?level.id:p.y>1.4?2:1,lift:lift?.status,elevation:p.y,spin:angle};},
    drawMap(g){
      const marks=(history?level.spots:plan.spots).map(s=>[s.x,s.z,'#d8b788']);
      if(history)marks.push([liftPoint.x,liftPoint.face+.8,'#92cfcb']);
      venueMap(g,p,mapZones,plan.bounds,history?level.id+'F · '+level.label:area(),marks);
    },
    dispose(){study?.dispose();lift?.dispose();v.dispose();},
  };
}
