import * as T from 'three'
import {boom} from './orbit.js'
import {local,rad,ease,lerp} from '../model/vehicle.js'
import {mirror,eyeAt,hub} from '../model/optics.js'
const V=T.Vector3
export const fixedShots=['driver','right','wheel','tire','front','top']
export const names={film:'跟随示范',driver:'驾驶位',right:'右后视镜',left:'左后视镜',center:'中央后视镜',backup:'倒车影像',
  wheel:'方向盘',tire:'右后轮',front:'车头',orbit:'自由环绕',top:'正俯视',intro:'车外全景',end:'入库检查'}
export function shotFor(f){
  if(f.director)return f.director
  const t=f.t
  return t<3.6?'intro':t<5.3?'driver':t<9.1?'right':t<12.85?'wheel':t<14.5?'right':
    t<20.1?'front':t<23.9?'top':t<26.98?'wheel':t<28.4?'tire':t<29.91?'driver':t<32?'backup':t<34.42?'top':'end'
}
export function viewOf(f,key='film',opts={},room=null){
  const directed=key==='film'
  if(directed)key=shotFor(f)
  const v=(x,y,z)=>new V(...local(f,x,z,y)),a=eyeAt(opts)
  const eye=v(a.x,a.y,a.z)
  const center=v(0,.68,-1.22)
  const cam=(pos,at,fov,extra={})=>{
    if(f.pitch&&(extra.inside||extra.flipped||key==='tire'))
      extra.up=v(0,1,0).sub(v(0,0,0)).toArray()
    return {key,pos,at,fov,...extra}
  }
  if(['right','left','center'].includes(key)){
    const g=mirror(key,opts),at=v(...g.center.toArray())
    return cam(eye,at,(key==='center'?7.2:5.86)*1.56/eye.distanceTo(at),{inside:true,glass:key})
  }
  const lens=f.lenses?.[key]
  if(lens){
    const {pos,at,fov=45,...settings}=lens
    return cam(new V(...pos),new V(...at),fov,settings)
  }
  switch(key){
    case 'intro':{
      const k=ease(f.t/3.72)
      return cam(new V(-3.66+.52*k,2.217-.157*k,-4.967+.26*k),new V(1.69,.501,-.01),53)
    }
    case 'shoulder':{
      const rot=f.shoulder??-1.73
      return cam(eye,v(a.x+Math.sin(rot),a.y-.131,a.z-Math.cos(rot)),60,{inside:true})
    }
    case 'driver':{
      const rot=(opts.head??(f.head||0))*1.06
      if(directed&&f.steerView)return cam(eye,v(a.x+Math.sin(rot),a.y-.365,a.z-Math.cos(rot)),68,{inside:true})
      return cam(eye,v(a.x+Math.sin(rot),a.y-.141,a.z-Math.cos(rot)),64,{inside:true})
    }
    case 'wheel':return cam(v(a.x+.038,1.194,-1.299),v(hub[0]+.04,hub[1]-.009,hub[2]-.037),49,{inside:true})
    case 'tire':return cam(v(1.36,.333,.992),v(.774,.252,.001),41)
    case 'backup':return cam(v(0,.826,1.023),v(0,.015,1.784),105,{flipped:true})
    case 'front':{
      const k=ease((f.t-13.9)/5.9)
      return cam(new V(-.32+.49*k,1.88-.13*k,-4.596),new V(3.957,.513,-4.397),51)
    }
    case 'quarter':return cam(v(3.62,1.015,-5.732),v(.385,.731,-2.18),34)
    case 'end':return cam(new V(-3.8+ease((f.t-32)/6)*.737,1.31,-3.56),new V(0,.76,1.65),41)
    case 'top':return cam(new V(2.32,17,-.42),new V(2.32,0,-.42),39,{up:[0,0,-1],orthographic:12.43,cut:true})
    case 'orbit':{
      const elevation=opts.elevation??.235,d=opts.distance??6,angle=opts.azimuth??2.42,r=Math.cos(elevation)*d
      const at=opts.target?.clone()||center
      if(room){
        const {pos,cut,lifted,scale}=boom(f,at,angle,elevation,d,room)
        // Keep the plane through the target the same size when retracting.
        const fov=360/Math.PI*Math.atan(Math.tan((opts.fov??48)*Math.PI/360)*scale)
        return cam(pos,at,fov,{cut,lifted})
      }
      return cam(at.clone().add(new V(Math.sin(angle)*r,d*Math.sin(elevation),Math.cos(angle)*r)),at,opts.fov??48,{cut:d*Math.sin(elevation)>.1+1.79})
    }
    default:throw Error('Unknown camera '+key)
  }
}
