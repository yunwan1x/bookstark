import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {car} from '../src/render/terminal-traffic.js'
const vendor=resolve('../../static/vendor/three/0.185.1/three.module.min.js')
const bundle=await build({entryPoints:['src/render/road-car.js'],bundle:true,platform:'node',
  format:'esm',write:false,alias:{three:vendor}})
const model=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const taxi=car({hk:true},0,105,Math.PI/2,0,true)
function parts(name,spec=taxi){
  const g=model.panels()
  model[name](g,spec)
  return g.layers
}
const points=({p})=>Array.from({length:p.length/3},(_,i)=>p.slice(3*i,3*i+3))
const sides=[-1,1]
const max=(pts,n)=>Math.max(...pts.map(p=>p[n]))
test('R21 • the deck rolls into bowed end panels, shared shoulder edges have no open seams',()=>{
  const {p,ix}=parts('body').get('paint')
  const key=i=>p.slice(i*3,i*3+3).map(v=>Math.round(v*1e5)).join('/')
  const edges=new Map()
  for(let i=0;i<ix.length;i++){
    const a=ix[i],b=ix[i%3===2?i-2:i+1],k=[key(a),key(b)].sort().join('|')
    edges.set(k,edges.has(k)?0:Math.max(p[3*a+1],p[3*b+1]))
  }
  assert.ok(Math.max(...edges.values())<.68)
  const pts=points({p})
  for(const s of sides){
    const cap=pts.filter(([x])=>s*x>2.1).map(([x,y,z])=>[s*x,y,z])
    const nose=max(cap.filter(([,y,z])=>Math.abs(z)<.04&&y<.69),0)
    assert.ok(nose-max(cap.filter(([,y,z])=>Math.abs(z)>.68),0)>.03)
    assert.ok(nose-max(cap.filter(([,y,z])=>Math.abs(z)<.04&&y>.74),0)>.014)
  }
})
function shader(id,level=1,night=false,spin){
  const source={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>\n#include <project_vertex>',
    fragmentShader:'#include <opaque_fragment>'}
  model.finish(id,night,level,null,null,spin).onBeforeCompile(source)
  return source
}
test('R22 • tyre loading follows rotation and the shadow stays centred on all four contact patches',()=>{
  const layers=parts('wheels')
  assert.ok(max(points(layers.get('wheels')),2)>.87)
  assert.ok(max(points(layers.get('paint')),2)<.89)
  for(const x of [-1.325,1.367])for(const s of sides){
    const tread=points(layers.get('rubber')).filter(([u,y,z])=>Math.abs(u-x)<.07&&s*z>0&&y<.009)
    assert.ok(tread.some(([u])=>u>x+.05)&&tread.some(([u])=>u<x-.05))
    assert.ok(tread.every(([u,,z])=>Math.hypot((Math.abs(u-.021)-1.346)*.82,Math.abs(z)-.746)<.089))
  }
  assert.match(model.shadowSource,/mix\(\.745\*shade,\.98,contact\)/)
  const code=shader('rubber',1,false,{value:.5})
  assert.match(code.vertexShader,/roll\*[\s\S]*transformed.y=max\(0\./)
  assert.match(code.fragmentShader,/smoothstep.*tyreHeight/)
  assert.match(shader('wheels').vertexShader,/tyreHeight=transformed.y/)
})
test('R23 • reflections use terminal axes and the actual lamps of each deck',()=>{
  for(const [level,lights] of [[0,[3.623,10.93,28.8,40.8]],[1,[4.561,99.27,104.51,109.51]],[2,[5.395,97.75,101.675,105.998]]]){
    const {vertexShader,fragmentShader}=shader('paint',level)
    assert.match(vertexShader,/deckPoint=\(instanceMatrix/)
    assert.match(vertexShader,/deckAxis=modelMatrix/)
    for(const n of lights)assert.ok(fragmentShader.includes(String(n)))
    assert.match(fragmentShader,/fwidth\(hit.y\)/)
    assert.doesNotMatch(fragmentShader,/sin\(|fract\(|undefined/)
    assert.doesNotMatch(shader('rubber',level).fragmentShader,/deckPoint/)
  }
})

test('R24 • all six curved panes have independent UV borders and different front and rear transmission',()=>{
  const {p,c,uv}=parts('glass').get('glass')
  assert.equal(uv.length,p.length/3*2)
  assert.ok(uv.every(t=>t>=-1e-8&&t<=1.00000001))
  const tints=[]
  for(let i=0;i<uv.length;i+=2)if(Math.abs(uv[i])+Math.abs(uv[i+1])<1e-8)tints.push(c[i/2*3])
  assert.equal(tints.length,6)
  assert.ok(new Set(tints).size>=3)
  const code=shader('glass')
  assert.match(code.vertexShader,/glazing=uv/)
  assert.match(code.fragmentShader,/diffuseColor.a=clamp.*tint.*fresnel.*band.*frit/)
  assert.doesNotMatch(shader('paint').fragmentShader,/glazing/)
})
test('R25 • interior surfaces enclose the cabin without blocking the driver or washing out the window',()=>{
  const pts=points(parts('cockpit').get('trim'))
  const dash=pts.filter(([x,y,z])=>x>.7&&Math.abs(z)>.66&&y>.9)
  assert.ok(dash.length>6)
  assert.ok(max(dash,1)<1.01)
  const cowl=pts.filter(([x,y,z])=>x>.64&&x<.81&&y>1.061&&z>.22)
  assert.ok(cowl.length>=8)
  const liner=pts.filter(([x,y,z])=>y>1.39&&Math.abs(z)>.66)
  assert.ok(liner.some(([x])=>x<-.65)&&liner.some(([x])=>x>.25))
  for(const sign of sides){
    const window=pts.filter(([x,y,z])=>x>.095&&x<.43&&sign*z>.25&&y>1.04&&y<1.33)
    assert.equal(window.length,0)
  }
})

test('R26 • four raised grips follow curved doors and both mirrors have separate painted backs',()=>{
  const a=parts('doors'),trim=points(a.get('trim')),paint=points(a.get('paint'))
  for(const s of sides){
    const back=paint.filter(([,y,z])=>y>.94&&z*s>.85)
    assert.ok(back.length>60&&max(back,0)>.91)
    for(const x of [-.966,.05]){
      const grip=trim.filter(([u,y,z])=>Math.abs(u-x)<.12&&y>.7&&y<.846&&s*z>.86)
      assert.ok(grip.some(([,y,z])=>s*z>.89))
      assert.ok(grip.some(([,y,z])=>s*z<.878))
    }
  }
})

test('R27 • headlamp lenses bulge, grille rail stands proud, lower intake is set back from fog lamp lenses',()=>{
  const lamps=parts('lamps'),trim=points(lamps.get('trim'))
  const lens=points(lamps.get('optics')).filter(([x,y,z])=>x>2.25&&z>.4&&z<.62)
  assert.ok(max(lens.filter(([,y])=>y>.61&&y<.67),0)-max(lens.filter(([,y])=>y<.565),0)>.008)
  assert.ok(trim.filter(([x,y,z])=>x>2.29&&y>.57&&y<.71&&Math.abs(z)>.16).length>=12)
  const lower=points(parts('valance').get('trim')).filter(([x,y])=>x>2&&y<.36)
  for(const s of sides)assert.ok(max(lower.filter(([,y,z])=>s*z>.55),0)>max(lower.filter(([,y,z])=>Math.abs(z)<.2),0))
})

test('R28 • trunk pocket, reflectors, exhaust and heated rear glass have distinct positions',()=>{
  for(const wagon of [false,true]){
    const layer=parts('valance',{...taxi,wagon}).get('trim'),pts=points(layer)
    const rear=pts.filter(([x])=>x< -2.25)
    assert.ok(rear.some(([x,y,z])=>y<.26&&x< -2.29&&z<-.31))
    assert.ok(rear.some(([x,y,z])=>y>.77&&x< -2.29&&Math.abs(z)<.14))
    for(const side of sides)assert.ok(rear.some(([x,y,z])=>y<.363&&y>.31&&side*z>.58))
    const wires=pts.filter(([x,y])=>x<-.97&&y>1.015)
    assert.ok(wires.length>=7*29)
    assert.ok(wires.every(([x,y])=>x>(wagon?-2.08:-1.75)&&y<1.55))
  }
})

const privateCar=wagon=>car({hk:true},0,11,0,wagon?0:1,false)
test('R29 • private fastback has a longer rake, swept headlamps and low grille within its bay',()=>{
  const spec=privateCar(false),a=parts('glass',spec).get('glass')
  const wind=name=>points(name).filter(([x,,z])=>x<0&&Math.abs(z)<.11).map(([x])=>x)
  const rake=l=>Math.max(...wind(l))-Math.min(...wind(l))
  assert.ok(rake(a)>rake(parts('glass').get('glass'))+.45)
  const optics=points(model.prototype(spec).get('optics'))
  const grille=optics.filter(([x,y,z])=>x>2&&Math.abs(z)<.25)
  assert.ok(grille.length>4&&max(grille,1)<.4)
  assert.ok(max(optics.filter(([x,y,z])=>x>2&&z>.52),1)<.74)
  assert.ok(max(optics,0)<2.323)
  assert.ok(!model.prototype(spec).has('label'))
})
test('R30 • crossover has separate cargo panes, raised roof rails, arch guards and bounded batch cost',()=>{
  const estate=privateCar(true),a=model.prototype(estate),b=model.prototype(privateCar(false))
  const height=l=>max(points(l.get('paint')),1)
  assert.ok(height(a)-height(b)>.20)
  assert.ok(max(points(parts('roof',estate).get('trim')),1)>height(a)+.055)
  const {uv}=a.get('glass')
  let panes=0
  for(let i=0;i<uv.length;i+=2)if(uv[i]===0&&uv[i+1]===0)panes++
  assert.equal(panes,8)
  assert.ok(parts('wheels',estate).get('trim').p.length>parts('wheels',taxi).get('trim').p.length)
  for(const layers of [a,b]){
    assert.equal(layers.size,8)
    let triangles=0
    for(const [name,l] of layers){
      const pts=points(l)
      if(name!=='shadow')assert.ok(pts.every(([x,y,z])=>Math.abs(x)<2.323&&Math.abs(z)<1.0321&&y>=0))
      triangles+=l.ix.length/3
    }
    console.log('Parked vehicle',layers.size,'draws per batch,',triangles,'triangles per instance')
    assert.ok(triangles<17000)
  }
})

test('R25 review • dark lining covers the painted cabin deck and the bumper returns behind all four low lamps',()=>{
  for(const car of [taxi,privateCar(false),privateCar(true)]){
    const cabin=points(parts('cockpit',car).get('trim'))
    const apron=points(parts('valance',car).get('paint'))
    for(const s of sides){
      assert.ok(cabin.some(([x,y,z])=>x>.98&&y>.904&&Math.abs(z)<.01))
      assert.ok(cabin.some(([x,y,z])=>x<-.32&&x>-.95&&y>.91&&z*s>.65))
      for(const end of sides){
        const supports=apron.filter(([x,y,z])=>x*end>2.24&&y>.29&&y<.39)
        assert.ok(supports.some(([x,y,z])=>z*s>.71))
        assert.ok(supports.some(([x,y,z])=>z*s>.55&&z*s<.57))
      }
    }
  }
})
