import {loadDriver} from '../walk/asset.js'
import {sidePanes} from '../scenes/highway/highway-glass.js'
import {seatedDriver} from './seated.js'
import {observeDriver,matchingSeat,fitSeat} from './observer.js'

// Own the mesh only after it leaves the walk scene. A late fetch must
// never attach a second actor after a car or scene change.
export function cabinDriver(canvas,cabin,car,lap){
  let current,key,load,seat,failed=false,glass=cabin.getObjectByName('Tapered side glass')
  const windscreen=cabin.getObjectByName('Laminated front glass')
  let restoreGlass=false
  const event=ok=>canvas.dispatchEvent(new CustomEvent('driverready',{detail:ok}))
  function clear(){
    load?.abort()
    load=null
    current?.dispose();current=null
    seat?.removeFromParent();seat=null
    key=null;failed=false
  }
  function attach(actor){
    const back=matchingSeat(cabin)
    current=seatedDriver(actor,car,lap)
    seat=back
    seat.visible=current.group.visible=false
    cabin.add(seat,current.group)
  }
  function board(actor){
    if(current&&key===actor.key)return false
    clear()
    try{
      actor.seated()
      attach(actor)
      key=actor.key
      return true
    }catch(error){
      console.warn('切换驾驶姿势失败，将重新载入',error)
      return false
    }
  }
  async function request(id){
    clear()
    key=id
    const token=load=new AbortController()
    let actor
    try{
      actor=await loadDriver(id,token.signal)
      if(!actor||token.signal.aborted)return
      attach(actor)
      event(true)
    }catch(error){
      if(token.signal.aborted)return
      if(!current)actor?.dispose()
      failed=true
      console.warn('车内驾驶员载入失败',error)
      event(false)
    }finally{if(load===token)load=null}
  }
  // Resolve the same camera for the mirror/screen demand pass, touch
  // projection and final colour pass, including the first loading frame.
  function frame(eye,cfg,aspect){
    const opt=cfg.occupant
    if(!current||failed||!opt?.show||opt.key!==key||cfg.cockpitMedia||cfg.quiz||cfg.unassisted||
      cfg.measure||cfg.sensorCapture||cfg.showroom)return 'driver'
    observeDriver(eye,cabin,car,aspect,opt.view)
    return opt.view
  }
  function prepare(s,cfg,eye,aspect){
    const opt=cfg.occupant
    const active=opt&&!cfg.measure&&!cfg.sensorCapture&&!cfg.showroom
    if(!glass&&active&&opt.glass>0){
      glass=sidePanes(car,{value:.86})
      cabin.add(glass)
    }
    if(glass)glass.material.uniforms.lowered.value=cfg.freeDrive?cfg.sideOpening||0:active?opt.glass:0
    if(!active||!opt.show){
      if(key&&opt&&!opt.show)clear()
      return
    }
    if(opt.key!==key)request(opt.key)
    if(!current||failed)return
    const view=frame(eye,cfg,aspect)
    fitSeat(seat,car,lap)
    current.update(s,cfg,opt.pose,view)
    current.group.visible=true
    // The calibrated rear sight line is already fitted to the driver's
    // eye. Keep its unobstructed over-shoulder view in normal practice.
    seat.visible=view==='side'
    // The passenger teaching camera looks rearward from the dash.
    // The top of a raked windscreen can otherwise cross the actor's face.
    if(view==='side'&&windscreen?.visible){
      restoreGlass=true
      windscreen.visible=false
    }
    return view
  }
  function finish(){
    if(restoreGlass){windscreen.visible=true;restoreGlass=false}
    if(current)current.group.visible=seat.visible=false
  }
  return {frame,prepare,finish,board,dispose:clear}
}
