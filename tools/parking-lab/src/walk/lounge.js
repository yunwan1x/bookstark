import {clamp,rise} from '../scenes/city/route.js'

const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
// The walker remains at the clear standing position while the hips and
// torso move onto the cushion. Navigation can safely resume from the
// same spot, even if the camera was detached during the rest.
export function takeSeat(q,site){
  const {person,space}=q
  const chair=space.frame.point(site.s+15.482,63.261)
  const yaw=chair.yaw-Math.PI/2,from=person.yaw
  const floor=space.road(person.x,person.z).y
  const depth=Math.hypot(chair.x-person.x,chair.z-person.z)
  q.modeTo('follow')
  // Frame the open side of the armchair rather than looking through
  // the seat back. Looking around does not rotate the seated body.
  q.azimuth=yaw+2.412
  q.zoom=2.716;q.pitch=-.203
  q.motion=0
  let fraction=0,standing=false,after
  q.rest={yaw,
    get message(){
      return standing?['司机之家','正在起身']:fraction<1?['司机之家','正在落座']:
        ['司机之家','休息中 · 拖动环顾','起身']
    },
    stand(done){standing=true;after=done},
    step(dt,input){
      if(q.mode!=='free'&&(input.forward||input.right||q.auto))standing=true
      fraction=clamp(fraction+dt*(standing?-1.12:.928))
      q.still=fraction===1?q.still+dt:0
      if(!fraction){
        q.rest=null
        person.yaw=yaw
        q.auto=false
        after?.()
        return true
      }
      return q.mode!=='free'
    },
    pose(p){
      const u=rise(.184,.98,fraction)
      p.x+=(chair.x-p.x)*u;p.z+=(chair.z-p.z)*u
      p.y+=(chair.y-floor)*u
      p.yaw=from+turn(yaw-from)*rise(0,.398,fraction)
      p.look=clamp(turn(p.yaw-q.azimuth),-.666,.666)*rise(0,1,u)
      p.seat=.587;p.sit=u;p.lounge=depth
      p.duck=.214*Math.sin(u*Math.PI)
      p.motion=0
      return p
    }
  }
}
