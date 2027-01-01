import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(n,c,next){return next(n==='three'?vendor:n,c)}})
const T=await import('three')
const {movingEnvironment}=await import('../src/scenes/highway/highway-environment.js')
const {makeSealOutdoorProjector}=await import('../src/rendering/seal-control-lights.js')
hook.deregister()
const pose={x:0,y:0,z:0,yaw:0,gradeAngle:0,bankAngle:0}
function fixture(){
  const scene=new T.Scene(),flow=new T.Group(),traffic=new T.Group(),sun=new T.DirectionalLight()
  sun.castShadow=true;scene.add(flow,traffic,sun)
  const lamps=makeSealOutdoorProjector(scene),env=movingEnvironment(true,lamps)
  const base=new T.WebGLRenderTarget(8,4),draws=[],shadows=[],sim={ego:{...pose,s:0,offset:0},traffic:[{s:1,type:'truck'}]}
  const fog=new T.FogExp2(0xb9cfe0,.00096);scene.fog=fog
  let target=base,face=3,mip=1
  const renderer={
    xr:{enabled:false},autoClear:false,coordinateSystem:T.WebGLCoordinateSystem,
    shadowMap:{enabled:true,autoUpdate:false,needsUpdate:false},
    initRenderTarget(t){assert.equal(t.width,160);assert.equal(t.height,160)},
    setRenderTarget(t,i=0,j=0){target=t;face=i;mip=j},
    getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>mip,
    render(world,eye){
      if(target!==base){
        // Windows are visible to this cube. Sampling any attached face of it
        // would create a feedback loop even when the shader weight is zero.
        assert.equal(env.uniforms.sampleReady.value,0)
        assert.equal(env.uniforms.nextLight.value,null)
        assert.equal(env.uniforms.priorLight.value,null)
      }
      const active=[sun,...(lamps.rig.visible?lamps.emitters.filter(l=>l.visible&&l.castShadow):[])]
      // Model both gates from WebGLShadowMap. The CubeCamera, render targets
      // and projector are real Three objects; this test is not GPU timing.
      if(this.shadowMap.autoUpdate||this.shadowMap.needsUpdate){
        for(const light of active){
          const s=light.shadow
          if(!s.autoUpdate&&!s.needsUpdate)continue
          s.map??=new T.WebGLRenderTarget(s.mapSize.x,s.mapSize.y,{depthTexture:new T.DepthTexture(s.mapSize.x,s.mapSize.y)})
          s.needsUpdate=false
          shadows.push({light,flow:flow.visible,traffic:traffic.visible})
        }
        this.shadowMap.needsUpdate=false
      }
      assert.ok(active.every(l=>l.shadow.map?.depthTexture),'all active shadow samplers need depth before terrain')
      draws.push({target,face,flow:flow.visible,traffic:traffic.visible,position:eye?.parent?.position.clone()})
      if(this.failAt===face&&target!==base)throw Error('interrupt a cube face')
    }
  }
  const capture=(s,near=true,compact=false)=>{sim.ego.s=s;sim.traffic[0].s=s+(near?1:300);env.capture(renderer,scene,flow,traffic,sun,sim,compact)}
  const normal=()=>{renderer.shadowMap.needsUpdate=true;renderer.render()}
  const tick=(level,x=0)=>lamps.update({...pose,x},level)
  return {scene,flow,traffic,sun,lamps,env,draws,shadows,renderer,capture,normal,tick,base,fog,sim}
}
test('compact probes publish only complete images from one road station, including after interruption',()=>{
  const {sim,draws,capture,env:{uniforms:u},renderer,base}=fixture()
  sim.network={pose:(station,offset,origin)=>({...pose,x:offset,z:origin-station})}
  capture(0,true,true)
  assert.equal(draws.length,6)
  const first=u.nextLight.value
  for(let i=0;i<3;i++){
    sim.ego.offset=1+i*.1
    capture(8+i,true,true)
    assert.equal(draws.length,8+i*2)
    assert.equal(renderer.getRenderTarget(),base)
    for(const {position} of draws.slice(-2)){
      assert.equal(position.x,1)
      assert.equal(position.z,8+i-11)
    }
    assert.equal(u.priorLight.value,first)
    if(i<2)assert.equal(u.nextLight.value,first)
  }
  const second=u.nextLight.value
  assert.notEqual(second,first)
  assert.deepEqual(draws.slice(6).map(d=>d.face),[0,2,1,3,4,5])
  assert.ok(draws.slice(6).every(d=>d.target.texture===second))
  capture(18,true,true)
  renderer.failAt=3
  assert.throws(()=>capture(19,true,true),/interrupt/)
  assert.equal(u.nextLight.value,second)
  assert.equal(u.priorLight.value,second)
  assert.equal(renderer.getRenderTarget(),base)
  renderer.failAt=-1
  capture(20,true,true)
  assert.deepEqual(draws.slice(-2).map(d=>d.face),[0,2])
  capture(20)
  assert.deepEqual(draws.slice(-6).map(d=>d.face),[0,1,2,3,4,5])
  assert.equal(u.nextLight.value,first)
  capture(28,true,true)
  capture(29,false,true)
  assert.equal(u.sampleReady.value,0)
  capture(30,true,true)
  assert.deepEqual(draws.slice(-6).map(d=>d.face),[0,1,2,3,4,5])
  assert.equal(u.nextLight.value,u.priorLight.value)
})
test('slow motorway frames finish reflection pairs without discarding half a cube on the second tick',()=>{
  const {capture,draws,env:{uniforms:u}}=fixture()
  capture(0,true,true)
  const first=u.nextLight.value
  for(let i=1;i<=3;i++){
    capture(i*8,true,true)
    assert.equal(draws.length,6+2*i)
    if(i<3)assert.equal(u.nextLight.value,first)
  }
  assert.notEqual(u.nextLight.value,first)
  capture(800,true,true)
  assert.equal(draws.length,18,'jumping to another station requires all six faces')
})

test('first near beams supply both depth maps before six cube faces; first normal/mirror paint includes traffic again',()=>{
  const {lamps,sun,draws,shadows,capture,tick,normal,env,renderer,base}=fixture()
  tick(0);normal()
  assert.ok(sun.shadow.map);assert.ok(lamps.emitters.every(l=>!l.shadow.map))
  tick(1);const start=draws.length,before=shadows.length;capture(20)
  const faces=draws.slice(start)
  assert.deepEqual(faces.map(f=>f.face),[0,1,2,3,4,5])
  assert.ok(faces.every(d=>d.target.texture===env.uniforms.nextLight.value&&!d.flow&&!d.traffic))
  assert.equal(env.uniforms.priorLight.value,env.uniforms.nextLight.value)
  assert.deepEqual(shadows.slice(before).map(h=>h.light),lamps.emitters,'do not redraw a warm sun')
  assert.ok(lamps.emitters.every(l=>l.shadow.map.width===256&&l.shadow.map.height===256&&l.shadow.needsUpdate))
  assert.notEqual(lamps.emitters[0].shadow.map,lamps.emitters[1].shadow.map)
  assert.ok(shadows.slice(before).every(h=>!h.traffic&&!h.flow))
  assert.equal(renderer.getRenderTarget(),base);assert.equal(renderer.autoClear,false)
  const after=shadows.length;normal()
  assert.deepEqual(shadows.slice(after).map(h=>h.light),[sun,...lamps.emitters])
  assert.ok(shadows.slice(after).every(h=>h.traffic&&h.flow))
  assert.ok(lamps.emitters.every(l=>!l.shadow.needsUpdate))
  // Check actual bound write targets, not just sampler/uniform alternation.
  const samples=[env.uniforms.nextLight.value]
  for(let n=1;n<=5;n++){
    const k=draws.length,count=shadows.length
    if(n===1)tick(2);if(n===3)tick(0);if(n===4)tick(1)
    capture(20+n*7)
    const six=draws.slice(k)
    assert.equal(six.length,6);assert.equal(shadows.length,count)
    assert.ok(six.every(d=>d.target.texture===env.uniforms.nextLight.value))
    assert.equal(env.uniforms.priorLight.value,samples.at(-1))
    samples.push(env.uniforms.nextLight.value);normal()
  }
  assert.notEqual(samples[0],samples[1]);for(let i=2;i<samples.length;i++)assert.equal(samples[i],samples[i-2])
})
test('out-of-range and unscheduled cubes never consume cold beam flags; ordinary paint still works first',()=>{
  const {capture,tick,normal,shadows,draws,lamps,env}=fixture()
  normal();capture(20);tick(1)
  const n=draws.length,k=shadows.length
  capture(20.1);assert.equal(draws.length,n);assert.equal(shadows.length,k)
  assert.ok(lamps.emitters.every(l=>!l.shadow.map&&l.shadow.needsUpdate))
  capture(27,false);assert.equal(env.uniforms.sampleReady.value,0);assert.equal(draws.length,n)
  normal();assert.ok(shadows.slice(k).every(h=>h.traffic))
  const k2=shadows.length;capture(27);assert.equal(shadows.length,k2)
})
test('one missing beam: failed capture restores sun/other beam, scene, cube state and correct next write target',()=>{
  const {capture,tick,normal,env,sun,lamps,renderer,flow,traffic,scene,fog,base,shadows}=fixture()
  tick(1);normal();capture(20);const first=env.uniforms.nextLight.value
  const [warm,cold]=lamps.emitters
  warm.shadow.needsUpdate=sun.shadow.needsUpdate=true;cold.shadow.map=null;cold.shadow.needsUpdate=true
  const k=shadows.length;renderer.failAt=2
  assert.throws(()=>capture(27),/interrupt/)
  assert.equal(env.uniforms.nextLight.value,first);assert.equal(env.uniforms.priorLight.value,first)
  assert.equal(flow.visible,true);assert.equal(traffic.visible,true);assert.equal(scene.fog,fog)
  assert.equal(renderer.autoClear,false);assert.equal(renderer.getRenderTarget(),base)
  assert.equal(renderer.getActiveCubeFace(),3);assert.equal(renderer.getActiveMipmapLevel(),1)
  assert.equal(sun.shadow.autoUpdate,true);assert.equal(sun.shadow.needsUpdate,true)
  assert.equal(warm.shadow.autoUpdate,false);assert.equal(warm.shadow.needsUpdate,true)
  assert.equal(cold.shadow.needsUpdate,true);assert.equal(renderer.shadowMap.needsUpdate,false)
  assert.deepEqual(shadows.slice(k).map(h=>h.light),[cold])
  delete renderer.failAt;normal();capture(27)
  assert.equal(env.uniforms.priorLight.value,first);assert.notEqual(env.uniforms.nextLight.value,first)
  assert.equal(env.uniforms.nextLight.value.generateMipmaps,true)
})
