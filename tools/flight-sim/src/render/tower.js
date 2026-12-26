import * as T from 'three'
import {mesh} from './primitives.js'
import {structural,surfaceBatch} from './structures.js'
import {cladding,panel} from './airside.js'

export function controlTower(root,x,z,parts,materials,dusk,shadow) {
  const {solids,beams,lights,bulbs,shade}=parts
  const skin=surfaceBatch(),cab=surfaceBatch(),workshop=surfaceBatch()
  const ivory=0xe3e6e4,grey=0x9ba5a9,navy=0x425462,steel=0x717a7d
  const rad=i=>i*Math.PI/12
  const point=(r,h,i)=>[x+r*Math.cos(rad(i)),h,z+r*Math.sin(rad(i))]
  const beam=(a,b,width,color=grey)=>beams.push([a,b,width,color])
  // The body is circular. The outward raked glazing has discrete flat panes.
  const levels=[
    [0,13.8],[5,13.2,0xc2c4c3],[6.1,11.4,grey],[9.65,11.2,ivory,'cab'],
    [10.15,11.55,steel],[10.61,11.55,ivory],[11.6,10.65,0xbac0c7],
    [51.8,7.7,ivory,'shaft'],[57.1,7.35,0xc6cacc,'shaft'],
    [58,7.35,navy],[58.76,8.5,grey],[61.7,11.15,0xbbc1c6],[62.3,11.35,ivory],
    [63.85,11.5,steel],[64.42,11.9,ivory],[67.96,12.32,0xb6c9cc,'cab'],
    [68.48,12.55,grey],[69.55,12.8,ivory],[71.5,13.28,grey],[72.7,15.52,0xb9bdb9],
    [73.3,15.52,ivory],[73.7,12.65,steel],[74.15,12.65,navy],[81.34,16.15,ivory,'cab'],
    [81.8,17.3,0x5b646c],[82.3,17.52,steel],[83.4,17.52,ivory],[83.9,14.1,grey],
    [84.6,11.25,ivory],[86.8,9.86,0xb7babe],[87,.01,grey]]
  for(let i=0;i<24;i++){
    for(let j=1;j<levels.length;j++){
      const [h,r]=levels[j-1],[top,r2,col,type]=levels[j]
      const glass=type==='cab'
      const slope=Math.atan2(r-r2,top-h)
      const n=k=>[Math.cos(slope)*Math.cos(rad(k)),Math.sin(slope),Math.cos(slope)*Math.sin(rad(k))]
      const tiles=glass?4:6,u=(i%tiles)/tiles,w=u+1/tiles
      const v=type==='shaft'&&h>50?.86:0
      const tint=new T.Color(col).multiplyScalar(glass?.72+.56*Math.sin(i*2.67)**2:1)
      const uv=panel(type||'roof',w,v,u,type==='shaft'&&h<50?.86:1)
      // Outward winding also allows the shadow pass to see the correct side.
      const sheet=glass?cab:skin
      sheet.quad(point(r,h,i+1),point(r,h,i),point(r2,top,i),point(r2,top,i+1),tint,
        uv,glass?undefined:[n(i+1),n(i),n(i),n(i+1)])
    }
    for(const [r,h,r2,y] of [[12.71,73.74,16.33,81.7],[11.99,64.3,12.48,68.12],[11.51,6,11.34,9.8]]){
      beam(point(r,h,i),point(r2,y,i),.17,0x56616a)
    }
    for(const [r,h] of [[15.35,73.27],[14.41,83.88]]){
      for(const k of [i,i+.5])beam(point(r,h,k),point(r,h+1.37,k),.077)
      for(const dy of [.3,.78,1.35])beam(point(r,h+dy,i),point(r,h+dy,i+1),.071,ivory)
    }
    for(const h of [20.6,30.8,41.3,51.8]){
      const r=10.73-(h-11.6)*.0734
      beam(point(r,h,i),point(r,h,i+1),.076,steel)
    }
    if(i%6===0) {
      beam(point(10.78,11.45,i),point(7.63,57.5,i),.34,0xc9cfd0)
      for(let h=12;h<54;h+=3){
        const r=10.84-(h-11.6)*.0734
        beam(point(r,h,i-.066),point(r,h,i+.066),.13)
      }
    }
    if(i%3===0) {
      const h=2+(i*3%7)*.66
      const [ax,y,az]=point(10.14,86,i)
      solids.push([ax,y+h/2-.31,az,.16,h+.75,.16,steel],[ax,y+h,az,.19,1,.19,ivory])
      if(i%2===0)bulbs.push([ax,y+h+.52,-az,0xff4126,.98])
      beam(point(11.25,62.2,i),point(15.48,72.75,i),.29,grey)
    }
    if(dusk&&i%3!==0){
      const [ax,y,az]=point(13.47,75.7,i+.5)
      lights.push([ax,y,az,2.2,.13,.16,i%2?0xffd194:0xbad9e6,-rad(i+6.5)])
    }
  }
  // Open lattice, communications masts, radome and obstacle beacons.
  for(let i=0;i<3;i++){
    const k=i*8
    beam(point(1.58,86.65,k),point(.48,99.3,k),.21,steel)
    for(let h=87;h<98;h+=2){
      const r=1.58-(h-87)*.089
      beam(point(r,h,k),point(r-.18,h+2,k+8),.102,grey)
      beam(point(r,h,k),point(r,h,k+8),.133,steel)
    }
  }
  for(let i=0;i<5;i++)solids.push([x,100+i*2,z,.4,2,.4,i%2?ivory:0xa13d35])
  solids.push([x,98.8,z,5.7,.46,.68,ivory],[x,99.5,z,5.64,.19,.35,steel],
    [x+4,88,z-4,3.75,2.6,3.75,grey],[x-4,89,z+4,2.3,4.1,2.4,grey])
  structural(mesh(root,new T.SphereGeometry(3.05,24,12),new T.MeshStandardMaterial({color:0xe4e1d6,roughness:.6}),x+4,90.69,z-4))
  lights.push([x,109,z,.54,.7,.54,0xff352a])
  bulbs.push([x,109,-z,0xff2210,1.62])
  for(const [dx,dz,w,d,h] of [[-4,-20,49,18,9.4],[4,14,33,8,5.65],[-15,-7,10,16,7.66]]){
    const p=(u,v,y)=>[x+dx+u*w,y,z+dz+v*d]
    const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4],count=Math.max(1,Math.round((i%2?d:w)/32))
      for(let j=0;j<count;j++){
        const q=(n,y)=>p(a[0]+(b[0]-a[0])*n/count,a[1]+(b[1]-a[1])*n/count,y)
        workshop.quad(q(j,0),q(j+1,0),q(j+1,h),q(j,h),0xffffff,panel('services'))
      }
    }
    solids.push([x+dx,h,z+dz,w+.65,.38,d+.65,0x757c83],[x+dx,h+.24,z+dz,w+.39,.19,d+.39,ivory])
    for(let j=0;j<3;j++){
      const [px,y,pz]=p(.27-j*.15,0,h+1.05)
      solids.push([px,y,pz,2.5,1.36,3.3,grey],[px,y+.7,pz,2.17,.14,2.75,navy])
    }
    shade.push([x+dx,z+dz,w*1.68,d*1.8])
    shadow?.quad(...corners.map(c=>p(...c,h)))
  }
  shade.push([x,z,75,72],[x,z,48,45])
  structural(mesh(root,skin.geometry(),cladding(materials.airside,.69,.045)))
  structural(mesh(root,cab.geometry(),cladding(materials.airside,.145,.27,dusk?.97:.19)))
  structural(mesh(root,workshop.geometry(),cladding(materials.operations,.52,.11,dusk?.25:0)))
}
