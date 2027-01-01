import test from 'node:test'
import assert from 'node:assert/strict'
import {attitudePixels} from './deck-attitude.mjs'

async function fixture(model,fx=1,fy=1,dpr=1){
  const airbus=model==='a380',width=222*dpr,height=202*dpr
  const data=new Uint8ClampedArray(width*height*4)
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=(i+.5)/dpr-110,y=(j+.5)/dpr-104,k=(j*width+i)*4
    const inView=airbus?Math.hypot(x/fx,y/fy)<55:
      Math.abs(x/fx)<57&&y/fy>=-57&&y/fy<55
    if(inView){
      const sky=airbus?[22,126,192]:[28,96,189]
      const ground=airbus?[167,111,64]:[150,73,39]
      data.set(y<0?sky:ground,k)
    }
    if(airbus&&Math.abs(x)<5){
      if(y< -56&&y> -66)data.set([255,218,78],k)
      if(y>55&&y<68)data.set([116,223,249],k)
    }
  }
  const viewport=[222,202],displays=[{id:'pfd',full:true,rect:[0,0,...viewport]}]
  return (await attitudePixels({raster:{data,width,height},viewport,displays,model}))[0]
}

test('attitude area excludes yellow bank and cyan heading symbols while retaining raw dimensions',async()=>{
  for(const dpr of [1,2]){
    const disc=await fixture('a380',1,1,dpr)
    assert.ok(disc.raw[1]>disc.height+6*dpr)
    assert.deepEqual([disc.width,disc.height],[110*dpr,110*dpr])
    assert.ok(disc.readable)
    const rect=await fixture('b748',1,1,dpr)
    assert.deepEqual([rect.width,rect.height],[114*dpr,112*dpr])
    assert.ok(rect.readable)
  }
})

test('both measurement paths reject squeezed, underfilled, or absent attitude windows',async()=>{
  for(const model of ['a380','b748']){
    for(const [x,y] of [[.77,1],[1,.8],[.46,1],[.63,.63],[0,0]]){
      const sample=await fixture(model,x,y)
      assert.equal(sample.readable,false,[model,x,y].join(' '))
    }
  }
})
