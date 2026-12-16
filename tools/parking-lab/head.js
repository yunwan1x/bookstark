import {clampPitch} from './eye-pose.js'
const deg=Math.PI/180
const $=q=>document.querySelector(q)
const label=(rad,neg,pos)=>Math.round(Math.abs(rad/deg))?(rad<0?neg:pos)+Math.round(Math.abs(rad/deg))+'°':'0°'
export function headControls({cfg,meter,refresh,pause,aimMirror}){
  const bar=$('#headBar'),box=$('#headBox'),toggle=$('#headToggle'),straight=$('#faceFront')
  const pan=$('#headYaw'),tilt=$('#headTilt')
  const inspect=$('#inspectMirror')
  inspect.onclick=()=>{
    const pane=$('#interior .glass[data-expand="'+inspect.dataset.mirror+'"]')
    if(pane&&!pane.hidden)pane.click()
  }
  function change(yaw,pitch){
    pause()
    cfg.look=Math.round(Math.max(-180,Math.min(180,yaw)))*deg
    cfg.headPitch=clampPitch(Math.round(pitch)*deg)
    refresh()
  }
  function close(){
    box.hidden=true;toggle.setAttribute('aria-expanded','false')
  }
  function open(){
    pause();box.hidden=false;toggle.setAttribute('aria-expanded','true');refresh()
  }
  toggle.onclick=()=>box.hidden?open():close()
  straight.onclick=()=>{change(0,0);close()}
  $('#headOK').onclick=close
  pan.oninput=()=>change(+pan.value,cfg.headPitch/deg)
  tilt.oninput=()=>change(cfg.look/deg,+tilt.value)
  for(const b of box.querySelectorAll('[data-yaw]'))b.onclick=()=>change(+b.dataset.yaw,0)
  function sync(show){
    bar.hidden=!show
    inspect.hidden=true
    if(!show)close()
    if(show){
      const y=label(cfg.look,'左','右'),v=label(cfg.headPitch,'低头','抬头')
      const turned=!!(cfg.look||cfg.headPitch)
      straight.hidden=!turned
      toggle.textContent=!turned?'转头':(cfg.look?y:'')+(cfg.headPitch?(cfg.look?' · ':'')+v:'')
      const focused=bar.querySelectorAll('[data-focus-mirror]')
      for(const btn of focused){
        const n=+btn.dataset.focusMirror
        const target=aimMirror(n)
        const active=Math.hypot(cfg.look-target.look,cfg.headPitch-target.headPitch)<.5*deg
        btn.setAttribute('aria-pressed',String(active))
        if(active&&turned){
          inspect.dataset.mirror=n
          inspect.textContent='放大'+btn.textContent
          inspect.hidden=false
        }
      }
      if(!box.hidden){
        meter(pan,cfg.look/deg);meter(tilt,cfg.headPitch/deg)
        $('#yawRead').textContent=y;$('#tiltRead').textContent=v
        for(const b of box.querySelectorAll('[data-yaw]'))b.classList.toggle('active',+b.dataset.yaw===Math.round(cfg.look/deg)&&!cfg.headPitch)
      }
    }
  }
  return {sync,change,close,open:()=>!bar.hidden&&toggle.click(),isOpen:()=>!box.hidden}
}
