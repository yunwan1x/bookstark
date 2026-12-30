import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {describeControl,describeDisplay} from '../src/ui/explain.js'
import {instruments} from '../src/ui/instruments.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/flightdeck.js'
    export {a380Station} from './src/render/a380-station.js'
    export {airbusGlare} from './src/render/a380-shell.js'
    export * from './src/render/deck-parts.js'
    export * from './src/render/deck-equipment.js'
    export * from './src/render/cdu.js'
    export * from './src/ui/deck-input.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty'}
})
const deck=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const {T}=deck
const text=[]
const context=()=>new Proxy({
  keyLayout:null,airbus:false,
  fillText:(...args)=>text.push(args),
  getImageData:()=>({data:[]}),
  createLinearGradient:()=>({addColorStop(){}}),
  createRadialGradient:()=>({addColorStop(){}})
},{get:(o,k)=>k in o?o[k]:(()=>{})})
globalThis.document={createElement:()=>({getContext:context})}
function fixture(){
  const root=new T.Group()
  root.userData.finish=(_,opts)=>new T.MeshStandardMaterial(opts)
  const input=[]
  return {root,input,bind:(...args)=>input.push(args)}
}
const wide=(id='bay')=>createFlight(id,{model:'a380'})
test('both flight stations reuse an independent A380 paint selector without changing alpha',()=>{
  const selector={value:1}
  const shader={fragmentShader:'#include <map_fragment>',uniforms:{}}
  deck.deckPaint(shader,selector)
  assert.equal(shader.uniforms.airbusDeck,selector)
  assert.match(shader.fragmentShader,/diffuseColor.rgb=mix/)
  for(const side of [-1,1]){
    const {root}=fixture()
    const desk=deck.worktable(root,true,side)
    const bounds=new T.Box3().setFromObject(desk)
    assert.ok(bounds.max.z<0&&bounds.max.x-bounds.min.x>315)
    assert.equal(Math.sign(desk.position.x),side)
  }
})

test('mirrored side sticks tilt in both axes and carry their disconnect buttons',()=>{
  for(const side of [-1,1]){
    const {root,bind,input}=fixture(),a=wide()
    const move=deck.sidestick(root,bind,side)
    const [[pivot],[button]]=input
    assert.deepEqual(input.map(i=>i[6]),['yoke','disconnect'])
    assert.equal(button.parent,pivot)
    assert.equal(Math.sign(button.position.x),side)
    a.system.yokeX=a.system.yokeY=1
    move(a)
    assert.equal(pivot.rotation.z,-.34)
    assert.equal(pivot.rotation.x,.39)
    a.system.yokeX=a.system.yokeY=0
    move(a)
    assert.ok(!pivot.rotation.z&&!pivot.rotation.x)
  }
})

function printed(fn){
  text.length=0
  fn()
  return text.map(t=>t[0])
}
test('flight control panel uses the active model on a hot switch and blanks digits on bus loss',()=>{
  const {root,bind,input}=fixture()
  const render=deck.modePanel(root,bind)
  const a=wide(),b=createFlight('bay')
  assert.equal(input.length,14)
  const first=printed(()=>render(b,1))
  assert.ok(first.includes('CMD')&&first.includes('A/T'))
  const second=printed(()=>render(a,1))
  for(const [key,title] of [['cmd','AP 1'],['at','A/THR'],['app','APPR'],['fd','FD']]){
    assert.ok(second.includes(title)&&describeControl(a,key)[0].includes(title))
  }
  assert.match(describeControl(a,'cmd')[1],/侧杆/)
  assert.match(describeControl(b,'cmd')[1],/驾驶盘/)
  a.system.bus=false
  const dark=printed(()=>render(a,1))
  assert.equal(second.length-dark.length,4)
  assert.equal(describeControl(a,'at')[2],'航电断电')
})

const gauges=instruments({getContext:context})
test('PFD guidance order, AP indication, explanation and darkness follow the flight state',()=>{
  for(const a of [wide(),createFlight('bay')]){
    command(a,'cmd')
    command(a,'at')
    const airbus=a.model==='a380'
    const words=printed(()=>gauges(a))
    assert.ok(words.includes(airbus?'AP 1':'CMD'))
    const fma=text.filter(t=>t[2]===633).map(t=>t[0])
    assert.deepEqual(fma.slice(1),airbus?['ALT','HDG']:['HDG','ALT'])
    assert.ok(describeDisplay(a,'fma')[2].endsWith(fma.slice(1).join(' / ')))
    assert.ok(describeDisplay(a,'pfd')[1].includes(airbus?'绿色':'紫色'))
    a.system.bus=false
    assert.equal(printed(()=>gauges(a)).length,0)
  }
})

test('four N1 dials reflect actual inboard reverse, transition, cutoff and wind-down',()=>{
  const a=wide('final')
  for(const [amount,label] of [[.5,'TRANS'],[1,'REV']]){
    a.system.reversePower=amount
    const words=printed(()=>gauges(a))
    assert.equal(words.filter(t=>/^E[1-4]$/.test(t)).length,4)
    assert.deepEqual(text.filter(t=>t[2]===745&&t[0]===label).map(t=>t[1]),[1268,1322])
    for(let i=0;i<4;i++)assert.equal(describeDisplay(a,'n1-'+i)[2].includes(label),i===1||i===2)
  }
  a.system.feed[1]=0
  a.spool[1]=.2
  printed(()=>gauges(a))
  assert.ok(text.some(([t,x])=>t==='36.8'&&x===1268))
  assert.match(describeDisplay(a,'n1-1')[2],/关车余转 · 36.8%/)
})

test('pedestal leaves four draggable levers but only two moving reverse latches',()=>{
  const {root,bind,input}=fixture()
  const render=deck.pedestal(root,bind)
  const latches=[0,1,2,3].map(i=>root.getObjectByName('reverse-'+i))
  const a=wide()
  a.system.reversePower=1
  assert.ok(printed(()=>render(a,1)).includes('REV 2·3'))
  assert.deepEqual(latches.map(l=>l.visible),[false,true,true,false])
  assert.equal(latches[1].position.y,26)
  assert.equal(input.filter(r=>r[6].startsWith('power:')).length,4)
  assert.match(describeControl(a,'reverse')[1],/2、3 号/)
  assert.ok(printed(()=>render(createFlight('bay'),1)).includes('REV'))
  assert.ok(latches.every(l=>l.visible&&l.position.y===12))
})

import {enter} from '../src/sim/fmc.js'
test('flight management keyboard preserves the staged edit through the INSERT key',()=>{
  const {root,bind,input}=fixture(),a=wide(),b=createFlight('bay')
  const render=deck.computer(root,bind)
  assert.ok(printed(()=>render(b,1)).includes('ACT RTE 1'))
  const labels=printed(()=>render(a,1))
  assert.ok(labels.includes('F-PLN')&&labels.includes('INSERT')&&!labels.includes('EXEC'))
  const initial=a.ap.heading
  for(const key of ['1','2','3','L1']){
    assert.ok(input.some(i=>i[6]==='fmc:'+key))
    enter(a,key)
  }
  assert.equal(a.ap.heading,initial)
  assert.ok(printed(()=>render(a,1)).includes('TMPY HEADING 123'))
  assert.match(describeControl(a,'fmc:L1')[1],/INSERT/)
  assert.equal(describeDisplay(a,'cdu')[2],'F-PLN')
  enter(a,'EXEC')
  assert.equal(a.ap.heading,123)
  assert.equal(a.fmc.pending,null)
  assert.equal(printed(()=>render(a,1)).includes('TMPY HEADING 123'),false)
})

test('projected controls admit only one stick owner and release the axes on a model change',()=>{
  let a=wide('final')
  assert.match(command(a,'app'),/AP 1 和 A\/THR/)
  assert.match(command(wide('final'),'assist'),/侧杆/)
  const buttons=[]
  const node=()=>({getContext:context,dataset:{},style:{},setAttribute(k,v){this[k]=v},
    getBoundingClientRect:()=>({width:80,height:120}),
    setPointerCapture(id){this.captured=id},hasPointerCapture(id){return this.captured===id},
    releasePointerCapture(id){assert.equal(this.captured,id);delete this.captured}})
  const original=globalThis.document
  globalThis.window={addEventListener(){},innerHeight:941}
  globalThis.document={createElement:node,addEventListener(){},getElementById:node}
  try{
    const controls=deck.deckInput({append:b=>buttons.push(b),classList:{contains:()=>false}},{append(){}},()=>a,()=>{},()=>{},()=>true)
    const bind=controls.register(true),{root}=fixture()
    const camera=new T.PerspectiveCamera(45,1672/941,10,2500)
    camera.position.z=1150
    camera.fov=Math.atan(470.5/1150)*360/Math.PI
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    for(const side of [-1,1]){
      const stick=deck.stickMount(root,true,side)
      stick.userData.model='a380'
      deck.sidestick(stick,bind,side)
    }
    const wheel=deck.attach(root,416,601,258)
    wheel.userData.model='b748'
    deck.column(wheel,bind)
    root.updateMatrixWorld(true)
    const project=()=>controls.project(camera,true,1672,941)
    project()
    assert.deepEqual(buttons.map(b=>b.hidden),[false,false,false,false,true,true])
    const pointer=(pointerId,clientX)=>({pointerId,button:0,pointerType:'mouse',clientY:600,clientX,preventDefault(){}})
    buttons[0].onpointerdown(pointer(1,150))
    buttons[0].onpointermove(pointer(1,220))
    buttons[2].onpointerdown(pointer(2,1500))
    buttons[2].onpointermove(pointer(2,1430))
    assert.ok(buttons[0].hasPointerCapture(1)&&!buttons[2].hasPointerCapture(2))
    assert.ok(controls.axes().turn>0)
    a=createFlight('bay')
    project()
    assert.ok(!buttons[0].hasPointerCapture(1))
    assert.equal(controls.axes(),null)
    assert.deepEqual(buttons.map(b=>b.hidden),[true,true,true,true,false,false])
  }finally{
    globalThis.document=original
    delete globalThis.window
  }
})

test('footwells clear the rising lining at the bottom of the overview and split the pedal motion',()=>{
  for(const side of [-1,1])for(const model of ['b748','a380']){
    const {root,bind,input}=fixture(),a=createFlight('takeoff',{model}),move=deck.footwell(root,side,bind,model)
    assert.deepEqual(input.map(v=>v[6]),['pedal:0','pedal:1'])
    const [well]=root.children
    const [frame,left,right]=well.children
    root.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(frame)
    assert.ok(bounds.min.z> -67+(941-585)*.55)
    assert.equal(well.userData.model,model)
    a.system.rudder=1
    move(a)
    assert.ok(left.position.y<right.position.y)
    a.system.rudder=-1
    move(a)
    assert.ok(left.position.y>right.position.y)
    a.ground.brake=[1,0]
    move(a)
    assert.ok(left.rotation.x<right.rotation.x)
    a.ground.brake=[0,1]
    move(a)
    assert.ok(left.rotation.x>right.rotation.x)
  }
})

test('sidestick mounts reach both sidewalls and pilot disconnect stays clear of the lighting dial',()=>{
  for(const [overview,side] of [[true,-1],[true,1],[false,-1]]){
    const {root,bind,input}=fixture()
    const mount=deck.stickMount(root,overview,side)
    deck.sidestick(mount,bind,side)
    root.updateMatrixWorld(true)
    const extent=new T.Box3().setFromObject(mount.children[0])
    assert.ok(side<0?extent.min.x< -655:extent.max.x>655)
    if(!overview){
      const [grip,x,y,z,w]=input[1]
      const corner=new T.Vector3(x+w/2,y,z).applyMatrix4(grip.matrixWorld)
      assert.ok(836+corner.x/(1-corner.z/1150)<145)
    }
  }
})

test('armrests attach below both stick bases without shadow cards writing depth',()=>{
  const {root}=fixture()
  const arms=[-1,1].map(s=>deck.armrest(root,s))
  const bounds=arms.map(arm=>new T.Box3().setFromObject(arm))
  assert.ok(bounds[0].max.y<0&&bounds[0].max.y> -72)
  assert.ok(Math.abs(bounds[0].min.x+bounds[1].max.x)<.001)
  for(const arm of arms){
    assert.ok(arm.children.some(m=>m.material.userData.finish==='leather'))
    const shade=arm.children.find(m=>m.material.transparent)
    assert.equal(shade.material.depthWrite,false)
  }
})

test('recessed tray rails and covers clear the panel glass in pilot and overview views',()=>{
  for(const overview of [true,false]){
    const {root}=fixture()
    const tray=deck.worktable(root,overview,-1)
    const extent=new T.Box3().setFromObject(tray)
    assert.ok(extent.max.z<(overview?0:62))
    const covers=tray.children[0].children
    assert.equal(covers.length,3)
    const n=covers.reduce((sum,c)=>sum+c.geometry.attributes.position.count,0)
    assert.ok(n>1300)
  }
})

test('outboard placards identify the correct seat, latch and stow instruction',()=>{
  for(const side of [-1,1]){
    const {root}=fixture()
    const labels=printed(()=>deck.worktable(root,true,side))
    assert.ok(labels.includes(side<0?'CAPT':'F/O'))
    for(const name of ['STOW TABLE','FOR T/O & LDG','PULL','A380-800'])assert.equal(labels.filter(t=>t===name).length,1)
  }
})

test('hardware palette swaps four FCU knobs and restores their original 747 finish',()=>{
  const {root,bind}=fixture()
  deck.modePanel(root,bind)
  const caps=new Set()
  root.traverse(({material:m})=>{if(m?.color?.getHex()===deck.tan)caps.add(m)})
  assert.equal(caps.size,4)
  const palette=deck.hardwarePalette(root)
  palette(wide())
  assert.ok([...caps].every(m=>m.color.getHex()===0xc5cfd5))
  palette(createFlight())
  assert.ok([...caps].every(m=>m.color.getHex()===deck.tan))
})

test('cool center console rail and lever grip materials retain independent model finishes',()=>{
  const {root,bind}=fixture()
  deck.pedestal(root,bind)
  const trim=deck.mat(0x5c4739)
  root.add(new T.Mesh(new T.BoxGeometry(1,1,1),trim))
  const apply=deck.hardwarePalette(root)
  apply(wide())
  const handles=new Set()
  root.traverse(({material:m})=>{if(m?.color?.getHex()===0xb5c4ce)handles.add(m)})
  assert.equal(handles.size,5)
  assert.equal(trim.color.getHex(),0x3a4a58)
  apply(createFlight())
  assert.ok([...handles].every(m=>m.color.getHex()===0xcab89a))
  assert.equal(trim.color.getHex(),0x5c4739)
})

test('portrait header joins the captain lining without moving controls or duplicating windscreen geometry',()=>{
  const {root}=fixture(),view={clientWidth:844,clientHeight:390}
  const input={hide(){},register:()=>()=>{},project(){}}
  const panel=deck.flightdeck({}, {}, {},input,root.userData.finish)
  let scene,cover
  const renderer={domElement:view,clearDepth(){},render(world){scene=world}}
  const mask={getContext:()=>({depthRange(){}}),render(o){if(o.isMesh)cover=o}}
  const station=wide('bay')
  panel.lighting('day',station.model)
  panel.select('pilot')
  panel.optics(view)
  panel.outside(mask,new T.Scene(),new T.PerspectiveCamera())
  panel.draw(renderer,station)
  const header=scene.getObjectByName('Captain windshield header')
  assert.ok(header&&!header.visible)
  const mist=scene.getObjectByName('Inner windshield condensation')
  const plane=mist.geometry,offset=mist.position.y
  const {mistPortrait,dewWater}=mist.material.uniforms
  assert.equal(mistPortrait.value,0)
  assert.ok(cover.parent.children.some(o=>o!==cover&&o.geometry===cover.geometry&&o.material.transparent))
  const {position,uv}=cover.geometry.attributes
  const initial=position.array.slice()
  const version=position.version
  view.clientWidth=390
  view.clientHeight=844
  const optical=panel.optics(view)
  assert.ok(header.visible,'ready before early depth pass')
  station.system.instruments.glassClimate={fogEdge:.8,fogCentre:.4}
  panel.draw(renderer,station)
  assert.ok(mist.visible)
  assert.equal(mist.geometry,cover.geometry)
  assert.equal(mist.position.y,0)
  assert.equal(mist.position.z,-86)
  assert.equal(mistPortrait.value,1)
  assert.deepEqual(dewWater.value.toArray(),[.4,.8,0,0])
  const ray=new T.Raycaster()
  header.updateWorldMatrix(true,true)
  for(let x=0;x<=1672;x+=38)for(const y of [-579,-390,-335]){
    const direction=new T.Vector3(x-836,470.5-y,-deck.base).normalize()
    ray.set(new T.Vector3(0,0,deck.base),direction)
    assert.ok(ray.intersectObject(header,true).length,'uncovered roof at '+x+','+y)
  }
  assert.equal(position.version,version+1)
  for(let i=0;i<position.count;i++){
    const y=(1-uv.getY(i))*941
    assert.equal(position.getZ(i),initial[3*i+2])
    if(y>=365){
      assert.equal(position.getX(i),initial[3*i])
      assert.equal(position.getY(i),initial[3*i+1])
    }
    const projectX=j=>position.getX(j)/(1-position.getZ(j)/deck.base)
    if(uv.getX(i)>0){
      const spacing=projectX(i)-projectX(i-1)
      const width=(uv.getX(i)-uv.getX(i-1))*1672
      assert.ok(spacing>.5*width&&spacing<1.5*width,'stretched windshield cell at '+i)
    }
    if(y<1){
      const top=470.5-position.getY(i)/(1-position.getZ(i)/deck.base)
      assert.ok(top< -215&&top>optical.oy,'upper edge within headliner')
    }
  }
  for(const f of [1,2.85,1/2.85]){
    panel.zoom(f)
    panel.optics(view)
    assert.equal(position.version,version+1)
  }
  for(const mode of ['wide','ceiling','pilot']){
    panel.select(mode)
    panel.optics(view)
    panel.draw(renderer,station)
    assert.equal(mist.geometry,mode==='pilot'?cover.geometry:plane)
    assert.equal(mist.position.y,mode==='pilot'?0:offset)
    assert.deepEqual(dewWater.value.toArray(),[.4,.8,0,0])
  }
  view.clientWidth=844
  view.clientHeight=390
  panel.optics(view)
  panel.draw(renderer,station)
  assert.equal(mist.geometry,plane)
  assert.equal(mistPortrait.value,0)
  assert.equal(mist.position.y,offset)
  assert.equal(header.visible,false)
  assert.equal(position.version,version+2)
  assert.deepEqual(position.array,initial)
})

test('full flight deck sightlines cover the old columns and preserve station controls',()=>{
  const a=wide('takeoff'),controls=[]
  const input={hide(){},register:overview=>(obj,x,y,z,w,h,key)=>controls.push({obj,x,y,z,key,overview}),project(){}}
  const {root}=fixture()
  const panel=deck.flightdeck({}, {}, {}, input, root.userData.finish)
  const ray=new T.Raycaster()
  const view={clientWidth:1672,clientHeight:941}
  let camera,visible
  const renderer={domElement:view,clearDepth(){},render(scene,cam){
    camera=cam
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
    visible=[]
    scene.traverseVisible(node=>{if(node.isMesh&&!node.material.transparent)visible.push(node)})
  }}
  function hit(nx,ny){
    ray.setFromCamera({x:nx,y:ny},camera)
    return ray.intersectObjects(visible,false)[0]?.object
  }
  function lineage(obj){
    const family=[]
    for(;obj;obj=obj.parent)family.push(obj)
    return family
  }
  panel.lighting('day',a.model)
  for(const mode of ['wide','pilot','power','modes','fmc','portrait']){
    if(mode==='portrait'){
      view.clientWidth=390
      view.clientHeight=844
      panel.select('wide')
      for(const turn of [-1,0,1]){
        a.system.yokeX=turn
        panel.optics(view)
        panel.draw(renderer,a)
        const buttons=controls.filter(t=>t.key==='disconnect'&&lineage(t.obj).every(o=>o.visible))
        assert.equal(buttons.length,2)
        for(const t of buttons)for(const d of [-11.5,11.5]){
          const p=t.obj.localToWorld(new T.Vector3(t.x+d,t.y,t.z)).project(camera)
          assert.ok(Math.abs(p.x)<1,'side stick disconnect clipped in portrait')
        }
      }
      continue
    }
    panel.select(mode)
    panel.optics(view)
    panel.draw(renderer,a)
    if(mode==='pilot'){
      const dial=controls.find(t=>t.key==='dial:brightness'&&!t.overview)
      for(const dy of [0,-17,17]){
        const p=dial.obj.localToWorld(new T.Vector3(0,dy,15)).project(camera)
        assert.ok(lineage(hit(p.x,p.y)).includes(dial.obj),'brightness obscured at '+dy)
      }
    }
    if(mode==='wide')for(const x of [426,1246])for(const y of [685,745,802,853,885]){
      const front=hit(x/836-1,1-y/470.5)
      assert.ok(lineage(front).some(obj=>obj.userData.model==='a380'),'old pillar uncovered at '+x+','+y)
    }
    const key={wide:'disconnect',pilot:'disconnect',power:'power:2',modes:'dial:heading',fmc:'fmc:EXEC'}[mode]
    const targets=controls.filter(t=>t.key===key&&lineage(t.obj).every(o=>o.visible))
    assert.equal(targets.length,mode==='wide'?2:1)
    for(const t of targets){
      const p=t.obj.localToWorld(new T.Vector3(t.x,t.y,t.z)).project(camera)
      assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1,mode+' '+key+' out of frame')
      assert.ok(lineage(hit(p.x,p.y)).includes(t.obj),mode+' '+key+' occluded')
    }
  }
})

test('A380 standing view uses one live display atlas and independent brightness controls',()=>{
  const {root}=fixture(),a=wide('cruise')
  const refresh=deck.a380Station(root,root.userData.finish)
  const glare=deck.airbusGlare(root,root.userData.finish,()=>{})
  const sheets=width=>{
    const found=[]
    root.traverse(o=>{if(o.material?.map?.image?.width===width)found.push(o)})
    return found
  }
  const screens=sheets(2130)
  assert.equal(screens.length,4)
  assert.equal(new Set(screens.map(m=>m.material.map)).size,1)
  const efis=sheets(1600)[0].material.map
  const draw=()=>{
    refresh(a);glare(a)
    for(const mesh of [...screens,...sheets(896)])mesh.onBeforeRender()
  }
  draw()
  const version=efis.version
  draw()
  assert.equal(efis.version,version)
  const d=a.system.instruments
  d.range+=1
  d.dimNd=.37;d.dimPfd=.76;d.dimSys=.26
  a.system.lamps=1
  draw()
  assert.ok(efis.version>version)
  assert.deepEqual(screens.map(m=>m.material.color.r).sort(),[.26,.26,.37,.76])
  a.system.bus=false
  draw()
  for(const mesh of [...screens,...sheets(896),...sheets(720)])assert.equal(mesh.material.color.r,0)
  a.system.bus=true
  draw()
  assert.ok(screens.every(m=>m.material.color.r>0))
})
