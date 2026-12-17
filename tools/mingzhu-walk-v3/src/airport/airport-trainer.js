import {flightCity} from '../world/flight-city.js';
import {airportFlight,flightControls,flightRunway,knots} from './airport-flight.js';
import {airliner} from './airport-aircraft.js';
import {cockpitModel} from './airport-cockpit.js';
import {venueScene} from '../landmarks/venues/venue-walk.js';

const PI=Math.PI;
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const skyVertex='varying vec3 viewRay; void main(){viewRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}' ;
const skyFragment=[
  'varying vec3 viewRay;',
  'float f(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
  'float n(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(f(i),f(i+vec2(1,0)),a.x),mix(f(i+vec2(0,1)),f(i+vec2(1,1)),a.x),a.y);}',
  'void main(){vec3 ray=normalize(viewRay);float height=smoothstep(0.,5200.,cameraPosition.y);',
  'vec3 sky=mix(vec3(.61,.716,.79),mix(vec3(.19,.409,.676),vec3(.088,.238,.455),height),smoothstep(.0,.76,ray.y));',
  'float glare=max(0.,dot(ray,normalize(vec3(-3.,10.,8.))));',
  'sky+=vec3(.35,.27,.12)*pow(glare,21.)+vec3(.9,.75,.55)*pow(glare,1200.);',
  'if(ray.y>.035){vec2 p=ray.xz/(ray.y+.14)*2.3+vec2(7.2,6.8);float cloud=n(p)*.54+n(p*2.15)*.29+n(p*4.32)*.12+n(p*9.1)*.05;',
  'float edge=smoothstep(.49,.71,cloud)*smoothstep(.03,.25,ray.y);',
  'vec3 lit=mix(vec3(.57,.636,.716),vec3(.99,.98,.95),smoothstep(.54,.79,cloud));',
  'sky=mix(sky,lit+pow(glare,5.)*(1.-edge)*.42,edge*(1.-height*.58));}',
  'gl_FragColor=vec4(sky,1.);',' #include <colorspace_fragment>','}',
].join('\n');

function skyDome({T,scene}){
  const skyGeo=new T.SphereGeometry(17800,36,22),skyMaterial=new T.ShaderMaterial({
    vertexShader:skyVertex,fragmentShader:skyFragment,side:T.DoubleSide,depthWrite:false,depthTest:false,
  });
  const dome=new T.Mesh(skyGeo,skyMaterial);dome.renderOrder=-180;dome.frustumCulled=false;scene.add(dome);
  return {dome,dispose(){skyGeo.dispose();skyMaterial.dispose();}};
}

function passengerWindow(v,root,airline){
  const k=v.kit(root),wall='#d1cec7',trim='#b8c4c7',mid=-1.64;
  k.box(mid,.397,0,.13,.82,9.08,wall);
  k.box(mid,1.95,0,.13,.61,9.08,wall);
  for(const side of [-1,1])k.box(mid,1.275,side*2.47,.14,.91,3.56,wall);
  k.box(-.42,2.23,0,2.55,.13,8.0,'#d9d8cc');
  for(const z of [-.637,.637]){
    k.box(mid+.03,1.29,z,.12,.75,.14,trim);
    k.box(mid+.085,1.31,z,.07,.62,.037,'#5b696e');
  }
  for(const y of [.915,1.665]){
    k.box(mid+.03,y,0,.14,.10,1.59,trim);
    k.box(mid+.085,y,0,.071,.030,1.28,'#78878b');
  }
  for(const y of [.97,1.61])for(const z of [-.58,.58])k.box(mid+.043,y,z,.12,.17,.175,trim,PI/2,y<1.2?-.55:.55);
  k.box(.33,1.04,.50,.41,.58,.158,airline.ink,0,.07);
  k.box(.34,.44,-.086,.42,.15,.52,airline.ink);
  k.box(-.64,.52,-.219,.62,.062,.45,'#879290');
  k.box(-.665,.568,-.267,.28,.012,.234,'#c2bdb2');
  v.board(k,-1.497,1.83,0,.54,.17,airline.gate+' · '+airline.short,'','靠窗座位',airline.ink,PI/2);
}

function flightUI(airline,passenger,toggle,leave){
  const panel=document.createElement('section');panel.className='airport-flight-panel';panel.setAttribute('aria-label','骆岗机场飞行模拟');
  const line=document.createElement('strong'),sub=document.createElement('span'),actions=document.createElement('div');
  line.textContent=airline.short+' · '+(passenger?'乘机观景':'飞行驾驶');
  actions.className='flight-touch';
  const held=new Set();
  function button(label,kind,key){
    const el=document.createElement('button');el.type='button';el.textContent=label;
    if(kind==='hold'){
      el.addEventListener('pointerdown',event=>{event.preventDefault();el.setPointerCapture(event.pointerId);held.add(key);el.classList.add('held');});
      for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,()=>{held.delete(key);el.classList.remove('held');});
    }else el.onclick=()=>toggle(key);
    actions.append(el);
  }
  if(!passenger){
    for(const [label,key] of [['油门＋','KeyW'],['油门－','KeyS'],['抬头','ArrowDown'],['低头','ArrowUp'],
      ['左倾','KeyA'],['右倾','KeyD'],['左舵','KeyQ'],['右舵','KeyE'],['减速','Space']])button(label,'hold',key);
    for(const [label,key] of [['停机刹车','brake'],['起落架','gear'],['襟翼','flap'],['视角','view'],['重置','reset']])button(label,'toggle',key);
  }else button('视角','toggle','view');
  const exit=document.createElement('button');exit.type='button';exit.className='flight-exit';exit.textContent='F · 返回客舱';exit.onclick=leave;
  const nav=document.createElement('span'),hint=document.createElement('small');
  const bottom=document.createElement('div');bottom.className='flight-bottom';
  const end=document.createElement('button');end.type='button';end.className='flight-end';
  end.onclick=()=>{end.blur();toggle('end');};
  if(!passenger)bottom.append(end);
  const fold=document.createElement('button');
  fold.type='button';fold.className='flight-fold';fold.textContent='收起面板';
  fold.setAttribute('aria-expanded','true');
  fold.onclick=()=>{
    const compact=panel.classList.toggle('compact');
    // Closing the touch controls during a multi-touch gesture must not
    // leave the throttle or another continuous command latched.
    held.clear();for(const el of actions.querySelectorAll('.held'))el.classList.remove('held');
    fold.setAttribute('aria-expanded',String(!compact));
    fold.textContent=compact?'展开面板':'收起面板';
  };
  bottom.append(fold,exit);panel.append(line,sub,nav,hint,actions,bottom);
  document.body.append(panel);document.body.classList.add('airport-flying');
  const coarse=matchMedia('(pointer: coarse), (max-width:640px)').matches;
  const write=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
  const degrees=yaw=>String(Math.round(540-yaw*180/PI)%360).padStart(3,'0')+'°';
  return {held,paint(p,mode,runway){
    const [x,z]=runway.at(runway.length*.5),dx=x-p.x,dz=z-p.z;
    const km=Math.hypot(dx,dz)*.001;
    write(line,airline.short+(airline.model?' '+airline.model:'')+' · '+(passenger&&mode===0?'乘机观景':['驾驶舱','机外跟随','高空俯瞰'][mode])+'　'+(p.margin<2300?'接近影像边界 · 建议返航':p.state));
    write(sub,knots(p.speed)+' 节　'+Math.round(p.altitude)+' 米　'+(p.climb>0?'+':'')+p.climb.toFixed(1)+' m/s　油门 '+Math.round(p.thrust*100)+'%');
    end.hidden=!(p.ground&&p.speed<.1&&!p.thrust&&!p.lastLanding);
    if(!end.hidden)write(end,'改用 '+(p.end===32?14:32)+' 号跑道');
    write(nav,(p.ground?p.end+' 跑道 · 剩余 '+Math.round(p.remaining)+' 米':'航向 '+degrees(p.heading)+(km>1.6?'　骆岗 '+degrees(Math.atan2(dx,dz))+' / '+km.toFixed(1)+' km':'　跑道 32 / 14'))+
     (passenger?'':'　轮'+(p.gear?'↓':'↑')+'  襟翼 '+p.flap));
    const roll=knots(p.rotationSpeed);
    const tip=p.lastLanding?.hard?'按 R 重置回跑道':p.ground&&!p.lastLanding?'按住 W 加速，'+roll+' 节按 ↓ 抬头':
      p.clearance<70&&p.climb<0?(p.gear?'模拟下降 · 留意姿态':'模拟下降 · G 切换起落架'):p.ground?'S 收油门，空格刹车':'W/S 油门　↓/↑ 俯仰　A/D 倾斜　Q/E 方向';
    write(hint,passenger?'拖动画面环视窗外':coarse?(p.ground&&!p.lastLanding?'按住油门＋，'+roll+' 节后按抬头':'拖动环视 · 视角键切换俯瞰'):tip+'\nB 驻车　G 轮　H 襟翼　V 视角　R 重置');
  },dispose(){held.clear();panel.remove();document.body.classList.remove('airport-flying');}};
}

export function airportTrainer(T,materials,entry,map,airline,passenger,leave) {
  const v=venueScene(T,materials,entry,0x8eafca),runway=flightRunway(map.runway);
  v.camera.far=19000;v.camera.fov=65;v.camera.updateProjectionMatrix();
  const outside=skyDome(v),city=flightCity(v,map,runway,airline.gate);
  let sim=airportFlight(runway,32,passenger,city.surface);
  const motion=new T.Group(),cockpit=new T.Group(),aircraft=new T.Group();
  // The instrument panel needs centimetre precision. Keep it on its own
  // depth buffer so a 19 km city view can use a distant near plane.
  const foreground=new T.Scene(),eyes=v.camera.clone();
  foreground.add(v.sky.clone(),v.key.clone());
  motion.add(cockpit,aircraft);aircraft.position.set(0,-3.20,passenger?-5.9:0);
  const panels=passenger?null:cockpitModel(v,cockpit,map.runway,airline);
  if(passenger)passengerWindow(v,cockpit,airline);
  airliner(T,materials,aircraft,airline,false);
  if(airline.scale)aircraft.scale.set(...airline.scale);
  const parts=passenger?aircraft.children.map(o=>[o,o.visible,/曲面机翼|发动机短舱|翼尖小翼/.test(o.name)]):[];
  function updateExterior(){
    (mode===0?foreground:v.scene).add(motion);
    for(const [part,visible,windowPart] of parts)part.visible=mode===0?windowPart:visible;
    if(passenger)aircraft.position.z=mode===0?-5.9:0;
  }
  const gear=aircraft.userData.gear;
  const up=new T.Vector3(),dir=new T.Vector3(),view=new T.Vector3();
  const toggles={KeyB:'brake',KeyG:'gear',KeyH:'flap',KeyR:'reset',KeyV:'view'};
  let lookYaw=0,lookPitch=0,mode=0;
  function toggle(name){
    if(name==='end'&&sim.p.ground&&sim.p.speed<.1&&!sim.p.thrust&&!sim.p.lastLanding){
      sim=airportFlight(runway,sim.p.end===32?14:32,passenger,city.surface);lookPitch=lookYaw=0;
    }else if(name==='view'){mode=(mode+1)%3;updateExterior();}
    else sim.toggle(name);
    if(name==='view'||name==='reset')lookPitch=lookYaw=0;
  }
  updateExterior();
  const ui=flightUI(airline,passenger,toggle,leave);
  v.finish();
  return {
    get p(){return sim.p;},
    get position(){const {x,z,heading}=sim.p;return [x,z,heading+(passenger?-PI/2:0)+lookYaw];},
    get passenger(){return passenger;},get chase(){return mode!==0;},get view(){return mode;},
    key(code,repeat){
      if(passenger&&code!=='KeyV'||!Object.hasOwn(toggles,code))return false;
      if(!repeat)toggle(toggles[code]);
      return true;
    },
    zoom:1,
    orbit(dx,dy,center){
      if(center){lookYaw=lookPitch=0;return;}
      const limit=passenger?2.356:1.92;
      lookYaw=mode?lookYaw-dx*.005:clamp(lookYaw-dx*.004,-limit,limit);
      lookPitch=clamp(lookPitch-dy*.003,-1.27,1.36);
    },
    drawMap(g) {
      const p=sim.p,[a,b]=map.runway,s=city.mini(g,p);
      const p2=([x,z])=>[98+(x-p.x)*s,98+(z-p.z)*s];
      strokeMini(g,p2(a),p2(b));
      const [X,Z]=p2([p.x,p.z]);g.save();g.translate(X,Z);g.rotate(-p.heading);
      g.fillStyle='#e5cd82';g.beginPath();g.moveTo(0,8);g.lineTo(-5,-4);g.lineTo(5,-4);g.closePath();g.fill();g.restore();
      g.fillStyle='#10282cb8';g.fillRect(0,0,196,24);
      g.fillStyle='#f2eed9';g.font='bold 13px sans-serif';g.fillText('合肥　·　'+(98/s/1000).toFixed(1)+' km 半径',10,17);
      g.fillText('北 ↑',157,17);
    },
    frame(renderer,aspect,keys,dt,time){
      const pressed=new Set([...keys,...ui.held]);
      sim.step(dt,flightControls(pressed));
      const p=sim.p;city.update(p,time);if(!mode)panels?.paint(p);ui.paint(p,mode,runway);
      motion.position.set(p.x,p.altitude+city.datum(p.x,p.z)+3.32,p.z);motion.rotation.set(-p.pitch,p.heading,-p.bank,'YXZ');motion.updateMatrixWorld();
      gear.visible=(!passenger||mode!==0)&&p.gearTravel>.053;
      gear.position.y=2.33*(1-p.gearTravel);gear.scale.y=.27+.73*p.gearTravel;

      cockpit.visible=mode===0;aircraft.visible=passenger||mode!==0;
      if(mode){
        // Chase stays level during a bank. Orbit and pitch are independent
        // of the flight controls, including at the near-vertical bird's-eye view.
        const a=p.heading+lookYaw,h=clamp((mode===1?.422:PI/2)-lookPitch,.048,PI/2-.0001);
        const reach=Math.max(.78,this.zoom)*(mode===1?46*Math.max(1,...(airline.scale??[]))*Math.max(1,.98/aspect):Math.max(96,60/aspect));
        const horizontal=Math.cos(h)*reach;
        dir.set(-Math.sin(a)*horizontal,Math.sin(h)*reach,-Math.cos(a)*horizontal);
        v.camera.position.copy(motion.position).add(dir);
        view.copy(motion.position);v.camera.up.set(0,1,0);
      }else{
        dir.set(passenger?-.79:-.62,passenger?1.23:1.44,passenger?0:-.014);
        motion.localToWorld(dir);v.camera.position.copy(dir);
        const a=(passenger?-Math.PI*.5:0)+lookYaw,h=(passenger?-.19:-.13)+lookPitch;
        view.set(Math.sin(a)*Math.cos(h),Math.sin(h),Math.cos(a)*Math.cos(h)).applyQuaternion(motion.quaternion).add(dir);
        v.camera.up.copy(up.set(0,1,0).applyQuaternion(motion.quaternion));
      }
      v.camera.lookAt(view);outside.dome.position.copy(v.camera.position);
      // Reserve the aircraft's silhouette in chase and overhead views.
      // Use altitude rather than terrain clearance, which jumps above towers.
      const near=clamp((p.altitude-160)*.024,
        mode===0?.28:mode===1?2:9,mode===1?10:48);
      const height=Math.max(0,v.camera.position.y);
      // Keep the runway clear at low altitude. At cruising altitude the
      // optical path through the haze also includes the vertical distance.
      v.scene.fog.near=Math.max(420,1350-height*.27);
      v.scene.fog.far=Math.hypot(12400+height*.34,height*1.56);
      const far=Math.max(19000,Math.ceil((v.scene.fog.far+1200)/1000)*1000);
      if(v.camera.aspect!==aspect||v.camera.near!==near||v.camera.far!==far){
        v.camera.far=far;
        v.camera.aspect=aspect;v.camera.near=near;v.camera.updateProjectionMatrix();
      }
      city.render(renderer,v.camera);
      if(mode===0){
        eyes.copy(v.camera,false);eyes.near=.122;eyes.far=135;eyes.updateProjectionMatrix();
        const clear=renderer.autoClear;
        try{
          renderer.autoClear=false;renderer.clearDepth();renderer.render(foreground,eyes);
        }finally{renderer.autoClear=clear;}
      }
    },
    dispose(){ui.dispose();city.dispose();outside.dispose();v.scene.add(motion);v.dispose();},
  };
}

function strokeMini(g,a,b){
  g.strokeStyle='#b6c6c5';g.lineWidth=4;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();
}
