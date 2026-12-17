import {directions} from '../roads/street-navigation.js';

// Use the actual remaining route, including detours, for both the glass
// display and the centre console. Distances start at the car, not node zero.
export function nextCue(route,x,z){
  if(!route?.points?.length)return null;
  const {points,at=0}=route;
  if(at>=points.length)return {kind:'end',label:'到达路线终点',range:''};
  const remaining=[{x,z},...points.slice(at)];
  // Retain the incoming bearing in the last three metres before the corner.
  const a=points[at-1],b=points[at];
  const incoming=a&&Math.hypot(b.x-a.x,b.z-a.z)>3?Math.atan2(b.x-a.x,b.z-a.z):null;
  const {length,turn,until}=directions(remaining,0,incoming);
  const distance=turn?until:length;
  const range=distance>=1000?(distance/1000).toFixed(1)+' 公里':Math.round(distance)+' 米';
  if(!turn)return length<10?{kind:'end',label:'到达路线终点',range:''}:
    {kind:'straight',label:'沿路线行驶',range};
  const kind=turn.startsWith('掉头')?'back':turn.startsWith('左转')?'left':'right';
  return {kind,label:turn.replace('进入',' · '),range};
}

// Cabin space is in metres relative to the driver's eyes. A separate depth
// layer keeps the wheel and instruments clear of the city's far clipping range.
export function driverCabin(T){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.02,5);
  const wheel=new T.Group(),dash=new T.Group();
  scene.add(dash,wheel);
  const fill=new T.HemisphereLight(0xfffbef,0x667182,2.05),sun=new T.DirectionalLight(0xffecd6,1.8);
  sun.position.set(-3,5,2);scene.add(fill,sun);
  const mat=(color,roughness=.7,metalness=.05)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const hide=mat(0x242931),rubber=mat(0x10161c),edge=mat(0x46525b),silver=mat(0xb3c2c6,.33,.58),soft=mat(0x323c45),trim=mat(0x966646);
  const led=new T.MeshBasicMaterial({color:0x72e6ce,toneMapped:false});
  const cube=new T.BoxGeometry(1,1,1);
  function put(parent,geometry,material,x,y,z){
    const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function box(parent,x,y,z,w,h,d,m,rz=0){
    const mesh=put(parent,cube,m,x,y,z);mesh.scale.set(w,h,d);mesh.rotation.z=rz;return mesh;
  }
  function ring(parent,x,y,z,r,w,m){
    return put(parent,new T.TorusGeometry(r,w,10,72),m,x,y,z);
  }
  function panel(width,height,x,y,z,w,h,angle=0){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    const mesh=put(dash,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,toneMapped:false}),x,y,z);
    mesh.rotation.y=angle;
    return {ctx:canvas.getContext('2d'),tex,mesh};
  }
  // Windscreen surround, cowl, door tops and continuous satin trim.
  for(const side of [-1,1]){
    const x=side<0?-.56:1.18;
    for(const [offset,width,m] of [[0,.095,rubber],[.008,.072,soft],[-.026,.005,edge]]){
      const pillar=box(dash,x+side*offset,.16,-.94,width,1.24,.087,m,side*.34);
      pillar.rotation.x=.35;
    }
    box(dash,x,-.46,-.55,.089,.52,1.48,hide);
    box(dash,x,-.206,-.55,.098,.018,1.48,edge);
  }
  box(dash,.28,.497,-.76,2.08,.17,.18,hide);
  box(dash,0,-.47,-1.07,3.6,.51,.52,hide);
  box(dash,.17,-.985,-.986,3.64,.67,.346,rubber);
  box(dash,.18,-.981,-.22,3.6,.06,1.29,hide);
  box(dash,.1,-.219,-1.085,3.6,.024,.39,soft);
  box(dash,.09,-.344,-.809,3.6,.036,.022,trim);
  box(dash,.09,-.317,-.798,3.6,.008,.012,silver);
  box(dash,.09,-.323,-.79,3.6,.003,.008,led);
  for(const side of [-1,1]){
    const x=side<0?-.371:.95;
    box(dash,x,-.268,-.80,.193,.07,.031,edge);
    box(dash,x,-.268,-.78,.185,.059,.012,rubber);
    for(let i=-2;i<=2;i++)box(dash,x,-.268+i*.010,-.77,.17,.003,.016,soft);
    box(dash,x,-.268,-.75,.04,.008,.01,silver);
  }
  box(dash,0,-.29,-.86,.505,.20,.195,rubber);
  box(dash,0,-.198,-.883,.525,.032,.23,soft);
  box(dash,0,-.208,-.746,.535,.02,.125,hide);
  for(const sign of [-1,1])box(dash,sign*.256,-.288,-.805,.024,.184,.124,hide,sign*.16);
  const cluster=panel(768,240,0,-.289,-.756,.464,.145);
  const screen=panel(576,320,.504,-.282,-.735,.36,.20,-.24);
  box(dash,.51,-.282,-.766,.385,.224,.044,rubber).rotation.y=-.24;
  for(const x of [.38,.63]){
    ring(dash,x,-.441,-.737,.030,.004,silver);
    box(dash,x,-.419,-.731,.004,.012,.01,led);
  }
  // The side glass stays transparent to the street. Continue both doors
  // behind the old dashboard mesh for shoulder checks and passenger views.
  const interior=new T.Group();dash.add(interior);
  const liner=mat(0x505963),stitch=mat(0x79858a),belt=mat(0x141920);
  box(interior,.31,.437,.40,1.86,.075,2.62,liner);
  box(interior,.31,-1.09,.35,1.8,.08,2.32,rubber);
  box(interior,.335,-.67,-.298,.206,.55,.926,soft);
  box(interior,.335,-.386,-.046,.215,.07,.425,hide);
  for(const sign of [-1,1]){
    const x=.31+sign*.87;
    const side=(inset,y,z,w,h,d,m)=>box(interior,x-sign*inset,y,z,w,h,d,m);
    side(0,.327,.38,.095,.161,2.31,soft);
    side(.008,.242,.38,.069,.018,2.31,rubber);
    side(0,.054,.44,.109,.73,.127,hide);
    side(.044,.024,.43,.04,.53,.036,belt);
    side(.05,.161,.43,.035,.084,.076,edge);
    side(0,-.551,.885,.087,.72,1.39,hide);
    side(0,-.205,.885,.097,.019,1.39,edge);
    side(.002,-.837,-.25,.083,.26,1.49,rubber);
    side(.043,-.299,.33,.019,.027,2.18,trim);
    side(.055,-.327,.33,.012,.004,2.18,stitch);
    side(.048,-.374,-.36,.031,.069,.22,rubber);
    side(.071,-.365,-.358,.026,.021,.147,silver);
    side(.085,-.536,-.079,.118,.072,.674,soft);
    side(.099,-.493,-.249,.065,.012,.214,rubber);
    for(const z of [-.312,-.247])side(.102,-.483,z,.037,.012,.047,edge);
    const seat=new T.Group();interior.add(seat);
    seat.position.set(.31+sign*.34,0,.03);
    const bolster=(y,z,w,h,d,m)=>{
      const pad=put(seat,new T.SphereGeometry(1,20,12),m,0,y,z);
      pad.scale.set(w,h,d);return pad;
    };
    bolster(-.639,-.046,.292,.084,.347,soft);
    bolster(-.371,.263,.276,.417,.101,hide).rotation.x=.17;
    bolster(-.37,.207,.186,.338,.076,soft).rotation.x=.17;
    for(const a of [-1,1])box(seat,.083*a,-.05,.306,.014,.18,.014,silver);
    bolster(.054,.321,.171,.122,.093,soft);
  }
  box(interior,.31,-.41,1.52,1.76,.66,.19,hide);
  box(interior,.31,-.698,1.179,1.76,.15,.604,soft);
  // Rotating wheel, split spokes, steering switches and centre casting.
  const rotor=new T.Group();wheel.add(rotor);
  wheel.position.set(0,-.311,-.565);wheel.rotation.x=-.21;
  ring(rotor,0,0,0,.179,.019,rubber);
  ring(rotor,0,0,.005,.178,.016,hide);
  ring(rotor,0,0,.009,.164,.002,edge);
  box(rotor,0,.178,.021,.011,.037,.003,led);
  for(const side of [-1,1]){
    const a=side*.18;
    box(rotor,side*.108,-.002,0,.134,.061,.031,rubber,a);
    box(rotor,side*.109,-.023,.018,.117,.009,.012,silver,a);
    box(rotor,side*.116,.002,.02,.064,.032,.01,soft,a);
    for(let i=0;i<3;i++)box(rotor,side*(.095+i*.018),i*.003,.027,.01,.003,.003,silver);
    box(rotor,side*.034,-.105,0,.022,.136,.023,silver,-side*.18);
    box(rotor,side*.034,-.105,.014,.012,.144,.015,hide,-side*.18);
  }
  const boss=put(rotor,new T.SphereGeometry(.084,28,16),hide,0,-.013,.02);boss.scale.set(1,.90,.48);
  ring(rotor,0,0,.06,.030,.0025,silver);
  for(const side of [-1,1])box(rotor,side*.009,0,.064,.006,.03,.004,silver,side*.59);
  // Distinct passenger sightlines and interior fittings. Only one is
  // visible, and returning to the driver's seat restores the original dash.
  const fittings={};
  function variant(id,x,z,fov,colour){
    const group=new T.Group();group.visible=false;dash.add(group);
    fittings[id]={group,x,z,fov,colour};return group;
  }
  const van=variant('truck',.831,.293,67,0x404442);
  const suv=variant('suv',.656,.222,63,0x242d35);
  const hatch=variant('hatch',.485,.071,68,0x392f2e);
  const sedan=variant('sedan',.589,.163,60,0x242931);
  const ochre=mat(0xc58b46),linen=mat(0xd0c4ae),paper=mat(0xf2e9d8);
  // High cab, square pillars, overhead compartments and delivery docket.
  box(van,.52,.465,-.894,2.19,.261,.326,soft);
  for(const x of [-.18,.47,1.126]){
    box(van,x,.442,-.712,.604,.177,.032,edge);
    box(van,x,.385,-.682,.141,.024,.044,rubber);
  }
  for(const x of [-.49,1.297]){
    box(van,x,.09,-.815,.093,.76,.104,soft);
    box(van,x,.02,-.738,.031,.361,.039,ochre);
  }
  box(van,.837,-.16,-.941,.6,.098,.319,rubber);
  for(let i=0;i<7;i++)box(van,.61+i*.074,-.159,-.772,.048,.051,.021,i===0?ochre:edge);
  box(van,.932,-.244,-.732,.265,.177,.022,ochre).rotation.x=-.28;
  box(van,.932,-.236,-.712,.232,.15,.014,paper).rotation.x=-.28;
  for(let i=0;i<4;i++)box(van,.924,-.191-.021*i,-.721+i*.006,.166,.004,.011,edge);
  box(van,.932,-.165,-.719,.086,.022,.035,silver);
  // SUV grab rail, side vents and a raised centre display.
  for(const x of [.768,1.024])box(suv,x,-.281,-.741,.038,.04,.121,silver);
  box(suv,.897,-.279,-.688,.278,.039,.045,hide);
  box(suv,.507,-.154,-.789,.419,.042,.11,rubber);
  for(let i=0;i<6;i++)box(suv,1.119+i*.007,.125,-.792,.012,.247,.041,edge,.25);
  // Small car with two circular vents and a two-tone fascia.
  box(hatch,.825,-.326,-.762,.416,.19,.047,linen);
  for(const x of [.763,.951]){
    const vent=put(hatch,new T.CylinderGeometry(.063,.063,.018,24),rubber,x,-.287,-.729);vent.rotation.x=Math.PI/2;
    ring(hatch,x,-.287,-.716,.065,.008,silver);
    for(let i=-2;i<=2;i++)box(hatch,x,-.287+i*.017,-.713,.107,.006,.011,edge);
  }
  box(sedan,.94,-.37,-.784,.391,.023,.031,trim);
  box(sedan,.939,-.425,-.781,.102,.017,.034,silver);
  let last='',lastMap=-1,lastRoute;
  const cue=document.getElementById('windshield-next');
  function guidance(s){
    const next=nextCue(s.route,s.map.px,s.map.pz);
    cue.hidden=!next;
    if(!next)return;
    const label=(next.range?next.range+' · ':'')+next.label;
    if(cue.dataset.turn!==next.kind)cue.dataset.turn=next.kind;
    if(cue.lastElementChild.textContent!==label)cue.lastElementChild.textContent=label;
  }
  function instruments(s){
    const km=Math.round(Math.abs(s.speed)*3.6),gear=Math.abs(s.speed)<.3?'P':s.speed<0?'R':s.sport?'S':'D';
    const signal=Math.abs(s.steer)>.25&&Math.floor(s.time*2.9)%2===0?Math.sign(s.steer):0;
    const key=[km,gear,signal,s.braking,s.lamps,s.high,s.auto,s.id,s.paint,s.passenger,s.profile?.plate].join('.');
    if(last===key)return;
    last=key;const c=cluster.ctx;
    const accent=s.profile?.accent??(s.id==='truck'?'#ffca68':s.id==='hatch'?'#9ae298':s.id==='sport'?'#ff996d':s.id==='suv'?'#93ccff':'#6bf3d2');
    led.color.set(accent);trim.color.set(s.id==='sport'?0x9d3127:s.id==='suv'?0x475c69:0x976246);
    if(s.profile)trim.color.set(s.profile.trim);
    else if(s.passenger&&s.paint!=null)trim.color.set(s.paint).lerp(silver.color,.26);
    const grad=c.createLinearGradient(0,0,0,240);grad.addColorStop(0,'#142937');grad.addColorStop(1,'#061018');
    c.fillStyle=grad;c.fillRect(0,0,768,240);c.textAlign='center';c.textBaseline='middle';
    function text(x,y,size,label,color='#edf7fa'){
      c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.fillText(label,x,y);
    }
    function arc(x,r,start,end,color,width){
      c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,119,r,start,end);c.stroke();
    }
    for(const side of [-1,1]){
      const x=384+side*172,t=.74*Math.PI,v=side===-1?Math.min(1,km/200):Math.max(0,Math.min(1,s.speed/(200/3.6)));
      arc(x,89,t,t+1.52*Math.PI,'#364e5c',10);
      arc(x,89,t,t+1.52*Math.PI*v,accent,10);
      for(let i=0;i<=24;i++)arc(x,i%4?76:73,t+i*.06333*Math.PI,t+i*.06333*Math.PI+.018,i%4?'#72969f':'#f1fdff',i%4?6:14);
      const a=t+1.52*Math.PI*v;
      c.beginPath();c.moveTo(x+Math.cos(a)*55,119+Math.sin(a)*55);c.lineTo(x+Math.cos(a)*98,119+Math.sin(a)*98);c.strokeStyle='#ffa966';c.lineWidth=6;c.stroke();
    }
    text(212,112,64,gear,accent);
    if(s.profile){
      text(212,161,18,s.profile.drive+' · '+s.profile.axle,'#c4dbdd');
      text(384,207,21,s.profile.make+'  '+s.profile.code+'  /  '+(s.profile.service||s.profile.title||s.profile.scheme),accent);
    }
    text(384,96,km>=100?79:100,km);text(384,165,29,'km/h','#c1dce4');
    text(556,117,33,s.braking?'制动':s.auto?'自动':s.high?'远光':s.lamps?'近光':'行驶',s.braking?'#ff9371':accent);
    if(signal)text(384-signal*72,39,34,signal>0?'◀':'▶','#81ff9c');
    cluster.tex.needsUpdate=true;
  }
  function consoleMap(s){
    if(s.route?.title===lastRoute&&s.time>=lastMap&&s.time-lastMap<(s.route?.105:.23))return;
    lastRoute=s.route?.title;
    guidance(s);
    lastMap=s.time;
    const c=screen.ctx;c.fillStyle='#112530';c.fillRect(0,0,576,320);
    c.save();c.imageSmoothingQuality='high';c.beginPath();c.rect(10,62,556,248);c.clip();
    if(s.map&&!s.garage){
      const {image,x,z}=s.map;
      c.drawImage(image,x-66,z-30,132,60,10,62,556,248);
      c.fillStyle='#071e3477';c.fillRect(0,62,576,258);
      c.translate(288,186);
      if(s.route){
        const {points,at}=s.route,{px,pz,factor}=s.map;
        c.beginPath();c.moveTo(0,0);let X=0,Z=0,i=at;
        for(;i<points.length;i++){
          X=(points[i].x-px)*factor*556/132;Z=(points[i].z-pz)*factor*248/60;
          c.lineTo(X,Z);
          if(Math.abs(X)>310||Math.abs(Z)>150)break;
        }
        c.lineJoin='round';c.lineCap='round';c.strokeStyle='#071a29';c.lineWidth=26;c.stroke();
        c.strokeStyle='#ffce77';c.lineWidth=15;c.stroke();
        if(i===points.length){
          c.beginPath();c.arc(X,Z,15,0,Math.PI*2);c.fillStyle='#ff8163';c.fill();c.lineWidth=5;c.strokeStyle='#fff7da';c.stroke();
        }
        if(s.radio){
          c.fillStyle='#071e34e0';c.fillRect(-278,75,556,49);c.fillStyle='#ffda92';
          c.font='bold 27px sans-serif';c.fillText('♫  '+s.radio,-260,110,496);
        }
      }
      c.rotate(-s.yaw);
      c.beginPath();c.moveTo(0,28);c.lineTo(-19,-20);c.lineTo(0,-11);c.lineTo(19,-20);c.closePath();
      c.fillStyle='#75ffe0';c.fill();c.strokeStyle='#143934';c.lineWidth=4;c.stroke();
    }else{
      c.fillStyle='#96e3dd';c.font='bold 48px sans-serif';c.fillText('地下停车场',130,211);
    }
    c.restore();c.font='bold 34px sans-serif';c.fillStyle='#c9fff0';
    let name=s.route?s.route.title:s.radio?'♫  '+s.radio:s.passenger?(s.road||'乘客视角'):s.auto?'自动前往':'明珠 · '+(s.garage?'停车':'街区地图');
    if(c.measureText(name).width>419){
      while(name.length&&c.measureText(name+'…').width>419)name=name.slice(0,-1);
      name+='…';
    }
    c.fillText(name,20,44);
    c.fillStyle='#faf0df';c.fillText(s.clock,458,44);screen.tex.needsUpdate=true;
  }
  // One shared, throttled rear camera. The mirror and reversing panel read
  // the same texture. No synchronous GPU readback, no pass in exterior view.
  const rear=new T.PerspectiveCamera(57,2.15,.19,94);
  const casing=box(dash,.249,.284,-.772,.231,.085,.042,rubber);
  const mirror=put(dash,new T.PlaneGeometry(.219,.071),new T.MeshBasicMaterial({toneMapped:false}),.249,.284,-.746);
  const wipers=[-.38,.29].map(x=>{
    const arm=new T.Group();arm.position.set(x,-.211,-1.18);dash.add(arm);
    box(arm,.124,0,0,.26,.009,.014,edge);
    box(arm,.385,0,0,.426,.013,.015,rubber);
    return arm;
  });
  let target,lastView=-1,lastWorld,reverse=false;
  function rearView(renderer,s){
    const car=s.vehicle,show=!!car&&!s.passenger;
    const backing=show&&s.speed<-.12;
    mirror.visible=casing.visible=show;
    for(const w of wipers){
      w.visible=s.wet>.25&&!s.garage;
      w.rotation.z=.045+.68*(1-Math.cos(s.time*5));
    }
    if(show){
      if(!target){
        target=new T.RenderTarget(320,148);
        target.texture.repeat.x=-1;target.texture.offset.x=1;
        mirror.material.map=target.texture;mirror.material.needsUpdate=true;
      }
      if(lastWorld!==s.world||s.time<lastView||backing!==reverse||s.time-lastView>(backing?.10:s.low?.36:.18)){
        const yaw=s.yaw,off=backing?2.06:.88,fx=Math.sin(yaw),fz=Math.cos(yaw);
        const {x,y,z}=car.position;
        rear.position.set(x-fx*off,y+(backing?.84:1.29),z-fz*off);
        rear.lookAt(x-fx*12,y+(backing?-1.9:1.03),z-fz*12);
        const prev=renderer.getRenderTarget(),visible=car.visible,shadow=renderer.shadowMap.autoUpdate;
        try{
          car.visible=false;renderer.shadowMap.autoUpdate=false;
          renderer.setRenderTarget(target);renderer.render(s.world,rear);
        }finally{
          renderer.setRenderTarget(prev);car.visible=visible;renderer.shadowMap.autoUpdate=shadow;
        }
        lastWorld=s.world;lastView=s.time;
      }
    }
    if(backing!==reverse){
      screen.mesh.material.map=backing?target.texture:screen.tex;
      screen.mesh.material.needsUpdate=true;reverse=backing;lastMap=-1;
    }
  }
  function draw(renderer,aspect,s){
    const profile=s.passenger?(fittings[s.id]??fittings.sedan):null;
    for(const value of Object.values(fittings))value.group.visible=profile===value;
    const fov=profile?.fov??60;
    if(camera.aspect!==aspect||camera.fov!==fov){camera.aspect=aspect;camera.fov=fov;camera.updateProjectionMatrix();}
    hide.color.set(profile?.colour??(s.id==='sport'?0x312026:s.id==='suv'?0x253339:0x242931));
    dash.scale.set(profile===fittings.truck?1.21:1,profile===fittings.hatch?.91:1,1);
    // A portrait screen needs a slightly longer eye-to-wheel distance.
    const narrow=Math.min(1,Math.max(0,(1-aspect)/.5));
    camera.position.z=narrow*.19+(profile?.z??0);
    camera.position.x=profile?.x??0;
    interior.visible=Math.abs(s.look)>.24||Math.abs(s.pitch)>.16||aspect>2;
    camera.rotation.order='YXZ';camera.rotation.y=s.look;camera.rotation.x=s.pitch;
    rotor.rotation.z=s.steer*1.44;
    fill.intensity=s.lamps?1.25:2.35;sun.intensity=s.lamps?.6:1.65;
    rearView(renderer,s);instruments(s);if(!reverse)consoleMap(s);else cue.hidden=true;
    const previous=renderer.autoClear;
    try{renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);}
    finally{renderer.autoClear=previous;}
  }
  return {draw,rotor,get rear(){return {reverse,views:lastView,wipers:wipers[0].visible};},get reading(){return last;}};
}
