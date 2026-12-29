// B17 underbody, metres from the rear axle. Visual body-mounted shapes
// for the low-speed film. No suspension travel is claimed. The independent
// hubs are rigged to their respective steered uprights in stage.js.
import {box,disk,H,PI,panel,rod} from './kit.mjs'
export function linerBack(parent,finish,x,z,low){
  // Cap the inboard return only down to the splash guard, leaving a
  // continuous band of daylight from the floor to the undertray.
  const n=low?18:34
  const profile=[]
  for(let i=0;i<=n;i++){
    const a=-.534+(PI+1.068)*i/n
    profile.push([.358*Math.cos(a),.355+.358*Math.sin(a)])
  }
  panel(parent,finish,profile,.027,low?0:.002,[x-.0135,0,z],[0,H,0])
}
export function runningGear(body,finish,low){
  const r=low?0:.006
  // Underfloor pan, engine splash guard, rear load floor.
  box(body,finish,[1.33,.135,2.03],[0,.205,-1.285],.032)
  box(body,finish,[.894,.132,.958],[0,.219,-2.758],.046)
  box(body,finish,[.791,.137,.85],[0,.318,.234],.049)
  // Fixed cross-member with two trailing arms and inboard ends of the
  // stub axles. The tyre, knuckle and the stationary liner remain distinct.
  box(body,finish,[1.134,.069,.094],[0,.251,-.229],r)
  box(body,finish,[1.137,.023,.124],[0,.218,-.232],r)
  for(const s of [-1,1]){
    box(body,finish,[.075,.074,.512],[s*.557,.252,-.193],r,[-.109,0,0])
    disk(body,finish,.056,.104,[s*.551,.226,-.43],[0,0,H],low?12:26)
    disk(body,finish,.072,.129,[s*.61,.313,0],[0,0,H],low?14:28)
    rod(body,finish,.034,[s*.559,.262,-.018],[s*.584,.313,0],low?7:12)
    rod(body,finish,.027,[s*.558,.266,.02],[s*.501,.586,.124],low?7:12)
    // Front lower arms converge at the inner side of the steered hub.
    const end=[s*.629,.261,-2.70],arm=[s*.506,.229,-2.70]
    for(const z of [-2.492,-2.865])rod(body,finish,.025,[s*.301,.211,z],arm,low?7:14)
    rod(body,finish,.024,arm,end,low?8:14)
    rod(body,finish,.022,[s*.358,.315,-2.702],[s*.659,.313,-2.70],low?8:14)
    disk(body,finish,.039,.068,end,[0,0,H],low?10:20)
  }
}
