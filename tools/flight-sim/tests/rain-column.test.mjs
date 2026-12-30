import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/rain-column.js'
    export {weatherNoise,cloudErosion} from './src/render/weather-layer.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,bottom,top,erosionAt,rainColumn,rainBank,rainIllumination,rainTransmission,cloudVisibility,
  rainExtinction,weatherNoise,cloudErosion}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const field=value=>({width:8,data:new Uint8Array(8*8*4).fill(value)})
const cube=value=>({width:2,height:2,depth:2,data:new Uint8Array(16).fill(value)})
const zero={x:0,y:0},moon=new T.Vector3(74,112,-48)
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('trilinear RG samples wrap across the half texel on all three axes',()=>{
  const volume=cube(0)
  for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
    const i=2*(x+2*(y+2*z)),value=34*x+50*y+80*z
    volume.data[i]=value
    volume.data[i+1]=255-value
  }
  const read=(x,y,z,r)=>{
    const pair=erosionAt(volume,x,y,z)
    near(pair.r,r/255)
    near(pair.g,1-r/255)
  }
  read(.25,.25,.25,0)
  read(.75,.25,.25,34)
  read(.25,.75,.25,50)
  read(.25,.25,.75,80)
  read(0,0,0,82)
  read(.375,.625,.5,34*.25+50*.75+80*.5)
  read(-1.625,1.625,-2.5,34*.25+50*.75+80*.5)
})

test('the same 3-D swell moves cloud boundaries, local visibility and direct light',()=>{
  const weather=field(128),p=new T.Vector3(350,3200,-715)
  const sample=image=>{
    const bank=rainBank(weather,p.x,p.z,p.y,image)
    const light=rainIllumination(weather,zero,p,moon,image)
    assert.equal(light.contact,bank.contact)
    assert.equal(light.density,cloudVisibility(bank,94000).density)
    return {...bank,...light}
  }
  const high=sample(cube(180)),low=sample(cube(75)),smooth=sample()
  assert.ok(high.base<smooth.base&&smooth.base<low.base)
  assert.ok(high.crest>smooth.crest&&smooth.crest>low.crest)
  assert.ok(high.contact>smooth.contact&&smooth.contact>low.contact)
  assert.ok(high.through<smooth.through&&smooth.through<low.through)
  assert.equal(low.liquid,0)
  assert.equal(low.through,1)
  assert.equal(low.density,0)
  for(const level of [0,255]){
    const map=field(level),volume=cube(level)
    for(const y of [bottom,top]){
      const bank=rainColumn(map,-4700,2300,y,volume)
      assert.ok(bank.crest>bank.base)
      assert.equal(bank.liquid,0)
      assert.equal(bank.contact,0)
    }
  }
})

test('a distant bank can block the source over a locally clear patch',()=>{
  const n=128,weather={width:n,data:new Uint8Array(n*n*4)}
  for(let y=0;y<n;y++)for(let x=7;x<=36;x++)weather.data[4*(y*n+x)]=255
  const light=x=>rainTransmission(weather,0,0,0,new T.Vector3(x,1,0))
  assert.equal(rainBank(weather,0,0,1900).liquid,0)
  assert.equal(light(0),1)
  assert.ok(light(1)<.02)
  assert.ok(light(-1)>.95)
})

test('finite light path approximates the integrated mass of a constant full-strength column',()=>{
  const weather=field(152),volume=cube(128)
  const {base,crest}=rainColumn(weather,0,0,0,volume)
  // Each smoothstep ramp contributes half its width to the integral.
  const expected=(crest-350+(350+245)/2)-(base-180+(180+230)/2)
  const depth=source=>-Math.log(rainTransmission(weather,0,0,0,source,volume))/rainExtinction
  const vertical=depth(new T.Vector3(0,1,0))
  near(vertical/expected,1,.04)
  near(depth(moon)*moon.y/moon.length(),vertical)
  near(depth(moon.clone().multiplyScalar(7)),depth(moon))
  assert.equal(rainTransmission(weather,0,0,top,moon,volume),1)
})

test('wind-relative coordinates are shared without replacing or modifying the input texture data',()=>{
  const weather=weatherNoise(),erosion=cloudErosion(32)
  const version=[weather.version,erosion.version]
  const point=new T.Vector3(4140,2920,-24500),shift={x:317,y:-519}
  const moved=point.clone().add(new T.Vector3(shift.x,0,shift.y))
  const sample=(position,wind)=>rainIllumination(weather.image,wind,position,moon,erosion.image)
  assert.deepEqual(sample(moved,shift),sample(point,zero))
  const smooth=rainColumn(weather.image,point.x,point.z,point.y)
  const bank=rainColumn(weather.image,point.x,point.z,point.y,erosion.image)
  assert.notEqual(smooth.crest,bank.crest)
  for(const y of [bottom,bank.base,bank.crest,top]){
    const a=sample(point.setY(y-.001),zero),b=sample(point.setY(y+.001),zero)
    for(const k of ['through','contact','density','high'])near(a[k],b[k],.001)
  }
  assert.deepEqual([weather.version,erosion.version],version)
  weather.dispose()
  erosion.dispose()
})
