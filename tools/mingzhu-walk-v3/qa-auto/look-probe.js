// The packaged game never exposes these helpers.
window.lookTest={
 read(){
  const rig=P9.userData.mzRig,d=_7.getWorldDirection(new N());
  return {x:o9,z:s9,h:c9,yaw:__mzCamYaw,walk:__mzWalkYaw,pitch:__mzCamPitch,actual:Math.asin(Math.max(-1,Math.min(1,d.y))),
   first:__mzInsideView()?__mzIndoorFirst:__mzDrivingCar()?__mzCabinOn:__mzStreetFirst(),indoor:!!__mzInsideView(),
   offset:l9,pan:__mzLook.pan,zoom:__mzLook.zoom,visible:P9.visible,head:[rig.head.rotation.y,rig.head.rotation.x,rig.head.scale.x],
   shoulder:rig.torso.rotation.y,locked:!!document.pointerLockElement,mode:__mzDriveMode(),auto:!!__mzAuto.active,
   camera:[_7.position.x,_7.position.y,_7.position.z],stick:m9.forward};
 },
 indoor(){
  let pitch,yaw;
  const wrapper=v7.render;
  try{
   v7.render=(s,c)=>{
    if(c?.isPerspectiveCamera){const f=c.getWorldDirection(new N());pitch=Math.asin(f.y);yaw=Math.atan2(f.x,f.z);}
   };
   window.qa.tick(1,true);
  }finally{v7.render=wrapper;}
  return {pitch,yaw};
 }
};
