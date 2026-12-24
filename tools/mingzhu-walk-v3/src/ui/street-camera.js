// Work in metres from the current focus each frame. The view may contract
// instantly. Never interpolate a previous world position across a corner.
const __mzUpright={x:0,y:0,z:0,w:1};
function __mzClampCam(tx,ty,tz,cx,cy,cz,maxDist,radius,siteLimit){
  if(!B9||!H9||maxDist<=0)return maxDist;
  // At the normal street near plane this leaves space for the edges of the
  // image as well as the lens centre. Wide screens need more side clearance.
  const r=radius??Math.min(.68,Math.max(.42,.25*Math.tan(_7.fov*Math.PI/360)*Math.hypot(1,_7.aspect)+.055));
  if(__mzCamProbeBall?.radius!==r)__mzCamProbeBall=new H9.Ball(r);
  const dx=cx-tx,dz=cz-tz,dy=cy-ty;
  let hit=__mzFill?.cameraLimit(tx,ty,tz,cx,cy,cz,r,1)??1;
  if(siteLimit)hit=Math.min(hit,siteLimit(tx,ty,tz,cx,cy,cz,r,hit));
  const length=Math.hypot(dx,dy,dz);
  // The original collision grid uses local terrain heights. Overlapping ball
  // tests cover thin panels and long oblique convex hulls even on slopes.
  function blocked(q){
    const x=tx+dx*q,z=tz+dz*q,y=ty+dy*q-K(x,z);
    return y<a9+.38||__mzFill?.transit?.cameraBlocked(x,z,y,r)||
      B9.intersectionWithShape({x,y,z},__mzUpright,__mzCamProbeBall);
  }
  let safe=hit;
  const steps=Math.max(1,Math.ceil(length*hit/.32));
  for(let i=1;i<=steps;i++){
    let hi=hit*i/steps;
    if(!blocked(hi))continue;
    safe=hit*(i-1)/steps;
    for(let k=0;k<5;k++){
      const middle=(safe+hi)/2;
      if(blocked(middle))hi=middle;else safe=middle;
    }
    break;
  }
  // A player touching the wall may already be closer than the normal
  // camera margin. Use a smaller probe there so turning away still works.
  if(safe*length<.04&&radius===undefined)return __mzClampCam(tx,ty,tz,cx,cy,cz,maxDist,.30,siteLimit);
  return safe<1?Math.max(0,safe-.035/Math.max(.035,length))*maxDist:maxDist;
}

function __mzChaseView(yaw,floor,speed,busDriving,dt){
  const taxi=__mzTaxi.aboard,bus=busDriving||__mzBus.aboard||__mzHitch?.bus;
  const vehicle=bus||taxi||d9||__mzHitch&&!__mzHitch.openSeat;
  const pitch=__mzCamPitch,zoom=__mzLook.zoom;
  const walking=!vehicle&&!__mzHitch&&!__mzBike.riding;
  // Only this ground-walking third-person branch uses the authored north
  // station facade. Preserve the existing camera for all other modes.
  const siteLimit=walking&&Math.abs(a9)<.5&&!__mzBench?__mzSouth?.cameraLimit:undefined;
  const longRig=__mzHitch?.actor?.profile?.trailer;
  const normal=longRig?24.5:busDriving?11.85+speed*.064:bus?12:taxi?6.15:__mzHitch?(__mzHitch.openSeat?3.75:7):d9?6.7+Math.min(speed,24)*.080:walking?3.36:4.38;
  const distance=normal*Math.max(vehicle?.76:.35,zoom*Math.cos(pitch*.78));
  const height=longRig?7.1:busDriving?4.72:bus?5:taxi?2.79:__mzHitch?(__mzHitch.openSeat?2.15:3.15):d9?2.86:walking?1.89:2.45;
  const focus=floor+(bus?1.86:vehicle?1.27:walking?.97:1.32),side=longRig?-3.2:busDriving?-1.25:vehicle?0:-.42;
  const sn=Math.sin(yaw),cs=Math.cos(yaw),sx=cs*side,sz=-sn*side;
  const dx=-sn*distance+sx,dz=-cs*distance+sz;
  // Pitch the boom too. Clamp before testing the swept segment so the
  // final high/low position is subject to the same wall and bridge limits.
  const y=Math.max(floor+(vehicle?.72:.51),floor+height-Math.sin(pitch)*normal*zoom*(pitch>0?.41:.81));
  const safe=__mzClampCam(o9,focus,s9,o9+dx,y,s9+dz,distance,undefined,siteLimit);
  __mzCamDist=Math.min(safe,It.damp(__mzCamDist,safe,9,dt));
  const ratio=__mzCamDist/distance;
  let up=(y-focus)*ratio;
  // Rise over the player's shoulder or vehicle roof in a narrow lane.
  // Check this new diagonal too, especially under canopies and bridges.
  const tight=1-It.smoothstep(__mzCamDist,vehicle?1.8:.28,bus?9:vehicle?5.5:2.25);
  // At the wall itself there is no room behind the avatar. Blend into an
  // eye-level view instead of pitching the lens down at the pavement.
  const pressed=vehicle?0:1-It.smoothstep(__mzCamDist,.12,.76);
  if(tight>0){
    const lift=tight*(bus?2.68:vehicle?1.86:1.02-.47*pressed);
    const free=__mzClampCam(o9,focus,s9,o9+dx*ratio,focus+up+lift,s9+dz*ratio,1,undefined,siteLimit);
    if(free>=1)up+=lift;
    else if(ratio<.02){
      // At arm's length the near plane needs less horizontal space for a
      // straight rise than for an orbit. Keep the head below the lens.
      const rise=__mzClampCam(o9,focus,s9,o9,focus+lift,s9,1,.22,siteLimit);
      up=Math.max(up,lift*rise);
    }
  }
  _7.position.set(o9+dx*ratio,focus+up,s9+dz*ratio);
  const lead=It.lerp(longRig?3.5:vehicle?14:10,vehicle?2.7:1.55,tight)+pressed*5.3;
  const aim=longRig?.247:1;
  _7.lookAt(o9+sn*lead+sx*ratio*aim,focus+Math.tan(pitch*.84)*lead,s9+cs*lead+sz*ratio*aim);
}
