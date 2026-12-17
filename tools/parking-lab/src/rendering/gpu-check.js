// Browser-only optical bench. Render matte white circular targets where an
// independent specular ray predicts them. Locate the bright centres in the
// actual colour buffers, reversing the x axis as on the in-car displays.
import * as T from 'three'
import {mirrorGeometry,mirrorCamera,rearCamera} from '../mirrors/optics.js'
import {cars} from '../scenes/garage/layout.js'
import {makeConvex} from '../mirrors/convex.js'
import {rearPixel} from '../camera/camera.js'
import {forecast} from '../physics/motor.js'
import {corners} from '../physics/physics.js'
import {track} from './render.js'
const renderer=new T.WebGLRenderer(),convex=makeConvex(renderer)
const camera=new T.PerspectiveCamera(),metrics={}
const scene=new T.Scene()
const disc=new T.CircleGeometry(1,32),light=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})
const sizes=[new T.WebGLRenderTarget(300,264),new T.WebGLRenderTarget(624,146),new T.WebGLRenderTarget(600,330)]
function render(lens,out){renderer.setRenderTarget(out);renderer.clear();renderer.render(scene,lens)}
function read(rt){
 const w=rt.width,h=rt.height,rgba=new Uint8Array(w*h*4)
 renderer.readRenderTargetPixels(rt,0,0,w,h,rgba)
 return (x,y)=>x<0||y<0||x>=w||y>=h?0:rgba[((h-1-y)*w+(w-1-x))*4]/255
}
function add(key,value,threshold){
 const m=metrics[key]??={n:0,max:0,sumSq:0,threshold,fail:0}
 if(!isFinite(value)||value>threshold)m.fail++
 m.max=Math.max(m.max,value);m.n++;m.sumSq+=value*value
}
for(const car of cars)for(const variant of [-1,0,1]){
 const cfg={height:variant*6,seat:-variant*9,side:variant*4,mirror:Array(3).fill([variant*4,variant*-3])}
 const p={x:5,z:-4,yaw:variant+.8}
 for(const i of [0,1,2])for(const radius of (i===1?[0]:[0,1,1.2,2])){
   cfg.convex=radius>0
   const g=mirrorGeometry(p,car,cfg,i)
   const rt=i===1?sizes[1]:sizes[0],w=rt.width,h=rt.height
   const coords=[]
   scene.clear()
   for(const u of [.12,.31,.5,.69,.88])for(const v of [.17,.5,.83]){
     const x=(u-.5)*g.w,y=(.5-v)*g.h
     const pole=g.center.clone().addScaledVector(g.right,x).addScaledVector(g.up,y)
     const normal=g.n.clone()
     if(radius){
       const sphere=g.center.clone().addScaledVector(g.n,-radius)
       pole.addScaledVector(g.n,Math.sqrt(radius**2-x*x-y*y)-radius)
       normal.copy(pole).sub(sphere).normalize()
     }
     // Equal angles by construction in the plane spanned by normal and eye.
     const toEye=g.eye.clone().sub(pole).normalize()
     const outgoing=normal.clone().multiplyScalar(2*normal.dot(toEye)).sub(toEye)
     const d=variant===-1?1.2:variant===0?3.5:8
     const marker=new T.Mesh(disc,light)
     marker.position.copy(pole).addScaledVector(outgoing,d)
     marker.lookAt(pole)
     const scale=(1+d/g.eye.distanceTo(g.center)+(radius?2*d/radius:0))*g.h/h
     marker.scale.setScalar(3.7*scale)
     scene.add(marker);coords.push([u*w,v*h])
   }
   if(radius)convex(g,radius,rt,render)
   else render(mirrorCamera(camera,g),rt)
   const pixel=read(rt)
   for(const [u,v] of coords){
     let weight=0,X=0,Y=0
     for(let i=Math.floor(u)-14;i<=u+14;i++)for(let j=Math.floor(v)-14;j<=v+14;j++){
       const a=pixel(i,j);weight+=a;X+=(i+.5)*a;Y+=(j+.5)*a
     }
     add(radius?'convex markers':'flat markers',weight?Math.hypot(X/weight-u,Y/weight-v):1000,2)
   }
 }
}
for(const car of cars)for(const fraction of [-1,-2/3,-1/3,0,1/3,2/3,1]){
 scene.clear()
 const start={x:0,z:0,yaw:0},rt=sizes[2]
 const pts=forecast({pose:start,wheel:car.lock*fraction,gear:'R'},{obstacles:[]},car)
 const sample=[]
 for(const index of [2,3]){
   const line=pts.map(p=>corners({...car,...p})[index])
   track(scene,0xffffff,.075)(line)
   for(const pt of line.slice(1,-1)){
     const p=rearPixel(car,pt)
     if(p.depth>0&&p.u>.01&&p.u<.99&&p.v>.018&&p.v<.982)sample.push([p.u*600,p.v*330])
   }
 }
 render(rearCamera(camera,start,car),rt)
 const pixel=read(rt)
 for(const [u,v] of sample){
   let min=1000
   for(let i=Math.floor(u)-4;i<=u+4;i++)for(let j=Math.floor(v)-4;j<=v+4;j++)
     if(pixel(i,j)>.4)min=Math.min(min,Math.hypot(i+.5-u,j+.5-v))
   add('rear line coverage',min,1.5)
 }
}
for(const m of Object.values(metrics))m.rms=Math.sqrt(m.sumSq/m.n)
window.result=metrics
