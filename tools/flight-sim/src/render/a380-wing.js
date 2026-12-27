import * as T from 'three'
import {a380} from '../sim/models.js'
import {group,mesh,unlit} from './primitives.js'
import {glow,patch,mix,weld} from './airframe-geometry.js'
import {panel,rib,hinge,flexible,control,spoiler,slat,fairing} from './wings.js'

const tip=a380.span/2
export const flex380=x=>Math.max(0,(x-3)/(tip-3))**2
// x, leading-edge height and station, chord and thickness. The near-straight
// inboard trailing edge meets the swept outer wing at the flap track break.
export const wing380=[
  [0,-1.31,-12.82,20.679,2.66],[2.14,-1.27,-11.98,19.995,2.59],
  [4.63,-1.19,-10.97,19.059,2.47],[7,-1.158,-9.33,17.527,2.23],
  [9.44,-1.124,-7.49,15.733,1.961],[12,-.959,-5.56,13.988,1.682],
  [14.8,-.769,-3.45,11.974,1.393],[17.5,-.517,-1.421,10.769,1.211],
  [20.2,-.206,.612,9.457,1.052],[22.96,.104,2.69,8.233,.916],
  [25.7,.463,4.754,7.105,.794],[28.1,.817,6.561,6.334,.703],
  [30.7,1.201,8.52,5.505,.618],[33.4,1.653,10.55,4.657,.51],
  [36.1,2.121,12.586,3.795,.406],[38.5,2.555,14.395,3.021,.312],
  [tip,2.835,15.443,2.471,.248]
]

// Short upper and lower tip fences turn the flow at the square-cut tip.
function fence(half,m){
  const rows=[[-1.12,1.83,2.24,.012],[-1.03,1.54,2.42,.025],
    [-.36,.54,2.59,.059],[0,.025,2.62,.081],[.346,.189,2.55,.058],
    [1.34,.97,2.315,.023],[1.505,1.16,2.17,.01]]
  for(const sign of [-1,1]){
    mesh(half,patch(8,rows.length-1,(u,v,i,j)=>{
      const [y,front,back,w]=rows[j]
      return [tip-.081+sign*w*Math.sin(Math.PI*u)**.55,
        2.835+y,15.443+mix(front,back,u),u,v]
    },sign>0),m.fin)
  }
}

export function superWing(parent,m,side,mirror){
  const half=group(parent)
  half.scale.x=side
  for(const sign of [-1,1]){
    const surface=(mat,a,b,n)=>panel(half,mat,wing380,2.14,tip,a,b,sign,0,n)
    surface(m.leading,0,.046,8)
    surface(m.pylon,.046,.146,6)
    surface(m.wing,.146,.738,16)
    for(const u of [.046,.144,.215,.517,.734])
      panel(half,m.seam,wing380,4.28,tip,u,u+.0023,sign,sign*.006,1)
    for(const [x] of wing380.slice(2,-1)){
      panel(half,m.seam,wing380,x,x+.019,0,.046,sign,sign*.004,8)
      panel(half,m.seam,wing380,x,x+.019,.046,.146,sign,sign*.004,6)
      panel(half,m.seam,wing380,x,x+.018,.517,.738,sign,sign*.004,5)
    }
    for(const [a,b] of [[2.14,4.75],[38.5,tip]])
      panel(half,m.wing,wing380,a,b,.738,1,sign,0,5)
  }
  rib(half,m,wing380,tip,0,1,true)
  hinge(half,m,wing380,4.75,38.5,.738,true)
  const tracks=[6.08,10.32,13.68,16.49,20.553,24.14,27.66]
  for(const x of tracks)fairing(half,m,x,false,wing380)
  fence(half,m)
  weld(half)
  const controls=[]
  // Split the inboard and outboard flap runs at changes of sweep.
  // Three independent aileron panels continue the trailing edge.
  const trailing=[4.75,9.44,14.8,20.2,24.39,28.1,31.5,35,38.5]
  for(let i=1;i<trailing.length;i++){
    const left=trailing[i-1]+(i>1?.023:0)
    controls.push(control(half,m,left,trailing[i],i>5,wing380,tracks))
  }
  const brakes=[5.15,8.21,11.44,14.78,17.71,20.53,23.14,25.68,28.04]
  for(let i=1;i<brakes.length;i++)
    controls.push(spoiler(half,m,brakes[i-1]+.025,brakes[i],wing380))
  // Leave the pylon shoulders clear at the two engine stations.
  for(const [a,b] of [[5.12,9.4],[9.44,14.24],[15.33,18.63],[18.67,21.87],
    [21.91,25.15],[26.26,30.22],[30.26,34.31],[34.35,38.44]])
    controls.push(slat(half,m,a,b,wing380,flex380))
  const bend=flexible(half,m.seam,wing380,flex380,tip,mirror)
  const lamps=group(half,tip-.127,2.855,15.502)
  const nav=mesh(lamps,new T.SphereGeometry(.097,10,6),unlit(side>0?0x15ffa0:0xff1923))
  const flash=mesh(lamps,new T.SphereGeometry(.084,10,6),unlit(0xf8ffff),0,.047,.245)
  glow(nav,side>0?m.green:m.red,1.09)
  glow(flash,m.flash,1.61)
  function update(a,load){
    for(const move of controls)move(a,side,load)
    bend(load)
    lamps.position.y=2.855+load*flex380(tip-.127)
    lamps.visible=a.system.bus&&a.system.nav
    flash.visible=a.time%1.22<.065||Math.abs(a.time%1.22-.175)<.026
  }
  update.view=d=>{nav.visible=d.z<.342&&d.x*side>-.04}
  return update
}
