// The physical rim, alpha mask, sight solver and small steering dial must
// switch together. A shared skin key also prevents stale per-car hits.
export const wheelSkin=car=>car?.id==='su7'?'sportwheel':car?.id==='sealdmi'?'dmiwheel':'rim'
export function wheelImage(skin){
  return (skin!=='rim'&&document.querySelector?.('img[data-practice="'+skin+'"]'))||document.getElementById('rim')
}

// Both input surfaces use the same coordinates: origin at the axle, +Y
// downwards, clockwise positive. The circular dial has no perspective.
export function dialPoint(clientX,clientY,rect){
  const radius=Math.min(rect.width,rect.height)/2
  if(!(radius>0))return null
  return {x:(clientX-rect.left-rect.width/2)/radius,
    y:(clientY-rect.top-rect.height/2)/radius}
}

// Track the hand, not the rotating artwork. Re-grabbing any spoke keeps
// the previous target. The motor still limits actual angular speed and
// checks the paths of both tyres during the turn.
export function startWheelDrag(point,initialDegrees,lock){
  const limit=n=>{
    // Avoid tiny signed residues at 0° and half-turns in the readout.
    const whole=Math.round(n)
    return Math.max(-lock,Math.min(lock,Math.abs(n-whole)<1e-9?whole||0:n))
  }
  const dead=.20
  let degrees=limit(initialDegrees),last=null
  function move(p){
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.hypot(p.x,p.y)<dead){
      last=null
      return degrees
    }
    if(last){
      const dot=last.x*p.x+last.y*p.y,cross=last.x*p.y-last.y*p.x
      // A single fast stroke across the hub can skip every sample inside
      // the dead zone. Re-anchor instead of producing a spurious half-turn.
      const crossed=dot<0&&Math.abs(cross)<dead*Math.hypot(p.x-last.x,p.y-last.y)
      if(!crossed)degrees=limit(degrees+Math.atan2(cross,dot)*180/Math.PI)
    }
    // Advance the grip even at lock so reversing responds immediately.
    last={x:p.x,y:p.y}
    return degrees
  }
  move(point)
  return move
}
