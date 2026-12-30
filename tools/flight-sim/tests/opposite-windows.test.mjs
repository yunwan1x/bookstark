import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {oppositePanes,oppositeWindows} from '../src/render/opposite-windows.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {fuselage} from './src/render/fuselage.js'
    export {doubleDeck} from './src/render/a380-body.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,fuselage,doubleDeck}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function edges(pane,point){
  const y=point.y-pane.centre[1],z=point.z-pane.centre[2]
  return pane.edges.map(([a,b,c])=>a*y+b*z+c)
}

function opening(pane,point){
  const [sill,aft,rail,fore]=edges(pane,point)
  const r=pane.radius,h=Math.max(sill,rail)+r+.016,w=Math.max(aft,fore)+r+.016
  return Math.hypot(Math.max(h,0),Math.max(w,0))+Math.min(Math.max(h,w),0)-r
}

// Scalar reference for the outward root. Exercise oblique rays, which
// distinguish the two curved panes from a single vertical wall.
function crossing(pane,start,travel){
  const {centre,slope:[sy,sz],curve:[a,b,c],bow:[d,e,f,g]}=pane
  const {y:u,z:v}=travel,y=start.y-centre[1],z=start.z-centre[2]
  const A=a*u*u+b*u*v+c*v*v
  const B=Math.abs(travel.x)-u*(sy+2*a*y+b*z)-v*(sz+b*y+2*c*z)
  const C=Math.abs(start.x)+centre[0]+sy*y+sz*z+a*y*y+b*y*z+c*z*z
  const rate=Math.sqrt(B*B-4*A*C)
  const t=B>=0?2*C/(B+rate):(B-rate)/(2*A)
  const h=y+t*u,w=z+t*v
  const bow=d*h**3+e*h*h*w+f*h*w*w+g*w**3
  const dy=3*d*h*h+2*e*h*w+f*w*w,dz=e*h*h+2*f*h*w+3*g*w*w
  return t+bow/Math.max(.08,rate-u*dy-v*dz)
}

for(const wide of [false,true]){
  const model=wide?'a380':'b748',cols=wide?10:6,rows=wide?6:4
  const m=new Proxy({},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial({side:T.DoubleSide})})
  const body=(wide?doubleDeck:fuselage)(new T.Group(),m)
  body.updateMatrixWorld(true)
  const part=k=>body.children.find(o=>o.material===m[k])
  const glass=part('glass'),{position,normal}=glass.geometry.attributes
  const index=(pane,i,j)=>pane*(cols+1)*(rows+1)+j*(cols+1)+i
  const read=(attr,i)=>new T.Vector3().fromBufferAttribute(attr,i)
  const shift=wide?new T.Vector3(0,-.17,30.48):new T.Vector3(0,-1.827,30.62)
  const deck=(n,i=cols/2,j=rows/2)=>read(position,index(n,i,j)).add(shift)
  const panes=oppositePanes(wide)

  test(model+' opposite glazing follows the physical sill, posts and curved face in deck metres',()=>{
    for(const first of [0,3])for(const [k,pane] of panes.entries()){
      const n=first+1+k
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const hit=deck(n,i,j),start=hit.clone().setX(-hit.x)
        const axis=new T.Vector3(Math.sign(hit.x),0,0)
        const residual=Math.abs(crossing(pane,start,axis)-2*Math.abs(hit.x))
        assert.ok(residual<(wide?.007:.017),model+' pane '+n+' lateral error '+residual)
        const line=edges(pane,hit)
        const edge=j===0?0:i===cols?1:j===rows?2:i===0?3:-1
        if(edge!==-1&&(i&&i<cols||j&&j<rows))assert.ok(Math.abs(line[edge])<.0025)
      }
      const eye=first?0:3
      const start=deck(eye).addScaledVector(read(normal,index(eye,cols/2,rows/2)),-.023)
      for(const i of [cols/2-1,cols/2,cols/2+1]){
        const target=deck(n,i)
        const travel=target.clone().sub(start).normalize()
        const t=crossing(pane,start,travel)
        assert.ok(t>.1&&t<7)
        const predicted=start.clone().addScaledVector(travel,t)
        assert.ok(predicted.distanceTo(target)<.03)
        assert.ok(opening(pane,predicted)<-.055)
      }
      const post=deck(first+1,cols).lerp(deck(first+2,0),.5)
      assert.ok(opening(pane,post)>.025)
    }
    const shader=oppositeWindows(wide)
    assert.match(shader,/vec2 farWindow\(vec3 start,vec3 travel,float width\)/)
    assert.equal((shader.match(/farPane\(start,travel,width,/g)||[]).length,2)
    assert.match(shader,/start\.x\*travel\.x>=0\./)
    assert.match(shader,/return vec2\(1\.,7\.\)/)
    assert.doesNotMatch(shader,/texture2D|NaN|undefined|Infinity/)
    for(const pane of panes)assert.ok(shader.includes(pane.centre[0].toFixed(5)))
  })

  if(wide)test('A380 upper aft post leans forward, and the rubber captures the rounded glass on both sides',()=>{
    const frame=part('frame'),seal=part('carbon'),hull=part('body')
    for(const n of [2,5]){
      const top=deck(n,cols,rows),base=deck(n,cols,0)
      assert.ok(top.z<base.z-.18)
      assert.ok(opening(panes[1],new T.Vector3(0,1.8,-1.08))>.09)
      assert.ok(opening(panes[1],new T.Vector3(0,1.25,-1.24))<-.08)
      for(const i of [0,cols])for(const j of [0,rows]){
        const p=read(position,index(n,i,j)),side=Math.sign(p.x)
        const axis=new T.Vector3(-side,0,0)
        const ray=new T.Raycaster(p.clone().addScaledVector(axis,-.06),axis,0,.14)
        const trim=ray.intersectObjects([frame,seal])[0],skin=ray.intersectObject(hull)[0]
        assert.ok(trim&&trim.distance<.06,'glass corner must tuck under the lip')
        assert.ok(skin&&skin.distance>.066,'face must remain above the outer skin')
      }
      const eye=read(position,index(n,cols/2,rows/2))
      const axis=read(normal,index(n,cols/2,rows/2))
      const ray=new T.Raycaster(eye.addScaledVector(axis,.04),axis.negate(),0,.08)
      assert.equal(ray.intersectObjects([frame,seal]).length,0)
    }
  })
}
