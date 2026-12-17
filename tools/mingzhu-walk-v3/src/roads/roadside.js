import {actor,model,walk} from '../gameplay/daily-life.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {carPool} from '../world/neighborhoods.js';
import {taxiMotion} from '../transit/taxi.js';
import {roadsideCooldown,roadsideLeg} from './roadside-sites.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const yawTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const ease=x=>Math.max(0,Math.min(1,x));
const moveBetween=(a,b,f)=>({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f});
const paints=['#394b5a','#817168','#71877f','#64717b','#6b5657','#9b917c'];
const playerNear=(p,q,limit)=>distance(p,q)<limit;

function stamp(ctx,parent){
  const {T}=ctx,edge=new T.MeshBasicMaterial({color:'#ffc264',transparent:true,opacity:.84,toneMapped:false});
  const ring=new T.Mesh(new T.TorusGeometry(.55,.023,6,32),edge);
  ring.rotation.x=-Math.PI*.5;ring.name='街头救援 · 互动位置';parent.add(ring);
  return ring;
}
function blinkers(ctx,root,support){
  const {T,materials}=ctx,holder=new T.Group();root.add(holder);
  holder.name=support?'巡修车 · 琥珀警示灯':'故障轿车 · 双闪';
  const light=new T.MeshBasicMaterial({color:support?'#ffb53b':'#ff941f',toneMapped:false});
  const bulbs=support?[[-.28,1.875,-.06],[.28,1.875,-.06]]:[
    [-.768,.606,-2.194],[.768,.606,-2.194],[-.783,.528,2.133],[.783,.528,2.133]];
  for(const [x,y,z] of bulbs){
    const plate=new T.Mesh(materials.unit,light);plate.position.set(x,y,z);
    plate.scale.set(support?.33:.16,support?.12:.054,support?.18:.056);holder.add(plate);
  }
  return holder;
}
function vanSkin(ctx,root){
  model(ctx,root,'明珠街区 · 巡修车',k=>{
    k.box(0,1.815,-.055,.96,.108,.225,'#5b5c53');
    k.box(0,1.84,-.055,.225,.15,.225,'#504a43');
    for(let i=0;i<4;i++)k.box((i-1.5)*.27,.707,-2.253,.17,.075,.015,i%2?'#b96533':'#e9bc6e',0,0,.53);
  });
}
function hood(ctx,root){
  const {T,materials}=ctx,pivot=new T.Group();pivot.name='故障轿车 · 引擎盖';pivot.position.set(0,.872,.965);root.add(pivot);
  const skin=new T.MeshStandardMaterial({color:'#53616a',roughness:.42,metalness:.43});
  const lid=new T.Mesh(materials.unit,skin);lid.scale.set(1.53,.057,1.15);lid.position.y=.02;lid.position.z=.565;
  lid.castShadow=true;pivot.add(lid);
  model(ctx,pivot,'引擎盖内侧加强筋',k=>{
    for(const side of [-1,1])k.rod(side*.60,-.035,.14,side*.33,-.035,.93,.038,'#414748');
    k.box(0,-.031,.898,1.20,.028,.034,'#484b4b');
  });
  const dark=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:'#343c3e',roughness:.87}));
  dark.position.set(0,.859,1.49);dark.scale.set(1.27,.091,.88);root.add(dark);
  const pump=model(ctx,root,'引擎舱',k=>{
    k.box(0,.927,1.50,.61,.123,.48,'#4e5453');
    k.box(.43,.947,1.62,.222,.14,.241,'#4a4d49');k.box(.43,1.027,1.61,.203,.026,.216,'#8b8880');
    k.box(-.42,.956,1.69,.201,.090,.237,'#acac91');
    k.rod(-.39,.923,1.32,-.10,.935,1.94,.071,'#7a7970');
  });
  return {pivot,dark,pump,skin};
}
function caseBody(ctx,root,fault){
  return model(ctx,root,fault.kit,k=>{
    k.box(0,.109,0,.382,.21,.244,fault.colour);
    k.box(0,.19,0,.393,.066,.255,'#454d49');
    k.box(0,.027,0,.388,.061,.252,'#484b47');
    for(const x of [-.131,.131])k.box(x,.154,.127,.033,.072,.019,'#cecab3');
    k.rod(-.081,.219,0,-.061,.298,0,.019,'#444b46');
    k.rod(-.061,.298,0,.061,.298,0,.029,'#545e55');
    k.rod(.061,.298,0,.081,.219,0,.019,'#444b46');
    k.box(0,.112,.126,.101,.050,.015,'#dfd5b4');
  });
}

function roadsideWorld(ctx,scene,ground,load,glow,makePlate,rig){
  const {T,materials}=ctx,root=new T.Group();root.name='街头救援 · 路边现场';scene.add(root);root.visible=false;
  const wreck=carPool(T,scene,load,glow,makePlate,'路边故障车'),service=carPool(T,scene,load,glow,makePlate,'巡修车');
  let owner,worker,ownerRig,markers,cases,mainCar,supportCar,props,steam,active;
  const smoke=new T.MeshBasicMaterial({color:'#d5e0d8',transparent:true,opacity:.17,depthWrite:false});
  function ensure(){
    if(owner)return;
    owner=actor(ctx,root,3);owner.group.name='路边求助车主';
    worker=actor(ctx,root,1);worker.group.name='巡修师傅';ownerRig=owner.rig;
    const vest=landmarkKit(T,materials,worker.rig.torso,()=>0);
    vest.ball(0,.345,.015,.447,.485,.286,'#c39a43');
    for(const z of [-.134,.158]){
      for(const y of [.258,.30])vest.box(0,y,z,.37,.021,.025,'#eee5bd');
      for(const x of [-.106,.106])vest.box(x,.417,z,.031,.170,.021,'#eee5bd');
    }vest.finish();
    markers=stamp(ctx,root);cases=new Map();
    const triangle=model(ctx,root,'反光警示牌',k=>{
      k.box(0,.054,0,.64,.08,.35,'#585c52');
      const a=[-.257,.12,.025],b=[.257,.12,.025],c=[0,.605,.025];
      for(const [p,q] of [[a,b],[b,c],[c,a]]){
        k.rod(...p,...q,.066,'#d15d32');
      }
    });
    const wheel=model(ctx,root,'待更换的轮胎',k=>{
      k.cyl(0,.103,0,.65,.204,.65,'#3c4342');
      k.cyl(0,.215,0,.32,.033,.32,'#878c89');
      k.cyl(0,.236,0,.165,.019,.165,'#515956');
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4;k.cyl(Math.sin(a)*.125,.237,Math.cos(a)*.125,.045,.022,.045,'#c4bca6');
      }
    });
    props={triangle,wheel};
    steam=Array.from({length:8},()=>{
      const puff=new T.Mesh(materials.ball,smoke);puff.name='引擎舱热气';root.add(puff);return puff;
    });
  }
  function dropCase(){
    if(active){root.add(active);active.visible=false;active=null;}
  }
  function setAt(object,p,angle,lift=0){
    object.position.set(p.x,p.y+lift,p.z);object.rotation.set(0,angle,0);
  }
  function onFoot(person,p,time,yaw,motion=0){
    walk(person,time,p.x,ground(p.x,p.z),p.z,yaw,motion);
  }
  function update(e,p,dt,night){
    wreck.begin();service.begin();
    root.visible=Boolean(e&&p.outside&&!p.overview);
    if(root.visible){
      ensure();
      const s=e.site,f=s.fault,phase=e.phase,age=e.age,leaving=phase==='leaving',t=p.t;
      const trouble=!leaving;
      const sedan=e.car;
      if(sedan){
        const slot=wreck.add(sedan.pose,sedan.pose.y+.091,'sedan',e.colour,sedan.speed,night,sedan.braking,dt);
        if(!mainCar)mainCar={beacon:blinkers(ctx,slot.root,false),...hood(ctx,slot.root)};
        const hot=trouble&&s.kind!=='tyre';
        mainCar.beacon.visible=trouble&&Math.floor(t*2.55)%2===0;
        mainCar.skin.color.set(e.colour);
        mainCar.dark.visible=mainCar.pump.visible=mainCar.pivot.visible=hot;
        mainCar.pivot.rotation.x=-.97*(phase==='repair'?1-ease((age-3.45)/.74):1);
      }
      if(e.van){
        const {pose,speed,braking}=e.van;
        const slot=service.add(pose,pose.y+.091,'suv','#bc913e',speed,night,braking,dt,0,{service:'巡修',customRoof:true});
        if(!supportCar){vanSkin(ctx,slot.root);supportCar=blinkers(ctx,slot.root,true);}
        supportCar.visible=Math.floor(t*5.6)%3!==0;
      }
      const witness=phase==='waiting'||phase==='called',hasKit=phase==='fetch'||phase==='carry';
      const ownerStep=leaving?ease(age/1.55):0,ownerP=moveBetween(s.owner,s.board,ownerStep);
      owner.group.visible=!leaving||ownerStep<1;
      if(owner.group.visible){
        const yaw=leaving?yawTo(s.owner,s.board):witness?yawTo(ownerP,p):yawTo(ownerP,s.work);
        onFoot(owner,ownerP,t,yaw,ownerStep>0?.66:0);
        if(witness&&distance(p,s.owner)<32){
          ownerRig.armR.rotation.x=-.78-.18*Math.sin(3.1*t);
          ownerRig.forearmR.rotation.x=phase==='called'?-1.19:-.49+.17*Math.cos(t*4.3);
        }
      }
      const reached=hasKit||phase==='repair'||leaving;
      const mechanicStart=s.point(-7.30,s.sideOffset+1.63);
      worker.group.visible=reached&&(!leaving||age<3.3);
      if(worker.group.visible){
        const arrival=leaving?1-ease((age-.4)/2.4):ease(e.curbTime/2.5);
        const mechanic=moveBetween(mechanicStart,s.crew,arrival),work=phase==='repair';
        onFoot(worker,mechanic,t,arrival>=.995?yawTo(mechanic,s.car):leaving?yawTo(s.crew,mechanicStart):yawTo(mechanicStart,s.crew),
          arrival>.01&&arrival<.995?.68:0);
        if(work){
          worker.rig.torso.rotation.x=.40+.08*Math.sin(age*5);
          worker.rig.thighL.rotation.x=-.54;worker.rig.shinL.rotation.x=.83;
          worker.rig.armL.rotation.x=-.69;worker.rig.armR.rotation.x=-1.12+.15*Math.sin(age*7);
          worker.rig.forearmR.rotation.x=-.91;
        }
      }
      if(hasKit||phase==='repair'){
        if(!cases.has(s.kind))cases.set(s.kind,caseBody(ctx,root,f));
        const box=cases.get(s.kind);
        if(active&&active!==box)dropCase();
        active=box;box.visible=true;
        if(phase==='carry'&&rig()?.forearmL){
          const hand=rig().forearmL;
          if(box.parent!==hand)hand.add(box);
          box.position.set(0,-.50,.067);box.rotation.set(.23,0,.11);
        }else{
          if(box.parent!==root)root.add(box);
          setAt(box,phase==='repair'?s.point(.1,s.sideOffset+1.8):s.tools,s.heading);
        }
      }else dropCase();
      const marker=phase==='waiting'?s.owner:phase==='fetch'?s.tools:phase==='carry'?s.work:null;
      markers.visible=Boolean(marker&&!p.photo&&distance(p,marker)<48);
      if(markers.visible){markers.position.set(marker.x,marker.y+.14,marker.z);}
      props.triangle.visible=trouble;setAt(props.triangle,s.point(-2.95,s.sideOffset+.44),s.heading);
      props.wheel.visible=trouble&&s.kind==='tyre'&&phase!=='waiting';
      setAt(props.wheel,s.point(-1.32,s.sideOffset+1.42),s.heading);
      for(const [i,v] of steam.entries()){
        v.visible=trouble&&s.kind==='heat'&&distance(p,s.car)<56;if(!v.visible)continue;
        const f=(t*.48+i/steam.length)%1,origin=s.point(1.59+.19*Math.sin(i),s.sideOffset+.15*Math.cos(i));
        v.position.set(origin.x+.29*f,origin.y+1.17+f*.84,origin.z+f*.22+Math.sin(f*8+i)*.089);
        v.scale.setScalar(.105+.38*f);
      }
    }else dropCase();
    wreck.end();service.end();
  }
  return {update};
}

export function cityRoadside({ctx,scene,ground,sites,load,glow,makePlate,rig,account,award,blocked,collides,
  signal,toast,audio,now=Date.now}){
  const world=roadsideWorld(ctx,scene,ground,load,glow,makePlate,rig),bodies=[];
  let event=null;
  const eligible=p=>p.outside&&!p.overview&&!p.driving&&!p.cycling&&!p.photo&&Math.abs(p.level)<.64&&Math.abs(p.speed)<1.15;
  const cooling=(s,clock)=>clock-(account().roadsideTimes?.[s.id]??0)<roadsideCooldown;
  const target=e=>e.phase==='waiting'?e.site.owner:e.phase==='fetch'?e.site.tools:e.phase==='carry'?e.site.work:null;
  const enter=(e,phase)=>{e.phase=phase;e.age=0;};
  function start(site){
    const index=sites.indexOf(site);
    return {site,phase:'waiting',age:0,curbTime:0,colour:paints[index%paints.length],
      car:roadsideLeg(site,'exit','car'),van:null,departedCar:false,departedVan:false};
  }
  function prompt(p){
    if(!event||!eligible(p))return '';
    const q=target(event);if(!q||!playerNear(p,q,2.18))return '';
    return event.phase==='waiting'?'询问故障车车主':event.phase==='fetch'?'提起'+event.site.fault.kit:'把工具交给巡修师傅';
  }
  function use(p){
    if(!prompt(p))return false;
    const e=event,s=e.site;
    if(e.phase==='waiting'){
      enter(e,'called');e.van=roadsideLeg(s,'enter','support');
      audio.playMissionStart();toast(s.fault.title,s.fault.line+' 巡修车已经出发。');
    }else if(e.phase==='fetch'){
      enter(e,'carry');audio.playDoorChime();toast('已取'+s.fault.kit,'走到故障车旁，把工具交给师傅。');
    }else{
      enter(e,'repair');audio.playDoorChime();toast('师傅开始检修','在车旁稍等，修好后车主会把车开走。');
    }
    return true;
  }
  function advance(mover,other,dt,p){
    return taxiMotion(mover,dt,p.t,mover.at,
      (next,old)=>blocked(next,old,p)||Boolean(other&&collides(other.pose,next,old)),signal);
  }
  function update(dt,p,night){
    const clock=now();
    if(event&&(distance(p,event.site.car)>195||event.phase==='waiting'&&cooling(event.site,clock)))event=null;
    if(!event&&p.outside&&!p.overview){
      const available=sites.filter(s=>distance(p,s.car)<105&&!cooling(s,clock)).sort((a,b)=>distance(p,a.car)-distance(p,b.car));
      if(available.length)event=start(available[0]);
    }
    const e=event;
    if(e&&p.outside&&!p.overview){
      e.age+=dt;
      if(e.phase==='called'&&advance(e.van,e.car,dt,p)){
        enter(e,'fetch');audio.playDoorChime();toast('巡修车到场','从巡修车尾取'+e.site.fault.kit+'。');
      }
      if(e.phase==='fetch'||e.phase==='carry')e.curbTime+=dt;
      if(e.phase==='repair'){
        e.curbTime=Math.max(3,e.curbTime);
        if(e.age>=4.2&&distance(p,e.site.work)<28){
          const completed=award(e.site.id,clock);
          if(completed||cooling(e.site,clock)){
            enter(e,'leaving');e.van=roadsideLeg(e.site,'exit','support');
            if(completed){audio.playMissionComplete();toast('救援完成　+¥'+e.site.pay,'车辆恢复行驶 · 游戏币余额 ¥'+account().cash);}
          }
        }
      }
      if(e.phase==='leaving'){
        if(!e.departedCar&&e.age>=1.55&&advance(e.car,e.van,dt,p)){e.departedCar=true;e.car=null;}
        if(!e.departedVan&&e.age>=3.3&&advance(e.van,e.car,dt,p)){e.departedVan=true;e.van=null;}
        if(e.departedCar&&e.departedVan)event=null;
      }
    }
    bodies.length=0;
    if(event){
      if(event.car)bodies.push(event.car.pose);
      if(event.van)bodies.push(event.van.pose);
    }
    world.update(event,p,dt,night);
  }
  function guide(p){
    const e=event;if(!e||!p.outside||p.overview||p.photo||distance(p,e.site.car)>112||e.phase==='leaving')return null;
    if(e.phase==='waiting')return {title:e.site.name+' · 车主求助',target:e.site.owner,
      detail:p.driving?'附近有故障车 · 靠边停车后步行过去':'到故障车旁与车主交谈',passive:true};
    const detail=e.phase==='called'?e.van.paused||'巡修车距现场 '+Math.max(0,Math.ceil(e.van.goal-e.van.run))+' 米':
      e.phase==='fetch'?'到巡修车尾取'+e.site.fault.kit:e.phase==='carry'?'把工具交到故障车旁':'师傅正在检修 · '+Math.max(0,Math.ceil(4.2-e.age))+' 秒';
    return {title:e.site.name+' · '+e.site.fault.title,target:target(e)??e.site.work,detail};
  }
  return {sites,bodies,update,prompt,use,guide,get event(){return event;}};
}
