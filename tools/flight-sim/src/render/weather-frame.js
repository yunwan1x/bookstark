import {Vector2,Vector3} from 'three'
import {rad,regions} from '../sim/regions.js'
import {earthRadius,inverse,localToGeo} from '../sim/globe.js'
import {cloudWind} from '../sim/wind.js'

// Oblique Mercator on the simulation sphere, with the HKG–HND great
// circle as its equator. Unit scale on that line, 1/cos(cross-track
// angle) off it. See Snyder, USGS PP 1395, section 9, spherical case.
// https://pubs.usgs.gov/pp/1395/report.pdf#page=81
// Align the chart at the HKG threshold to preserve the departure preset.
const home=regions.hk,away=regions.tokyo
const bearing=inverse(home.lat,home.lon,away.lat,away.lon).bearing*rad
const sin0=Math.sin(home.lat*rad),cos0=Math.cos(home.lat*rad)
const sb=Math.sin(bearing),cb=Math.cos(bearing)
const turn=bearing-home.bearing*rad,st=Math.sin(turn),ct=Math.cos(turn)
function project({lat,lon},out){
  const delta=(lon-home.lon)*rad,s=Math.sin(lat*rad),c=Math.cos(lat*rad)
  const sd=Math.sin(delta),cd=Math.cos(delta)
  const east=c*sd,north=cos0*s-sin0*c*cd,up=sin0*s+cos0*c*cd
  const along=earthRadius*Math.atan2(east*sb+north*cb,up)
  const right=earthRadius*Math.atanh(Math.max(-.99999999,Math.min(.99999999,east*cb-north*sb)))
  out.x=ct*right+st*along
  out.z=st*right-ct*along-home.threshold
  // True course of the rotated equator here. Its pole, projected into
  // the local east/north plane, points to the right of the route.
  out.angle=Math.atan2(s*sd*cb+(sin0*s*cd+cos0*c)*sb,cd*cb-sin0*sd*sb)-turn
  return out
}

// One history per renderer, independent of the camera. Integrate the
// two chart axes and the geographic east/north used by the terrain.
// Store displacement as well as velocity so backwards seeks can cross
// wind changes. Each knot stores t, four velocities, four displacements.
const stride=9,capacity=513
function transport(){
  const log=new Float64Array(capacity*stride)
  let end=-stride
  function thin(){
    // Keep samples over the full flight, including the first observation
    // after loading a save. The newest interval always remains exact.
    const spacing=(log[end]-log[stride])/256
    let tail=stride
    for(let i=2*stride;i<=end;i+=stride){
      if(i!==end&&log[i]-log[tail]<spacing)continue
      tail+=stride
      if(tail<i)log.copyWithin(tail,i,i+stride)
    }
    end=tail
  }
  function update(t,x,z,east,north){
    if(end<0){
      // Older saves only know the current velocity. Preserve their
      // original offset until a second velocity sample is available.
      end=0
      log[0]=0
      log[1]=x
      log[2]=z
      log[3]=east
      log[4]=north
      log.fill(0,5,9)
    }
    while(end>0&&t<log[end-stride])end-=stride
    if(t<log[end]&&end>0){
      // Cubic interpolation of the accumulated path reproduces a
      // linear change in velocity exactly. Resume from the seek point.
      const a=end-stride,span=log[end]-log[a],u=(t-log[a])/span
      for(let j=1;j<=4;j++){
        const p=log[a+4+j],q=log[end+4+j]
        log[end+4+j]=p+u*u*(3-2*u)*(q-p)+
          span*u*(1-u)*((1-u)*log[a+j]-u*log[end+j])
      }
      if(t===log[a])end=a
    }else if(t>log[end]){
      if(end===log.length-stride)thin()
      const next=end+stride,dt=(t-log[end])*.5
      log[next+5]=log[end+5]+dt*(log[end+1]+x)
      log[next+6]=log[end+6]+dt*(log[end+2]+z)
      log[next+7]=log[end+7]+dt*(log[end+3]+east)
      log[next+8]=log[end+8]+dt*(log[end+4]+north)
      end=next
    }
    log[end]=t
    log[end+1]=x
    log[end+2]=z
    log[end+3]=east
    log[end+4]=north
  }
  return {
    reset(){end=-stride},
    advance(t,x,z,east,north,offset,drift){
      update(Math.max(0,t),x,z,east,north)
      offset.set(log[end+5],log[end+6])
      drift.east=log[end+7]
      drift.north=log[end+8]
    }
  }
}

export {weatherFrameShader} from './weather-coordinates.js'
const chunk=6400
function tangent(offset){
  const origin=new Vector2()
  let cos=1,sin=0,x=0,z=0,refX=0,refZ=0,height=0
  const view={
    origin,angle:0,
    point(p,out=new Vector3()){
      const u=p.x-refX,v=p.z-refZ
      return out.set(x+u*cos+v*sin,p.y+height,z-u*sin+v*cos)
    },
    local(p,out){
      const q=view.point(p,out)
      q.x-=origin.x
      q.z-=origin.y
      return q
    },
    direction(v,out=new Vector3()){
      return out.set(v.x*cos+v.z*sin,v.y,-v.x*sin+v.z*cos)
    }
  }
  function place(region,chart,anchorX,anchorZ){
    view.angle=chart?chart.angle-region.bearing*rad:0
    cos=Math.cos(view.angle)
    sin=Math.sin(view.angle)
    refX=chart?anchorX:0
    refZ=chart?anchorZ:0
    height=chart?region.elevation-home.elevation:0
    x=(chart?.x??0)-offset.x
    z=(chart?.z??0)-offset.y
    origin.set(Math.round((chart?x:x+anchorX)/chunk)*chunk||0,
      Math.round((chart?z:z+anchorZ)/chunk)*chunk||0)
    return view
  }
  return {view,place}
}

// Construct once for a flight. update() takes simulation seconds,
// including any elapsed walking time supplied by the caller. A mirror
// uses its own eye and rays with the same frame and unchanged clock.
export function createWeatherFrame(){
  const path=transport(),chart={},farChart={},offset=new Vector2()
  const drift={east:0,north:0},tmp=new Vector3()
  const aircraft=tangent(offset),remote=tangent(offset)
  let visits=new WeakMap(),walked=0
  let region,route,anchorX,anchorZ
  const frame=Object.assign(aircraft.view,{
    offset,drift,
    reset(){
      path.reset()
      visits=new WeakMap()
      walked=0
      offset.set(0,0)
      drift.east=drift.north=0
      region=route=null
      return aircraft.place(null,null,0,0)
    },
    // Ground visits pause a.time. Keep their seconds after returning to
    // the flight deck. Use the original walker, before any camera override.
    // Airborne walks already advance the flight and have no extra clock.
    clock(a,walk){
      if(walk&&!walk.onboard){
        const elapsed=(walk.time??0)+(walk.showerElapsed??0)
        walked+=elapsed-(visits.get(walk)??0)
        visits.set(walk,elapsed)
      }
      return (a.time??0)+walked
    },
    update(a,time=a.time??0,flow=cloudWind(a)){
      region=a.region
      route=!!a.route
      anchorX=a.x??0
      anchorZ=-(a.s??0)
      const b=region.bearing*rad,cb=Math.cos(b),sb=Math.sin(b)
      const east=Number.isFinite(flow.east)?flow.east:(flow.x||0)*cb-(flow.z||0)*sb
      const north=Number.isFinite(flow.north)?flow.north:-(flow.x||0)*sb-(flow.z||0)*cb
      let vx=flow.x??(east*cb-north*sb),vz=flow.z??(-east*sb-north*cb)
      if(route){
        const fix=Number.isFinite(a.route.lat)&&Number.isFinite(a.route.lon)
          ?a.route:localToGeo(region,anchorX,-anchorZ)
        project(fix,chart)
        // Keep local ray lengths and light angles in physical metres.
        // The route's tangent frame rotates, including at a runway handoff.
        vx=east*Math.cos(chart.angle)-north*Math.sin(chart.angle)
        vz=-east*Math.sin(chart.angle)-north*Math.cos(chart.angle)
      }
      path.advance(time,vx,vz,east,north,offset,drift)
      return aircraft.place(region,route?chart:null,anchorX,anchorZ)
    },
    observer(p){
      // world-view can leave the aircraft and inspect a distant airport.
      // Fade from its rigid neighbourhood into the camera's own chart
      // tangent by the 22 km local-inspection limit. Do not advect twice.
      if(!region)return frame
      const distance=Math.hypot(p.x-anchorX,p.z-anchorZ)
      if(distance<=2000)return frame
      if(!route)return remote.place(region,null,p.x,p.z)
      project(localToGeo(region,p.x,-p.z),farChart)
      if(distance<22000){
        const u=(distance-2000)/20000,w=u*u*(3-2*u)
        frame.point(p,tmp)
        farChart.x=w*farChart.x+(1-w)*(tmp.x+offset.x)
        farChart.z=w*farChart.z+(1-w)*(tmp.z+offset.y)
        const angle=farChart.angle-chart.angle
        farChart.angle=chart.angle+w*Math.atan2(Math.sin(angle),Math.cos(angle))
      }
      return remote.place(region,farChart,p.x,p.z)
    }
  })
  return frame
}
