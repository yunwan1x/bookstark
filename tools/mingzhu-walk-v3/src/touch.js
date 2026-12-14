// Keep physical keys independent of fingers so releasing either cannot
// interrupt the other. Interior scenes still read the usual Set interface.
export class WalkKeys extends Set {
  touch = new Set();
  forward = 0;
  left = 0;
  has(code) { return super.has(code) || this.touch.has(code); }
  axis(positive, negative, analog, plus, minus) {
    const key = Number(super.has(positive)||super.has(plus))-Number(super.has(negative)||super.has(minus));
    return key || analog;
  }
  clear() {
    super.clear();
    this.touch.clear();
    this.forward = this.left = 0;
    this.resetTouch?.();
  }
}

export function setupTouch({ keys, onRide, onView, audio }) {
  const pad = document.getElementById('touch-stick');
  const thumb = pad.querySelector('i');
  const ride = document.getElementById('touch-ride');
  const view = document.getElementById('touch-view');
  const pace = document.getElementById('touch-pace');
  let stickId, paceId, cx, cy, radius;

  function move(event) {
    if (event.pointerId !== stickId) return;
    const dx = event.clientX-cx, dy = event.clientY-cy;
    const length = Math.hypot(dx,dy);
    const scale = Math.min(1,radius/(length||1));
    thumb.style.transform = 'translate('+dx*scale+'px,'+dy*scale+'px)';
    const power = Math.max(0,Math.min(1,(length/radius-.16)/.84));
    const x = dx/(length||1), y = dy/(length||1);
    keys.left = Math.abs(x)<.11 ? 0 : -x*power;
    keys.forward = Math.abs(y)<.11 ? 0 : -y*power;
    for (const [code,value] of [['KeyW',-y],['KeyA',-x],['KeyS',y],['KeyD',x]]) {
      if (power && value>.38) keys.touch.add(code);
      else keys.touch.delete(code);
    }
  }
  function releaseStick() {
    stickId=undefined;
    keys.left=keys.forward=0;
    for (const code of ['KeyW','KeyA','KeyS','KeyD']) keys.touch.delete(code);
    thumb.style.transform='';
    pad.classList.remove('held');
  }
  function releasePace() {
    paceId=undefined;
    keys.touch.delete(pace.dataset.key);
    pace.classList.remove('held');
  }
  for (const button of [pad,pace]) {
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();
      if ((button===pad ? stickId : paceId)!==undefined) return;
      audio.unlock();
      button.setPointerCapture(event.pointerId);
      button.classList.add('held');
      if (button===pad) {
        stickId=event.pointerId;
        const box=pad.getBoundingClientRect();
        cx=box.x+box.width/2; cy=box.y+box.height/2; radius=box.width*.33;
        move(event);
      } else {
        paceId=event.pointerId;
        keys.touch.add(pace.dataset.key);
      }
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(type,event=>{
        if (stickId===event.pointerId) releaseStick();
        if (paceId===event.pointerId) releasePace();
      });
    }
  }
  pad.addEventListener('pointermove',move);
  keys.resetTouch=()=>{releaseStick();releasePace();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear();});
  for(const [button,action] of [[ride,onRide],[view,onView]]){
    // A stick drag can suppress the next synthesized click on mobile browsers.
    let tap;
    button.addEventListener('touchstart',event=>{tap=event.changedTouches[0];},{passive:true});
    button.addEventListener('touchcancel',()=>{tap=null;});
    button.addEventListener('touchend',event=>{
      const finger=event.changedTouches[0];
      if(!tap||finger.identifier!==tap.identifier)return;
      event.preventDefault();
      if(Math.hypot(tap.clientX-finger.clientX,tap.clientY-finger.clientY)<14)action();
      tap=null;
    },{passive:false});
    button.addEventListener('click',action);
  }
  return (driving, inside, action = '', cycling = false) => {
    const text = action || (inside ? '互动' : driving ? '下车' : '上车');
    if (ride.textContent !== text) ride.textContent = text;
    const paceLabel = driving || cycling ? '刹车' : '跑';
    if (pace.textContent !== paceLabel) {
      releasePace();
      pace.textContent = paceLabel;
      pace.dataset.key = driving || cycling ? 'Space' : 'ShiftLeft';
    }
  };
}
