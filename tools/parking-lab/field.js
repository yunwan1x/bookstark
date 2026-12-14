import * as T from 'three'
import {driver,transform} from './optics.js'
const palette=[[221,46,66],[19,218,138],[41,131,255],[255,200,30]]
// Sample a horizontal section through the world. The tint is projected onto
// the floor, keeping actual cars, posts and the training prop opaque.
export function makeField(scene){
  const width=224,height=156,scale=3,W=width*scale,H=height*scale
  const pixels=new Uint8Array(W*H*4)
  const mat=new T.DataTexture(pixels,W,H,T.RGBAFormat)
  mat.colorSpace=T.SRGBColorSpace
  mat.magFilter=mat.minFilter=T.LinearFilter
  const plane=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:mat,transparent:true,depthWrite:false}))
  plane.renderOrder=2
  const aim=new T.Group()
  function dot(radius,color,h){
    const mesh=new T.Mesh(new T.CircleGeometry(radius,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color}))
    mesh.position.y=h;aim.add(mesh)
  }
  dot(.158,0x102331,.012);dot(.105,0xf2fbff,.018)
  const arrow=new T.BufferGeometry()
  arrow.setAttribute('position',new T.Float32BufferAttribute([0,.023,-.54,.115,.023,-.22,-.115,.023,-.22],3))
  aim.add(new T.Mesh(arrow,new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide})))
  const ring=new T.Mesh(new T.RingGeometry(.245,.28,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffefaf,side:T.DoubleSide}))
  scene.add(plane,aim,ring)
  const classes=new Uint8Array(width*height)
  let prev='',lastLayout,lastCar
  function update(active,config,layout,car,s,bounds,see,hit){
    plane.visible=aim.visible=active
    ring.visible=!!(active&&hit)
    if(!active)return
    const eye=transform(s.pose,driver(car,config))
    aim.position.set(eye.x,car.h+.12,eye.z)
    aim.rotation.y=-s.pose.yaw-config.look
    if(hit)ring.position.set(hit.pt.x,1.97,hit.pt.z)
    const {x,z,sx,sz}=bounds
    const key=JSON.stringify([s.pose,config.currentGaze?s.wheel:0,car.rearLens,config.look,config.headPitch,config.neck,config.neckDepth,config.neckDrop,config.eyeSide,config.ipd,config.binocular,config.levelPitch,config.side,config.seat,config.height,config.fov,config.camera,config.mirrorBase,config.convex,config.radius,config.mirrorFit,config.mirror,config.cut,config.displayAspect,config.currentGaze,config.expand,bounds,s.prop])
    if(prev===key&&layout===lastLayout&&car===lastCar)return
    prev=key;lastLayout=layout;lastCar=car
    plane.position.set(x,.017,z);plane.scale.set(sx,1,sz)
    for(let j=0;j<height;j++){
      const Z=z+(.5-(j+.5)/height)*sz
      for(let i=0;i<width;i++){
        const X=x+((i+.5)/width-.5)*sx
        classes[j*width+i]=Math.abs(X)>23||Math.abs(Z)>9.1?4:see(X,Z,config.cut)
      }
    }
    // Refine only boundary cells, preserving the sharply defined apertures of
    // the mirrors and pillars without casting nine rays across every cell.
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const idx=j*width+i,kind=classes[idx]
      const refine=(j>0&&classes[idx-width]!==kind)||(i>0&&classes[idx-1]!==kind)||
        (j<height-1&&classes[idx+width]!==kind)||(i<width-1&&classes[idx+1]!==kind)
      for(let v=0;v<scale;v++){
        const y=scale*j+v, Z=z+(.5-(y+.5)/H)*sz
        for(let u=0;u<scale;u++){
          const col=scale*i+u,p=(y*W+col)*4
          let k=kind
          if(refine){
            const X=x+((col+.5)/W-.5)*sx
            k=Math.abs(X)>23||Math.abs(Z)>9.1?4:see(X,Z,config.cut)
          }
          if(k===4){pixels[p+3]=0;continue}
          const rgb=palette[k]
          pixels[p]=rgb[0];pixels[p+1]=rgb[1];pixels[p+2]=rgb[2]
          pixels[p+3]=k===0?((col+y)%23<3?104:83):k===1?111:145
        }
      }
    }
    mat.needsUpdate=true
  }
  return update
}
