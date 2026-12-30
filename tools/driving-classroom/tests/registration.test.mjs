import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {cars} from '../src/model/vehicle.js'
import {plates,plateMask,registration,plateSurfaces,mountOffset} from '../src/scene/plates.js'

test('both number panels are inside the braking envelope, share one map and face out',()=>{
  for(const [key,c] of Object.entries(cars)){
    const holder=new T.Group()
    plates(holder,'coach-b17',key)
    const [front,rear]=holder.children
    assert.equal(front.userData.registration,'示C75C21')
    assert.equal(front.userData.registration,rear.userData.registration)
    const surfaces=plateSurfaces()
    for(const item of holder.children)surfaces.attach(item)
    assert.equal(front.material.map,rear.material.map)
    assert.equal(front.material.map.generateMipmaps,true)
    assert.ok(front.material.map.anisotropy>=4)
    holder.updateMatrixWorld()
    for(const face of holder.children){
      const b=new T.Box3().setFromObject(face)
      assert.ok(b.min.z>-(c.wb+c.front)&&b.max.z<c.rear)
      const sign=face===rear?1:-1
      // The rear bracket follows the measured slope of the B17 lid.
      const normal=new T.Vector3(0,0,1).transformDirection(face.matrixWorld)
      const tilt=key==='b17'&&sign===1?-.148:0
      assert.ok(normal.distanceTo(new T.Vector3(0,-Math.sin(tilt)*sign,Math.cos(tilt)*sign))<1e-6)
      if(tilt){
        assert.ok(b.min.y>.695&&b.max.y<.875)
        assert.ok(b.min.z>.922&&b.max.z<.95)
      }
      assert.ok(new T.Vector3(1,0,0).transformDirection(face.matrixWorld).x*sign>.999)
    }
    let count=0
    front.material.map.addEventListener('dispose',()=>count++)
    surfaces.dispose()
    assert.equal(count,1)
  }
})
test('glyphs, separator and continuous border survive optical minification',()=>{
  for(const id of ['coach-b17','lead','trailing','rear2','east','west']){
    const {mask,width,height,pitch}=plateMask(registration(id))
    function sample(x,y){
      return mask[Math.floor(y/pitch+height/2)*width+Math.floor(x/pitch+width/2)]
    }
    for(const x of [-mountOffset,mountOffset])for(const s of [-1,1]){
      // A 7.55 mm washer needs clearance from the embossed characters
      // on the inside. The outer border sits behind the mounting point.
      for(let k=0;k<height;k++)for(let j=0;j<width;j++){
        if(mask[k*width+j]<35)continue
        const dy=.053-s*(k+.5-height/2)*pitch
        if(dy<0)continue
        assert.ok(Math.hypot(dy,(j+.5-width/2)*pitch-x)>.0083)
      }
    }
    assert.ok(sample(-.084,0)>250)
    assert.ok(sample(-.084,.018)===0)
    for(let j=-200;j<=200;j++){
      for(const s of [-1,1])assert.ok(sample(.001*j,.059*s)>245)
    }
    for(let j=-50;j<=50;j++){
      for(const s of [-1,1])assert.ok(sample(.210*s,.001*j)>245)
    }
    for(let k=0;k<7;k++){
      const cx=(k-3)*.054+(k<2?-.01:.005)
      let ink=0
      for(let y=-45;y<=45;y++)for(let x=-22;x<=22;x++)ink+=sample(cx+.001*x,.001*y)/255
      assert.ok(ink>880&&ink<3200,'ink area mm² '+ink+' at '+k)
    }
    assert.ok(mask.some(x=>x>20&&x<229))
  }
})
