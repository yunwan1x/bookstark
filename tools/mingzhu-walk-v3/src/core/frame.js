function q9(e){
  if(!v9?.active){
    if(__mzMallEscalatorNote)__mzShowMallEscalatorHint();
    // Keep the local label across frames; clear it on the first street frame.
    if(!(C9&&S9?.visit?.kind==='timesStreetSample'))__mzMallWayfinding();
  }
  __mzRadio?.update(h9&&(__mzGarageActive?__mzGarage.pose().driving:d9&&!C9&&!__mzBike?.riding));
  if(__mzLook.marketFrame(Math.min(.05,Math.max(0,(e-vxt)/1e3)))){vxt=e;requestAnimationFrame(q9);return;}
  if(H('metro-board').open||H('view-guide').open||__mzLook.planOpen||__mzDriveMap?.open||document.querySelector("#home-tv[open]")){vxt=e;requestAnimationFrame(q9);return;}
  renderScale.frame(e,x7&&!__mzPhotoRender&&!__mzEconomy,document.hidden);
  let t=Math.min(.05,(e-vxt)/1e3),n=e/1e3;
  __mzU.time.value=n;__mzSyncCamBtn();__mzLook.frame(t);
  vxt=e;
  __mzStations?.controls?.update(!!__mzLiftRide);
  if(__mzLiftRide&&__mzLiftFrame(e,t)){
    if(__mzLiftRide.arrival){
      if(E9?.active)E9.frame(v7,_7.aspect,new Set(),0,p9);
      else v7.render(U,_7);
    }
    requestAnimationFrame(q9);return;
  }
  __mzMedia.art.clock.value=n;__mzClockTick(n);
  if(__mzLeg)__mzLegFrame(t);
  const streetPlayer=__mzDispatchPlayer();
  const travel=__mzAutoFrame(streetPlayer,t);
  __mzRoadside.update(t,streetPlayer,__mzGame.weatherCfg.lamps);__mzJobAction=__mzDispatch.tick(streetPlayer);
  const hiddenStreet=f9||C9||E9?.active||v9?.active||_9?.active||__mzGarageActive;
  if(hiddenStreet){__mzWalkLinks?.footfall?.clearLocalGarden();if(__mzQingyuan.race.active)__mzQingyuan.race.reset();if(__mzNanyan.football.state)__mzNanyan.football.reset();}__mzBus.step(t,n,o9,s9,hiddenStreet);
  const railEye=C9?S9?.railEye:null;
  const trafficObserver=railEye?{...railEye,y:railEye.y+coachFloor,heading:railEye.yaw,driving:false,radius:.0,aboardTaxi:true,speed:0}:
    {x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,driving:d9,radius:.40,aboardTaxi:__mzTaxi.aboard||!!__mzHitch,speed:Math.abs(u9),reversing:u9<0||u9===0&&m9.axis("KeyW","KeyS",m9.forward,"ArrowUp","ArrowDown")<0};
  if(d9)Object.assign(trafficObserver,__mzBusDriver.active?{halfWidth:__mzBus.lines[0].bus.halfWidth,halfLength:__mzBus.lines[0].bus.halfLength}:Cy);
  const trafficObstacles=[...__mzBus.lines.map(line=>line.bus),__mzTaxi.body,...__mzRoadside.bodies,...z9.wasNear.map(actor=>actor.position)].filter(Boolean);
  if(__mzPersonalCar)trafficObstacles.push(__mzPersonalCar.pose);
  for(const car of __mzParkedStreetCars.values())trafficObstacles.push(car.pose);
  impacts.frame(t,trafficObserver,__mzShiftValid);
  impacts.reset('pose');
  __mzTraffic.update(t,n,trafficObserver,__mzBus.bus,hiddenStreet&&!railEye,__mzGame.weatherCfg.lamps,x7,day.minute,
    trafficObstacles,atmosphere.wet.value);
  __mzTaxi.update(t,__mzTaxiPlayer(),__mzGame.weatherCfg.lamps,__mzFirstPerson);
  if(__mzTaxi.aboard){const cab=__mzTaxi.body;o9=cab.x;s9=cab.z;c9=cab.heading;a9=cab.y-K(o9,s9);u9=0;}
  __mzBus.alightIfRequested(__mzBusAutoExit,__mzGame.showToast);if(__mzGarageActive||C9||E9?.active||_9?.active||v9?.active)__mzAudio.streetSound(null);if(__mzGarageActive){__mzGarageFrame(t,n);requestAnimationFrame(q9);return;}
  if(C9&&__mzStreetPass?.active)__mzStreetPass.release();
  if(C9&&(S9===__mzOlympicRoom||S9?.visit)){
    S9.frame(v7,_7.aspect,m9,t,n,__mzGame.showToast);
    if(S9.visit?.kind==='timesStreetSample')__mzMallWayfinding(S9.locationLabel);
    else if(S9.position)__mzGame.updateCompass(S9.compassYaw??S9.position[2]);
    H('mode').textContent=S9.mode??S9.visit?.name??'奥体中心体育馆';H('ride').textContent=S9.prompt?S9.prompt+' F':'步行参观';__mzTouchAndJournalInside(n);
    if(S9.detail)H('status').textContent=S9.detail;
    if(e-G9>=80){G9=e;S9.drawMap(k9);}
    const room=S9.soundRoom??(S9.visit?.kind==='museum'?'museum':S9.visit?.key==='visit-swanTheatre'?'theatre':S9.visit?.key==='visit-swanTV'?'studio':'hall');
    __mzAudio.update({dt:t,time:n,driving:false,speed:0,paused:true,room,flight:S9.flightSound,transit:S9.transitSound});requestAnimationFrame(q9);return;
  }
  if(C9&&S9){
    __mzTouchAndJournalInside(n),S9.frame(v7,_7.aspect,m9,t,n,p9),H(`mode`).textContent!==`室内运动场预览`&&(H(`mode`).textContent=`室内运动场预览`),H(`ride`).textContent!==`返回原位置 F`&&(H(`ride`).textContent=`返回原位置 F`),e-G9>=80&&(G9=e,S9.drawMap(k9)),__mzAudio.update({dt:t,time:n,driving:!1,speed:0,paused:!0,room:C9?'hall':E9?.active?'station':'indoor'}),requestAnimationFrame(q9);
    return
  }
  if(v9?.active){
    let{mode:n,button:r,exit:i,escalatorHud,mallExitDoor,mallLiftFloor}=v9.frame(v7,_7.aspect,m9,t,p9);
    if(__mzGarageSite&&v9.garageLift){r='乘客梯返回 '+__mzGarage.pose().ticket.id+' F';escalatorHud=mallLiftFloor=void 0;}
    // A visit entered from the garage may return to parking with the same input.
    __mzTouchAndJournalInside(e/1000,i?void 0:escalatorHud,r,i||__mzGarageSite?0:mallExitDoor,i?void 0:mallLiftFloor);
    __mzMallWayfinding(i?void 0:v9.locationLabel);
    if(i)x9(i);
    else{
      H(`mode`).textContent!==n&&(H(`mode`).textContent=n),H(`ride`).textContent!==r&&(H(`ride`).textContent=r);
      let t=v9.elevatorFloor;
      if(y9.hidden!==(t===void 0)&&(y9.hidden=t===void 0),t!==void 0&&y9.dataset.floor!==String(t)){
        y9.dataset.floor=String(t);
        for(let e of y9.options)e.disabled=e.value===``||Number(e.value)===t
      }
      e-G9>=80&&(G9=e,v9.drawMap(k9))
    }
    __mzAudio.update({dt:t,time:n,driving:!1,speed:0,paused:!0,room:C9?'hall':E9?.active?'station':'indoor'});
    requestAnimationFrame(q9);
    return
  }
  if(_9?.active){
    __mzTouchAndJournalInside(e/1000);
    let{mode:n,button:r,exit:i}=_9.frame(v7,_7.aspect,m9,t);if(__mzGarageSite&&_9.garageLift)r='乘客梯返回 '+__mzGarage.pose().ticket.id+' F';
    i?T9(!0):(H(`mode`).textContent!==n&&(H(`mode`).textContent=n),H(`ride`).textContent!==r&&(H(`ride`).textContent=r),e-G9>=80&&(G9=e,_9.drawMap(k9))),__mzAudio.update({dt:t,time:n,driving:!1,speed:0,paused:!0,room:C9?'hall':E9?.active?'station':'indoor'}),requestAnimationFrame(q9);
    return
  }
  if(E9?.active){
    let{mode:n,status:r,button:i}=E9.frame(v7,_7.aspect,m9,t,p9);
    if(E9.atLift){
      const door=__mzStations.byKey.get(E9.atLift);
      i='出站 · '+door.label+' '+(E9.station.viaLift?'直梯':'扶梯')+' F';r='向前去站台 · 回到这里可出站';
    }else if(i==='返回地面 F'&&E9.station.exitApproach){
      const door=__mzStations.byKey.get(E9.station.exitApproach);
      if(door){i='从 '+door.label+' 口出站 F';r=E9.station.name+' · '+door.label+' 口 · 返回地面';}
    }
    H(`mode`).textContent!==n&&(H(`mode`).textContent=n),H(`status`).textContent!==r&&(H(`status`).textContent=r),H(`ride`).textContent!==i&&(H(`ride`).textContent=i),__mzTouchAndJournalInside(e/1000),__mzJourney.update(),e-G9>=80&&(G9=e,E9.drawMap(k9)),__mzAudio.update({transit:E9.trip.sound,dt:t,time:e/1000,driving:!1,speed:0,paused:!0,room:C9?'hall':E9?.active?'station':'indoor'}),requestAnimationFrame(q9);
    return
  }
  __mzSurvey.update(o9,s9,c9,u9,f9,__mzEconomy&&!__mzPhotoRender);
  let r=Ubt(),i=Wbt()?`进七楼影城 F`:r?`进正大广场 · ${['一','二','三'][r.number-1]}号门（${W5[0]}） F`:Jbt()?`进山姆 F`:Xbt()?`进地铁 F`:`上车 / 下车 F`;
  Bbt(n),(Math.hypot(o9-143,s9+293)<(x7?520:820)||f9)&&Ibt(n,p9);
  if(!__mzTaxi.aboard&&!__mzBus.aboard&&!__mzHitch&&!Number.isNaN(__mzPrevC9)&&Math.abs(__mzWrap(c9-__mzPrevC9))>1e-4){
    let synced=__mzWrap(c9+l9);
    c9=__mzWrap(c9),__mzWalkYaw=synced,__mzCamYaw=synced;
  }
  let a=c9,shiftOn=m9.has(`ShiftLeft`)||m9.has(`ShiftRight`),o=m9.axis('KeyW','KeyS',m9.forward,'ArrowUp','ArrowDown');
  let s=d9&&m9.has(`Space`),steerIn=0,vx=0,vz=0,c=o9,l=s9,moveMag=0,braking=!1;
  const busDriving=__mzBusDriver.active,carDriving=d9&&!busDriving;
  let preset=busDriving?busPreset:__mzGame?.preset;
  if(busDriving&&__mzBusDriver.locked){o=0;u9=0;s=true;}
  if(!carDriving)__mzChassis.reset();
  else if(travel)__mzChassis.advance(__mzGroundUnderCar(o9,s9,c9,a9),o9,s9,travel.speed,0,atmosphere.wet.value,t,false);
  if(travel){
    braking=travel.speed<u9-.1;u9=travel.speed;moveMag=u9;
    c9=travel.heading;steerIn=travel.steer;
    __mzSteer=It.damp(__mzSteer,steerIn,9,t);
    vx=Math.sin(c9)*u9;vz=Math.cos(c9)*u9;
    c=o9+vx*t;l=s9+vz*t;
    // Keep the viewing offset relative to the route through every turn.
    if(!d9&&!__mzBike.riding)__mzWalkYaw=__mzWrap(c9+l9);
  }else if(__mzTaxi.aboard||__mzHitch){u9=0;__mzSteer=0;}else if(__mzBike.riding){
    steerIn=m9.axis('KeyA','KeyD',m9.left,'ArrowLeft','ArrowRight');
    __mzSteer=It.damp(__mzSteer,steerIn,10,t);
    u9=cycleSpeed(u9,o,m9.has('Space'),__mzBike.electric,shiftOn,t);
    c9=__mzWrap(c9+It.clamp(u9*Math.tan(__mzSteer*.31)/1.10,-1.88,1.88)*t);
    vx=Math.sin(c9)*u9;vz=Math.cos(c9)*u9;
    c=o9+vx*t;l=s9+vz*t;moveMag=Math.abs(u9);
    if(__mzDragTimer>0)__mzDragTimer=Math.max(0,__mzDragTimer-t);
    else if(__mzLook.follow&&moveMag>.5){l9=It.damp(l9,0,3.3,t);Q=It.damp(Q,.035,1.8,t);}
  }else if(d9){
    steerIn=m9.axis('KeyA','KeyD',m9.left,'ArrowLeft','ArrowRight');
    __mzSteer=It.damp(__mzSteer,steerIn,steerIn?9.5:13,t);
    let maxFwd=shiftOn?(preset?.maxSport??26):(preset?.maxFwd??20),maxRev=-(preset?.maxRev??8),wb=preset?.wheelbase??2.7;
    let reversingThrottle=o!==0&&u9!==0&&Math.sign(o)!==Math.sign(u9)&&Math.abs(u9)>.4;
    braking=s||reversingThrottle;
    let targetV=s?0:reversingThrottle?0:o>0?o*(busDriving?maxFwd:200/3.6):o<0?o*-maxRev:0;
    let accelLambda=s?9.5:reversingThrottle?8.2:o!==0?(busDriving?1.9:3.6):(busDriving?1.35:1.9);
    if(!busDriving&&o>0&&!braking){
      const grip=propulsion(F9.userData.profile,u9,atmosphere.wet.value);
      const accel=grip*(shiftOn?9.8:7.4)*(maxFwd/(shiftOn?26:20))*__mzDispatch.performance;
      u9=Math.min(targetV>u9?targetV:It.damp(u9,targetV,2.6,t),u9+t*accel*(1-.38*Math.max(0,u9)/(200/3.6)));
    }else u9=It.damp(u9,targetV,accelLambda*(busDriving?1:(1-.26*atmosphere.wet.value)*(o===0&&!braking?(F9.userData.profile?.regen??1):1)),t);
    if(!busDriving&&Math.abs(u9)>.5&&!braking)u9=It.clamp(u9+9.81*Math.sin(F9.rotation.x)*t,-12,200/3.6);
    if(Math.abs(u9)<.04&&o===0)u9=0;
    let absV=Math.abs(u9);
    let maxSteerRad=It.lerp(.56,.22,It.clamp((absV-2.5)/20,0,1));
    let yawRate=absV>.12?It.clamp(u9*Math.tan(__mzSteer*maxSteerRad)/wb,-2.25,2.25):0;
    if(!busDriving&&absV>10){
      const traction=(15-4*atmosphere.wet.value)/absV;
      yawRate=It.clamp(yawRate,-traction,traction);
    }
    if(carDriving){
      const response=__mzChassis.advance(__mzGroundUnderCar(o9,s9,c9,a9),o9,s9,u9,yawRate,atmosphere.wet.value,t,!__mzAuto?.active);
      u9=response.velocity;yawRate=response.yaw;absV=Math.abs(u9);
    }
    c9=__mzWrap(c9+yawRate*t);
    const courseYaw=c9+(carDriving?__mzChassis.slip:0);
    vx=Math.sin(courseYaw)*u9;vz=Math.cos(courseYaw)*u9;
    c=o9+vx*t;l=s9+vz*t;
    moveMag=absV;
    if(__mzDragTimer>0)__mzDragTimer=Math.max(0,__mzDragTimer-t);
    else if(__mzLook.follow&&absV>.5){
      l9=It.damp(l9,0,3.4,t);
      Q=It.damp(Q,busDriving?-.115:.03,1.8,t);
    }
  }else{
    let strafe=m9.axis('KeyA','KeyD',m9.left);
    let inLen=Math.hypot(o,strafe),targetSpd=inLen>0?Math.min(1,inLen)*(shiftOn?6.15:2.52)*__mzFootPace(o9,s9):0;
    u9=It.damp(u9,targetSpd,inLen>0?12:14,t);
    if(u9<.03&&inLen===0)u9=0;
    let viewC=__mzWalkYaw;
    if(!inLen&&!__mzLook.free&&!__mzBus.aboard&&!__mzBench){
      const delta=__mzWrap(viewC-c9);
      if(Math.abs(delta)>Math.PI/2)__mzTurning=true;
      if(__mzTurning){
        c9=__mzDampAngle(c9,viewC,8,t);l9=__mzWrap(viewC-c9);
        if(Math.abs(l9)<.02)__mzTurning=false;
      }
    }else __mzTurning=false;
    __mzCamYaw=viewC;
    if(inLen>0){
      let fn=o/inLen,sn=strafe/inLen;
      let fx=Math.sin(viewC),fz=Math.cos(viewC);
      let lx=Math.cos(viewC),lz=-Math.sin(viewC);
      let dx=fx*fn+lx*sn,dz=fz*fn+lz*sn;
      __mzMoveVx=dx,__mzMoveVz=dz;
      let moveHeading=Math.atan2(dx,dz);
      c9=Math.abs(__mzWrap(moveHeading-c9))<.05?moveHeading:__mzDampAngle(c9,moveHeading,28,t);
      l9=__mzWrap(viewC-c9);
      vx=dx*u9;vz=dz*u9;
    }else{
      vx=__mzMoveVx*u9;vz=__mzMoveVz*u9;
    }
    c=o9+vx*t;l=s9+vz*t;
    moveMag=Math.abs(u9);
  }
  if(!travel&&r&&!busDriving&&!__mzBike.riding&&moveMag>.15){
    let[,e]=r.local(o9,s9),[t,n]=r.local(c,l),i=r.number===1?.85:1.3;
    if(Math.abs(t)<2.55&&e>i&&n<=i){b9(0,!1,r.number),requestAnimationFrame(q9);return}
  }
  let u=e9.samsEntry;
  if(!travel&&u&&!d9&&!__mzBike.riding&&!f9&&Math.abs(a9)<.5&&Math.abs(c-u[0]+1.2)<2.19&&s9>Q5.z+.51&&l<=Q5.z+.51&&l<s9){
    Ybt(),requestAnimationFrame(q9);return
  }
  let prevState=busDriving?__mzBusBody(o9,s9,a9,a):{x:o9,y:K(o9,s9)+a9,z:s9,heading:a,...Cy};
  const fromX=o9,fromZ=s9;
  let nextD=__mzCheckDriveStep(c,l,c9,prevState,carDriving&&!__mzAuto?.active&&Math.abs(u9)>.14);
  if(nextD!==null){
    o9=c,s9=l,a9=nextD;
  }else{
    const impactSpeed=Math.abs(u9);if(carDriving&&!__mzAuto?.active)impacts.feedback(impactSpeed,__mzAudio);let slid=!1;
    let tryHeadings=(d9||__mzBike.riding)&&c9!==a?[c9,a]:[c9];
    for(let hTry of tryHeadings){
      let dX=__mzCheckDriveStep(c,s9,hTry,prevState);
      if(dX!==null&&Math.abs(c-o9)>1e-7){o9=c,a9=dX,c9=hTry,u9*=d9?.72:.88,slid=!0;break}
      let dZ=__mzCheckDriveStep(o9,l,hTry,prevState);
      if(dZ!==null&&Math.abs(l-s9)>1e-7){s9=l,a9=dZ,c9=hTry,u9*=d9?.72:.88,slid=!0;break}
    }
    if(!slid){
      if(d9||__mzBike.riding)c9=a;
      u9=0;
      !__mzStreetBounds(c,l,V9.radius)&&(H(`status`).textContent=`已到街区边界，请转向返回`);
    }
    if(busDriving)__mzBusDriver.impact(impactSpeed-Math.abs(u9));else if(d9)__mzDispatch.impact(impactSpeed-Math.abs(u9),n);
  }
  __mzBlockedHint(c,l,c9,!__mzHitch&&!!o&&nextD===null&&Math.hypot(o9-fromX,s9-fromZ)<.002,n);
  if(!travel&&moveMag>.1&&__mzWalkIn(fromX,fromZ)){requestAnimationFrame(q9);return;}
  if(F9.userData.wearUniform)F9.userData.wearUniform.value=(__mzDispatch?.state?.wear??0)*.01;
  __mzActualSpeed=carDriving&&t>0?(u9<0?-1:1)*Math.hypot(o9-fromX,s9-fromZ)/t:u9;
  if(carDriving){
    __mzChassis.travel(Math.abs(__mzActualSpeed)*t,t);
    F9.userData.roll(__mzActualSpeed*t);
  }
  let h=F9.userData.lastLampSpeed??0,g=d9?Math.abs(u9):0,_=carDriving?steerIn:0,v=(h-(carDriving?g:0))/Math.max(t,.008);
  let lampsOn=Boolean(__mzGame?.weatherCfg?.lamps??p9);
  F9.userData.roadLamps(n,lampsOn||!!__mzRadio?.high,carDriving&&(braking||v>2.4),_,!0);
  let y=carDriving?It.clamp(v*.005,-.018,.024):0;
  const carX=carDriving?o9:F9.position.x,carZ=carDriving?s9:F9.position.z,slopeHeading=carDriving?c9:F9.rotation.y;
  const ax=Math.sin(slopeHeading)*1.4,az=Math.cos(slopeHeading)*1.4;
  const gradePitch=Math.atan2(runyuanRise(carX-ax,carZ-az)-runyuanRise(carX+ax,carZ+az),2.8);
  F9.rotation.order='YXZ';
  F9.rotation.x=It.damp(F9.rotation.x,y+gradePitch+__mzChassis.pitch,7,t);
  F9.rotation.z=It.damp(F9.rotation.z,carDriving?-__mzSteer*Math.min(g,18)*.0032+__mzChassis.roll:0,8,t);
  F9.userData.lastLampSpeed=carDriving?g:0,F9.userData.lowBeam(carDriving&&(lampsOn||!!__mzRadio?.high)&&!f9),F9.userData.steer(carDriving?__mzSteer*.42:0,t);
  let b=__mzStreetFirst();
  P9.visible=!d9&&!__mzBike.riding&&(!b||f9);
  let x=busDriving?null:d9?F9:P9;
  if(x){x.position.set(o9,.1,s9);x.rotation.y=c9;}
  Cxt(rxt,n*.24,135,-192.2,6.5),Cxt(I9,n*.24+.7,162.4,-169.6,5.5);
  ixt.forEach((e,t)=>{
    e.position.set(t<3?140+t*12+Math.sin(n*.17+t)*4:78+t*14+Math.sin(n*.17+t)*6,.16,t<3?-196-t*1.4:-212+t%3*1.5);
    let[r,i]=qz(e.position.x,e.position.z);
    e.position.set(r,K(r,i)+.105,i),e.userData.face(_7,Kz+(Math.cos(n*.17+t)>0?Math.PI/2:-Math.PI/2),n+t,!0)
  });
  t9.move(n);
  if(n-bxt>=.4){
    bxt=n;
    let e=(w9===`jinzhaiRail`||w9===`huainingRail`||w9===`railFlyover`)&&Math.hypot(o9-e9[w9][0],s9-e9[w9][1])<130?t9.nextPassing(o9,s9):void 0;
    H(`railStatus`).textContent=e?`下班高铁 · ${e.direction} ${e.livery} · ${Math.ceil(e.seconds)} 秒`:``
  }
  Vbt?.(n,o9,s9,x7&&!f9);
  let S=busDriving?__mzBusBody(o9,s9,a9,c9):d9?{x:o9,y:K(o9,s9)+a9,z:s9,heading:c9,...Cy}:{x:F9.position.x,y:F9.position.y,z:F9.position.z,heading:F9.rotation.y,...Cy};
  impacts.reset('position');__mzRouteTraffic();z9.update(n,t,o9,s9,f9?460:x7?190:300,S,d9||__mzTaxi.aboard||__mzHitch?void 0:{x:o9,y:K(o9,s9)+a9,z:s9,radius:V9.radius});
  for(const actor of z9.wasNear)impacts.vehicle(actor,'position');
  let carDetailLimit=x7?130*130:220*220;
  for(let{vehicle:e,actor:r}of dxt){
    const driver=r;let i=r.position;
    if(e.visible=!!i,!i){e.userData.lastLampSpeed=void 0;continue}
    let a=(i.x-o9)**2+(i.z-s9)**2,o=a<carDetailLimit&&e.userData.detail(a,f9),s=e.userData.lastLampSpeed??i.speed,c=e.userData.lastLampHeading??i.heading;
    if(e.userData.lastLampSpeed=i.speed,e.userData.lastLampHeading=i.heading,o){
      let r=Math.atan2(Math.sin(i.heading-c),Math.cos(i.heading-c))/Math.max(t,.008),a=(s-i.speed)/Math.max(t,.008);
      e.userData.roadLamps(n,lampsOn,i.braking||i.speed<.13||a>1.7,routeTurn(i.heading,driver.sample(driver.clock+1.28).heading)||(Math.abs(r)>.24?Math.sign(r):0),!0),e.rotation.x=It.damp(e.rotation.x,It.clamp(a*.004,-.014,.017),6,t),e.userData.steer?.(It.clamp(r*.22,-.3,.3),t),e.userData.roll(t*i.speed),e.userData.openDoors?.(i.speed<.15?i.busDoorOpen??0:0)
    }else e.userData.roadLamps(n,lampsOn,!1,0,!1);
    e.rotation.y=i.heading,e.position.set(i.x,i.y,i.z);
    if(e.userData.articulate){
      e.rotation.x=0;e.userData.articulate(i);
      if(i.trailer)i.trailer.speed=i.speed;
    }
  }
  __mzDrawNearbyCars(t,n,lampsOn);__mzFollowNPC();
  Bs.value=n,K7&&(K7.uniforms.waveTime.value=n,K7.uniforms.evening.value=+p9);
  if(__mzBus.aboard){o9=__mzBus.bus.x;s9=__mzBus.bus.z;a9=__mzBus.bus.y-K(o9,s9);c9=__mzBus.bus.heading;u9=0;}
  if(__mzBench){[o9,s9]=__mzBench;u9=0;}let E=K(o9,s9)+a9;
  __mzPrevC9=c9;
  let desiredYaw=__mzTaxi.aboard?__mzTaxi.body.heading+__mzWalkYaw-__mzTaxiLook:__mzBus.aboard?__mzBus.bus.heading+__mzWalkYaw-__mzBusLook:d9||__mzBike.riding?__mzWrap(c9+l9):__mzWalkYaw;
  desiredYaw=__mzWrap(desiredYaw+__mzLook.pan);__mzCamYaw=f9||!d9&&!__mzBike.riding?desiredYaw:__mzDampAngle(__mzCamYaw,desiredYaw,7.5,t);
  __mzCamPitch=It.damp(__mzCamPitch,__mzLook.pitch,16,t);
  let C=__mzCamYaw;
  if(f9){
    _7.position.set(o9-Math.sin(C)*90,E+380,s9-Math.cos(C)*90);
    _7.lookAt(o9+Math.sin(C)*11,E,s9+Math.cos(C)*11);
  }else if(d9&&(busDriving?__mzFirstPerson:__mzCabinOn)){
    const forward=busDriving?2.92:.09,side=busDriving?.61:.36;
    if(!busDriving)C=c9+It.clamp(__mzWrap(C-c9),-1.92,1.92);
    let hx=o9+Math.sin(c9)*forward+Math.cos(c9)*side,hz=s9+Math.cos(c9)*forward-Math.sin(c9)*side,hy=E+(preset?.viewHeight??1.57)-(busDriving?0:.24);
    _7.position.set(hx,hy,hz);
    _7.lookAt(hx+Math.sin(C)*18,hy+Math.tan(busDriving?__mzCamPitch:It.clamp(__mzCamPitch,-1.12,.98))*18-.32,hz+Math.cos(C)*18);
  }else if(__mzHitch&&__mzFirstPerson){__mzPassengerCamera(E);}else if(!d9&&b){
    if(moveMag>.25)__mzBobPhase+=t*moveMag*2.6;
    let bob=moveMag>.25?Math.sin(__mzBobPhase)*.032:0;
    let hy=E+(__mzBike.riding?1.32:1.13+bob);
    _7.position.set(o9,hy,s9);
    _7.lookAt(o9+Math.sin(C)*16,hy+Math.tan(__mzCamPitch)*16,s9+Math.cos(C)*16);
  }else{
    __mzChaseView(C,E,g,busDriving,t);
  }
  if(x)x.position.y+=E;
  if(busDriving){
    if(__mzRoadSigns.junctions.stopsTraffic(n,S,prevState))__mzBusDriver.impact(3);
    __mzBusDriver.update(t,n,{...S,speed:u9,steer:__mzSteer,braking},__mzFirstPerson,C);
  }
  impacts.walkers.length=0;if(carDriving&&!f9){impacts.shake(_7);_7.position.y+=__mzChassis.bob*(__mzCabinOn?.72:.42);}w7.position.copy(_7.position),P9.userData.face(_7,c9,n,moveMag>.2?moveMag:0),fxt(n,_7),pxt(n,_7);
  __mzAimWalker(b,__mzCamPitch,C);__mzUpdateOutside(t,n,E,b,i===`上车 / 下车 F`?'':i.replace(/ F$/,''));
  __mzGame?.update({smooth:x7,dt:t,time:n,px:o9,py:E,pz:s9,heading:c9,camYaw:C,driving:d9,speed:__mzActualSpeed,steer:__mzSteer,braking,throttle:o,shift:shiftOn,overview:f9,inside:!1});
  __mzStreetVoices(e,trafficObserver,C);
  const hired=__mzTaxi.aboard?__mzTaxi.trip:__mzHitch?.openSeat?null:__mzHitch;
  __mzAudio.update({dt:t,time:n,driving:d9||!!hired,speed:hired?.speed??u9,transit:busDriving?{kind:'bus',speed:Math.abs(u9)}:__mzBus.sound,
    throttle:hired?(hired.braking?0:.28):o,braking:hired?.braking??braking,steer:__mzSteer,weather:__mzGame?.weather??`sunny`,sportMode:shiftOn||preset?.id===`sport`,sprint:shiftOn,paused:!1,ambient:__mzRoofSound||__mzAmbientSite.sound});
  if(f9!==Sxt||(o9-K9)**2+(s9-xxt)**2>64){
    K9=o9,xxt=s9,Sxt=f9;
    __mzCullWorld();
  }
  wxt(n);
  let movedMap=Math.abs(o9-__mzLastMapX)>1.2||Math.abs(s9-__mzLastMapZ)>1.2||Math.abs(__mzWrap(c9-__mzLastMapYaw))>.05||Y9>=0;
  if(H('map-dock').classList.contains('open')&&e-G9>=(movedMap?65:220)){
    G9=e,__mzLastMapX=o9,__mzLastMapZ=s9,__mzLastMapYaw=c9;
    let t=!M9&&!f9&&!d9&&Y9<0&&txt(k9,o9,s9,c9);
    k9.canvas.classList.toggle(`estate-map`,t),N9.disabled=f9||Y9>=0,M9&&!N9.disabled?qie(k9,ext,o9,s9,c9):t||(k9.drawImage(j9,0,0),Txt(),k9.fillStyle=`#ffb965`,k9.beginPath(),k9.arc(98+(o9-cityMapCentreX)*cityMapScale,98+(s9-cityMapCentreZ)*cityMapScale,3,0,7),k9.fill());
    if(!t)__mzDrawMapAccess(M9&&!N9.disabled);
  }
  let D=__mzHitch?'搭乘'+__mzHitch.name+' · '+Math.round(__mzHitch.speed*3.6)+' km/h':busDriving?(__mzFirstPerson?'公交驾驶舱':'公交车外')+' · '+Math.round(Math.abs(u9)*3.6)+' km/h':__mzTaxi.aboard?(__mzFirstPerson?'出租车 · 后座':'出租车 · 车外'):__mzBus.aboard?__mzBus.name+' · 乘车中':f9?`鸟瞰`:__mzBike.riding?(__mzBike.courier?`配送骑行 · `:__mzBike.electric?`电动车骑行 · `:`骑行 · `)+(u9<0?'倒车 ':'')+Math.round(Math.abs(u9)*3.6)+` km/h`:d9?(__mzCabinOn?'车内 · ':'车外 · ')+Math.round(Math.abs(__mzActualSpeed)*3.6)+` km/h`:b?`步行 · 第一人称`:`步行 · 第三人称`,O=H(`mode`);
  if(carDriving&&!f9&&__mzChassis.surface.label)D+=' · '+__mzChassis.surface.label;
  O.textContent!==D&&(O.textContent=D);
  __mzTrackSun(e,moveMag);
  (o9-Ap[0])**2+(s9-Ap[1])**2<150**2&&_bt(v7,p9);
  __mzRenderStreet(t,braking||v>2.4),__mzJournal.capture(v7.domElement),requestAnimationFrame(q9)
}