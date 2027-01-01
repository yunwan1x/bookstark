import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {flightdeck} from './src/render/flightdeck.js'
    export {createCabinDaylight} from './src/render/cabin-daylight.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty','.svg':'empty'}
})
const {T,flightdeck,createCabinDaylight}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y)

function fixture(t,model){
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const gradient=()=>({addColorStop(){}})
  const context=()=>new Proxy({keyLayout:null,airbus:false,getImageData:()=>({data:[]}),
    createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>k in o?o[k]:()=>{}})
  globalThis.document={createElement:()=>({getContext:context})}
  const a=createFlight('takeoff',{model}),s=a.system,d=s.instruments
  const panels=[],gauge={}
  const input={hide(){},project(){},register:wide=>(parent,x,y,z,w,h,key)=>{
    // CDU and route progress displays have independent atlases.
    if(/^screen:(pfd|nd|engines|status)$/.test(key))panels.push({wide,parent,key})
  }}
  const deck=flightdeck(gauge,{}, {},input,(_,options)=>new T.MeshStandardMaterial(options))
  const sampler=createCabinDaylight(),plane=new T.Group(),source=new T.Vector3(1,0,0)
  let scene,camera
  const renderer={domElement:{clientWidth:1672,clientHeight:941},clearDepth(){},render(world,eye){
    scene=world
    camera=eye
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
  }}
  function draw(mode,weather='sunset',through=1,motion){
    const sky=weather&&sampler.sample(weather==='night'?{}:null,null,plane,source,
      {through,high:1,contact:1-through,ramp:0},weather==='day')
    deck.lighting(weather||'day',model)
    deck.select(mode)
    deck.optics(renderer.domElement,motion)
    deck.draw(renderer,a,sky)
    const windscreen=scene.getObjectByName('Flight deck laminated glass')
    assert.ok(windscreen.visible&&!windscreen.material.depthWrite)
    const values=windscreen.material.uniforms
    assert.equal(values.screens.value.image,gauge)
    assert.equal(values.airbus.value,+(model==='a380'))
    for(const [i,key] of ['dimPfd','dimNd','dimSys'].entries()){
      near(values.levels.value.getComponent(i),s.bus?s.lamps*d[key]:0)
    }
    const wide=mode!=='pilot',panes=[]
    for(const group of panels.filter(p=>p.wide===wide)){
      const face=group.parent.children.find(o=>o.material?.map?.image===gauge)
      const pane=group.parent.children.find(o=>o.material?.uniforms?.panelBeam)
      const channel=group.key==='screen:pfd'?'dimPfd':group.key==='screen:nd'?'dimNd':'dimSys'
      assert.ok(face&&pane,group.key)
      near(face.material.color.r,s.bus?s.lamps*d[channel]:0)
      // Check the rendered atlas cutout independently from the button.
      // Fitting only the glass would still stretch the PFD in full-deck
      // and magnified views with their narrower shared bezels.
      const {position,uv}=face.geometry.attributes
      const sx=(position.getX(1)-position.getX(0))/(uv.getX(1)-uv.getX(0))/2130
      const sy=(position.getY(2)-position.getY(0))/(uv.getY(2)-uv.getY(0))/404
      assert.ok(Math.abs(sx/sy-1)<1e-5,group.key+' gauge aspect')
      assert.ok(pane.renderOrder>face.renderOrder&&!pane.material.depthWrite)
      panes.push(pane)
    }
    assert.equal(panes.length,wide?6:4)
    assert.equal(new Set(panes.map(p=>p.material)).size,1)
    return {scene,camera,panes,u:panes[0].material.uniforms}
  }
  return {s,d,plane,source,draw}
}

for(const model of ['b748','a380']){
  test(model+' panel coating and glass share the local sun while the displays keep their own power and dimmers',t=>{
    const {s,d,plane,source,draw}=fixture(t,model)
    Object.assign(d,{dimPfd:.64,dimNd:.27,dimSys:.42,overhead:.51,dome:0,flood:0})
    s.lamps=.73
    const {scene,u}=draw('ceiling')
    const plates=new Set()
    scene.traverseVisible(({material:m})=>{
      if(m?.customProgramCacheKey?.().endsWith('-overhead-spill'))plates.add(m)
    })
    assert.ok(plates.size>=6)
    for(const plate of plates){
      const shader={...T.ShaderLib.standard,uniforms:{}}
      plate.onBeforeCompile(shader)
      for(const key of ['panelBeam','panelTint','panelLamps'])assert.equal(shader.uniforms[key],u[key])
      assert.equal(shader.uniforms.airbusDeck,u.airbus)
      assert.match(shader.fragmentShader,/sampledDiffuseColor\.rgb[\s\S]*paintMask\*coatColor/)
      assert.match(shader.vertexShader,/vNormalMapUv\*=/)
    }
    const beam=u.panelBeam.value,tint=u.panelTint.value,lamps=u.panelLamps.value
    const warm=tint.b
    near(beam.x,1)
    near(beam.w,.9)
    assert.equal(u.airbus.value,+(model==='a380'))
    plane.rotation.y=Math.PI
    draw('wide','sunset',.25)
    near(beam.x,-1)
    near(beam.w,.225)
    // Match total illumination on the lining. A flood strip under the
    // glareshield must still produce less diffuse ceiling light than a dome.
    const hemi=scene.children.find(o=>o.isHemisphereLight)
    d.dome=.5
    draw('wide','night',0)
    const broad=hemi.intensity,lining=u.strength.value
    d.dome=0
    d.flood=.75
    draw('wide','night',0)
    near(u.strength.value,lining)
    assert.ok(hemi.intensity<broad)
    assert.deepEqual(lamps.toArray(),[0,.75])
    d.dome=.75
    d.flood=.36
    draw('wide','day',0)
    near(beam.w,0)
    assert.ok(tint.b>warm)
    assert.deepEqual(lamps.toArray(),[.75,.36])
    s.bus=false
    draw('wide','night')
    assert.ok(beam.w>0&&beam.w<.3&&tint.b>tint.r)
    assert.deepEqual(lamps.toArray(),[0,0])
    s.bus=true
    plane.rotation.y=0
    source.set(0,0,1)
    draw('wide','day')
    near(beam.w,0)
    assert.deepEqual(lamps.toArray(),[.75,.36])
    draw('wide',null)
    assert.deepEqual(beam.toArray(),[0,1,0,0])
  })
}

test('head translation slides the reflected side windows across both stations without altering the display atlas',t=>{
  const {draw}=fixture(t,'b748')
  const positions=(mode,x)=>{
    const {camera,panes}=draw(mode,'sunset',1,{x,y:0,forward:0})
    assert.match(panes[0].material.vertexShader,/reflect\(point\.xyz-cameraPosition,/)
    assert.match(panes[0].material.fragmentShader,/glaze=min\(\.073,/)
    return panes.map(pane=>{
      const point=pane.getWorldPosition(new T.Vector3())
      const normal=pane.getWorldDirection(new T.Vector3())
      const ray=point.clone().sub(camera.position).reflect(normal)
      assert.ok(ray.z>0)
      const station=mode==='pilot'?point.x*.55-268:point.x
      return station+1100*ray.x/ray.z
    })
  }
  for(const mode of ['wide','pilot']){
    const left=positions(mode,-.028),right=positions(mode,.028)
    const shift=left[0]-right[0]
    assert.ok(shift>25)
    for(let i=1;i<left.length;i++)near(left[i]-right[i],shift)
  }
})
