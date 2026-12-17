const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const damp=(value,target,speed,dt)=>value+(target-value)*(1-Math.exp(-speed*dt));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

export const knots=metres=>Math.round(metres*1.94384);
export const feet=metres=>Math.round(metres*3.28084);
export const takeoffSpeed=65;

export const thresholdExtension=100,runwayHalfWidth=30;
export function extendedRunway(points){return [flightRunway(points).at(-thresholdExtension),points[1]];}
export function flightRunway([a,b]){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),s=dx/length,c=dz/length;
  return {length,yaw:Math.atan2(s,c),
    at:(along,side=0)=>[a[0]+s*along+c*side,a[1]+c*along-s*side],
    locate:(x,z)=>[(x-a[0])*s+(z-a[1])*c,(x-a[0])*c-(z-a[1])*s]};
}

export function flightControls(keys) {
  return {
    throttle:+keys.has('KeyW')-keys.has('KeyS'),pitch:+keys.has('ArrowDown')-keys.has('ArrowUp'),
    bank:+keys.has('KeyA')-keys.has('KeyD'),rudder:+keys.has('KeyQ')-keys.has('KeyE'),brake:keys.has('Space'),
  };
}

export function airportFlight(runway,end=14,passenger=false,surface=()=>0){
  const direction=end===32?-1:1,start=direction===1?67:runway.length-67;
  const heading=wrap(runway.yaw+(direction===1?0:Math.PI)),[x,z]=runway.at(start);
  const circuit=[
    runway.at(direction===1?runway.length-415:415,0),
    runway.at(direction===1?runway.length-440:440,-direction*625),
    runway.at(direction===1?480:runway.length-480,-direction*625),
    runway.at(direction===1?390:runway.length-390,0),
  ];
  const initial={x,z,heading,end,remaining:runway.length-67,speed:0,pitch:0,bank:0,altitude:0,climb:0,thrust:0,power:0,
    stickX:0,stickY:0,pedal:0,footBrake:false,clearance:0,stall:false,rotationSpeed:takeoffSpeed,gear:true,gearTravel:1,flap:1,brake:!passenger,ground:true,state:'停机刹车',lastLanding:null,seconds:0};
  const p={...initial};
  let returning=false,orbit=0;
  function reset(){Object.assign(p,initial);returning=false;orbit=0;}
  function toggle(code){
    if(p.lastLanding?.hard&&code!=='reset')return;
    if(code==='gear'&&!p.ground)p.gear=!p.gear;
    if(code==='flap')p.flap=(p.flap+1)%3;
    if(code==='brake'&&p.ground)p.brake=!p.brake;
    if(code==='reset')reset();
  }
  function step(dt,control={}){
    dt=clamp(dt,0,.064);
    if(passenger||p.lastLanding?.hard)control={};
    p.stickX=damp(p.stickX,clamp(control.bank??0,-1,1),13,dt);
    p.stickY=damp(p.stickY,clamp(control.pitch??0,-1,1),13,dt);
    p.pedal=damp(p.pedal,clamp(control.rudder??0,-1,1),13,dt);
    p.footBrake=!!control.brake&&p.ground;
    p.seconds+=dt;
    p.gearTravel=damp(p.gearTravel,p.gear?1:0,1.18,dt);
    if(p.lastLanding?.hard){p.state=p.lastLanding.note;p.speed=damp(p.speed,0,3.1,dt);return;}
    const [along,lateral]=runway.locate(p.x,p.z),onRunway=along>=0&&along<runway.length&&Math.abs(lateral)<runwayHalfWidth;
    const corner=runway.at(runway.length*.49,-direction*410);
    const far=Math.hypot(p.x-corner[0],p.z-corner[1]);
    if(passenger&&!p.ground&&far>1750)returning=true;
    if(far<1290||p.ground)returning=false;
    if(passenger&&!p.ground&&p.altitude>29){p.gear=false;p.flap=p.altitude<65?1:0;}
    // Advancing the throttles from idle releases the initial parking brake.
    if(p.ground&&control.throttle>0&&p.thrust===0)p.brake=false;
    p.thrust=passenger?(p.ground?1:clamp(.43+(74-p.speed)*.031,.24,.94)):clamp(p.thrust+(control.throttle??0)*dt*.50,0,1);
    p.power=damp(p.power,p.thrust,1.22,dt);
    const rollCommand=clamp(control.bank??0,-1,1);
    let pitchCommand=clamp(control.pitch??0,-1,1)*.223;

    // With gear down at approach speed, allow a shallower final descent
    // using digital controls, without overriding the pilot's steering.
    if(!p.ground&&p.gear&&p.speed<85&&p.clearance<65&&pitchCommand<0)pitchCommand*=.30;
    let bankCommand=rollCommand*.716;
    if(passenger){
      const target=circuit[orbit];
      if(Math.hypot(p.x-target[0],p.z-target[1])<310)orbit=(orbit+1)%circuit.length;
      const [X,Z]=circuit[orbit];
      pitchCommand=p.speed<takeoffSpeed?0:clamp((141-p.altitude)*.0012,-.058,.171);
      bankCommand=p.ground?0:clamp(wrap(Math.atan2(X-p.x,Z-p.z)-p.heading)*.72,-.47,.47);
    }
    if(returning){
      const turn=wrap(Math.atan2(corner[0]-p.x,corner[1]-p.z)-p.heading);
      bankCommand=clamp(turn*.72,-.57,.57);
      pitchCommand=clamp((150-p.altitude)*.001,-.06,.12);
    }
    p.bank=damp(p.bank,p.ground?0:bankCommand,2.04,dt);
    const rolling=p.ground?onRunway?.21:.69:0;
    const drag=.000228*p.speed*p.speed+p.gearTravel*.125+p.flap*.125;
    const inAir=p.ground?0:9.81*p.climb/Math.max(35,p.speed)+.93*Math.sin(p.bank)**2;
    const braking=(p.brake||control.brake)&&p.ground;
    const accel=p.power*3.54-drag-rolling-inAir-(braking?5.45:0);
    p.speed=clamp(p.speed+accel*dt,0,128);
    const rotationSpeed=p.rotationSpeed=takeoffSpeed-(p.flap-1)*3.25;
    const groundPitch=clamp(pitchCommand,-.011,p.speed>=rotationSpeed?.21:.014);
    p.pitch=damp(p.pitch,p.ground?groundPitch:pitchCommand,2.1,dt);
    const turn=p.ground?(control.rudder??0)*clamp(p.speed*.020,.0,.47):
      Math.tan(p.bank)*9.81/Math.max(42,p.speed)+(control.rudder??0)*.033;
    p.heading=wrap(p.heading+turn*dt);
    const motion=Math.cos(p.pitch)*p.speed*dt;
    p.x+=Math.sin(p.heading)*motion;
    p.z+=Math.cos(p.heading)*motion;
    const [position,cross]=runway.locate(p.x,p.z);
    const paved=position>=0&&position<=runway.length&&Math.abs(cross)<runwayHalfWidth;
    p.remaining=clamp(Math.cos(p.heading-runway.yaw)>0?runway.length-position:position,0,runway.length);
    // Auto-trim at cruise. Banking increases the stall speed, and a climb
    // spends kinetic energy instead of adding speed at a fixed rate.
    const stallSpeed=(rotationSpeed-13)/Math.sqrt(Math.cos(p.bank));
    const deficit=Math.max(0,stallSpeed+5-p.speed);
    const targetClimb=p.speed*Math.sin(p.pitch)*.93-3.8*(1-Math.cos(p.bank))-Math.min(30,deficit*.83);
    const terrain=surface(p.x,p.z);
    if(p.ground)p.altitude=terrain;
    p.stall=!p.ground&&p.speed<stallSpeed;
    if(p.ground&&paved&&p.pitch>.056&&p.speed>=rotationSpeed){p.ground=false;p.altitude+=.025;p.lastLanding=null;}
    if(!p.ground){
      p.climb=damp(p.climb,targetClimb,1.45,dt);
      p.altitude+=p.climb*dt;
      if(p.altitude<=terrain){
        const hard=!paved||p.climb< -6.5||p.gearTravel<.90||Math.abs(p.bank)>.24||Math.abs(p.pitch)>.165;
        p.lastLanding={hard,paved,sink:-p.climb,note:!paved?'场外接地 · 请重置':hard?'着陆过重 · 请重置':'跑道着陆 · 收油减速'};
        p.altitude=terrain;p.climb=0;p.ground=true;p.stall=false;
        if(!hard)p.gear=true;
        if(hard){p.thrust=0;p.power=0;p.brake=true;}
      }
    }
    p.clearance=p.altitude-terrain;
    if(p.ground&&(!paved&&p.speed>5||terrain>4)&&!p.lastLanding?.hard){
      p.lastLanding={hard:true,paved:false,note:'偏离跑道 · 请重置'};
      p.thrust=p.power=0;p.brake=true;
    }
    p.state=p.lastLanding?.hard?p.lastLanding.note:returning?'训练空域返场':
      p.ground?braking?'刹车':p.lastLanding?p.lastLanding.note:p.speed>rotationSpeed?'可抬轮':p.speed>3?'跑道滑行':'待飞':
      p.stall?'失速 · 放平机头加油':p.clearance<45&&p.climb< -3?'注意高度':p.climb>1.8?'爬升':p.climb< -1.8?'下降':'空中';
  }
  return {p,step,toggle,reset,passenger,runway};
}
