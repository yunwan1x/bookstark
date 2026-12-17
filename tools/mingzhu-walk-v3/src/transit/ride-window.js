// A vehicle or attraction supplies its own pose. Render from the real shared city
// so weather, nearby visitors and moving traffic are identical to the street.
import {venueMap} from '../landmarks/venues/venue-walk.js';
// Move the observer, not the vehicle or the passenger. The trip clock and the
// seat remain live when switching back and forth between perspectives.
export function vehicleCamera(T,label,distance,aimY=1,rail=true){
 const camera=new T.PerspectiveCamera(57);
 let angle=!rail?-.88:-.68,elevation=!rail?.30:.318;
 let pan=0,tilt=-.092;
 // Cabin, exterior tracking, then a view along the actual track. A boat
 // or park shuttle keeps its two views and never enters the rail cycle.
 return {label,external:false,forward:false,
  toggle(){
   if(rail&&this.external&&!this.forward){this.forward=true;pan=0;tilt=-.092;}
   else{this.forward=false;this.external=!this.external;}
  },
  zoom:1,
  orbit(dx,dy,center){
   if(center){angle=rail?-.68:-.88;elevation=rail?.318:.30;pan=0;tilt=-.092;return;}
   if(this.forward){
    pan=Math.max(-1.38,Math.min(1.38,pan-dx*.0036));
    tilt=Math.max(-.84,Math.min(.78,tilt-dy*.0032));return;
   }
   angle-=dx*.0042;elevation=Math.max(.058,Math.min(1.31,elevation+dy*.004));
  },
  render(view,renderer,aspect,run,t,door){
   // Widen the lens in portrait mode. Pulling a rail camera back across
   // the adjacent platform puts the observer behind its roof and walls.
   const portrait=!rail?0:Math.max(0,Math.min(1,(1-aspect)*2));
   if(this.forward){
    camera.aspect=aspect;camera.fov=61+portrait*14;
    camera.position.set(0,1.39,5.27);
    camera.lookAt(Math.sin(pan),1.39+Math.tan(tilt),5.27+Math.cos(pan));
    return view.render(renderer,camera,run,t);
   }
   const range=distance*Math.max(.77,this.zoom)*(!rail?Math.max(1,1.08/aspect):1+portrait*.125);
   const yaw=angle+portrait*.31;
   const pitch=!rail?elevation:Math.min(elevation,.072+Math.max(0,run-187)*.0018);
   const r=range*Math.cos(pitch);
   camera.aspect=aspect;camera.fov=57+portrait*13;
   camera.position.set(Math.sin(yaw)*r,aimY+Math.sin(pitch)*range,Math.cos(yaw)*r);
   camera.lookAt(0,aimY,!rail?0:-3+portrait*4);
   view.render(renderer,camera,run,t,door);
  }};
}
export function rideWindow(ctx,entry,site,audio,windowFor){
 const trip=site.model.trip(entry.ride??'tram'),camera=new ctx.T.PerspectiveCamera(67,1,.064,1800);
 let elapsed=0,angle=0,pitch=trip.pitch??-.16,pose=trip.at(0);
 const transportView=site.group==='port'?vehicleCamera(ctx.T,'船',site.model.launch.userData.length*1.18,1.68,false):
  !entry.ride&&site.model.motors?.tram?vehicleCamera(ctx.T,'观光车',8.6,-.65,false):null;
 const view=windowFor({at:()=>pose,eyeFloor:0});
 audio.playDoorChime();
 return {visit:entry,transportView,get ride(){return {name:trip.name,elapsed,pose,complete:!!pose.complete};},
  get prompt(){return trip.exit??'结束体验';},get mode(){return trip.name;},
  get detail(){return pose.complete?'已返回 · 按 F 离开':trip.note??'拖动环顾四周 · 随时按 F 返回';},
  get position(){return [pose.x,pose.z,pose.yaw+angle,pose.y];},
  use(){return false;},orbit(dx,dy,center){
   if(transportView?.external)return transportView.orbit(dx,dy,center);
   if(center){angle=0;pitch=trip.pitch??-.16;return;}
   angle-=dx*.0036;pitch=Math.max(-1.45,Math.min(1.45,pitch-dy*.0032));
  },
  frame(renderer,aspect,keys,dt,time){
   elapsed+=dt;pose=trip.at(elapsed);
   if(transportView?.external)return transportView.render(view,renderer,aspect,elapsed,time);
   angle+=dt*1.32*(+keys.has('KeyQ')-keys.has('KeyE'));
   if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
   const [x,y,z]=pose.eye??[0,0,0];camera.position.set(x,y,z);
   camera.lookAt(x+Math.sin(angle),y+Math.tan(Math.max(-1.45,Math.min(1.45,pitch+(pose.pitch??0)))),z+Math.cos(angle));
   if(pose.roll)camera.rotateZ(pose.roll);
   view.render(renderer,camera,elapsed,time);
  },
  drawMap(g){const {x,z}=pose;venueMap(g,{x,z,yaw:pose.yaw+angle},[],[x-150,z-150,x+150,z+150],trip.name,[[entry.x,entry.z,'#fce381']]);},
  dispose(){trip.end?.();view.reset();}};
}
