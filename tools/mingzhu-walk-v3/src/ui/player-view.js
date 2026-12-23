// Keep an explicit choice separate from automatic first-person spawn presets.
let __mzViewOutfit=0,__mzIndoorFirst=true,__mzFootChoice=null,__mzBusFirst=true,__mzBenchFirst=true;
function __mzInsideView(){
  return C9||_9?.active||v9?.active||E9?.active||(__mzGarageActive&&!__mzDrivingCar());
}
function __mzStreetFirst(){
  if(__mzBus?.aboard)return __mzBusFirst;
  if(__mzBench)return __mzBenchFirst;
  if(__mzHitch||__mzTaxi?.aboard||__mzBusDriver?.active)return __mzFirstPerson;
  return __mzFootChoice??(g9||__mzFirstPerson||a9<-5.8&&gu(o9,s9)||Math.abs(a9)<.66&&ec(o9,s9));
}
function __mzSyncCamBtn(){
  const el=H('camMode');
  if(!el||S9?.flying)return;
  const car=__mzDrivingCar(),inside=__mzInsideView();
  const transport=S9?.transportView;
  const first=transport?!transport.external:!f9&&(inside?__mzIndoorFirst:car?__mzCabinOn:__mzStreetFirst());
  const cabin=car||__mzBusDriver?.active||__mzBus?.aboard||__mzHitch||__mzTaxi?.aboard;
  const label=transport?(transport.forward?'线路前视':transport.external?transport.label+'外视角':transport.label+'内视角'):f9?'俯瞰':!cabin?(first?'第一人称':'第三人称'):!first?'车外视角':
    car?'车内视角':__mzBusDriver?.active?'公交驾驶舱':__mzHitch?.openSeat?'骑行后座':__mzTaxi?.aboard?'后座视角':'乘客视角';
  if(el.textContent===label+' V'&&el.hasAttribute('aria-pressed'))return;
  el.textContent=label+' V';
  for(const button of [el,H('touch-view'),H('photo-view')]){
    button.setAttribute('aria-pressed',String(!!first));
    button.setAttribute('aria-label','切换视角，当前'+label);
  }
}
function __mzSyncCarFootStatus(walkText='车已停好 · F 上车'){
  H('status').textContent=d9?'驾驶中 · F 下车 · H 鸣笛 · V 切视角':walkText;
}
function __mzToggleCam(){
  __mzLook.release();
  if(S9?.flying){S9.flightKey?.('KeyV',false);return;}
  if(f9){f9=false;__mzSyncFog();K9=Infinity;}
  if(S9?.transportView)S9.transportView.toggle();
  else if(__mzInsideView())__mzIndoorFirst=!__mzIndoorFirst;
  else if(__mzDrivingCar()){
    __mzCabinOn=!__mzCabinOn;l9=0;Q=.01;__mzCamYaw=c9;__mzCamPitch=Q;
    if(__mzGarageActive)__mzGarage.center();
  }else if(__mzBus?.aboard)__mzBusFirst=!__mzBusFirst;
  else if(__mzBench)__mzBenchFirst=!__mzBenchFirst;
  else if(__mzHitch||__mzTaxi?.aboard||__mzBusDriver?.active)__mzFirstPerson=!__mzFirstPerson;
  else {__mzFirstPerson=__mzFootChoice=!__mzStreetFirst();g9=false;}
  __mzSyncCamBtn();
  H('status').textContent='已切换到'+H('camMode').textContent.slice(0,-2);
}
function __mzInstallView(){
  H('photo-view').onclick=__mzToggleCam;
  const draw=indoorView(__mzTHREE,__mzPerson),render=v7.render.bind(v7);
  v7.render=function(scene,camera){
    if(!__mzInsideView()||S9?.flying||S9?.transportView||v7.getRenderTarget()||!camera?.isPerspectiveCamera)return render(scene,camera);
    const stadium=scene===U&&C9&&S9?.visit?.kind==='stadium';
    if(scene===U&&!stadium)return render(scene,camera);
    return draw(render,scene,camera,{
      height:camera.userData.eyeHeight??(v9?.active?1.68:_9?.active?1.67:__mzGarageActive?1.55:1.62),
      first:__mzIndoorFirst,look:__mzLook,seated:camera.userData.seated??false,stadium,style:__mzViewOutfit,time:vxt/1000
    });
  };
}

function __mzAimWalker(first,pitch,yaw){
  const rig=P9.userData.mzRig;
  if(!rig)return;
  rig.head.scale.setScalar(1);
  if(f9||d9||__mzHitch||__mzTaxi.aboard||__mzBus.aboard||__mzBike.riding)return;
  const down=first&&pitch<-.50;
  if(first&&!down)return;
  if(down){
    P9.visible=true;
    eyeBody(P9,c9);
  }
  aimPlayer(rig,yaw-c9,pitch,down);
}
