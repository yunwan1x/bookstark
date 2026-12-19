import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {setTimeout as wait} from 'node:timers/promises'
import {driverCars} from '../src/controls/drivers.js'
import {angles,curvature} from '../src/physics/physics.js'
import {defaultRearLens} from '../src/camera/camera.js'
import {calibrationForm} from '../src/cockpit/steering.js'
import {scenes} from '../src/scenes/garage/layout.js'

const stock=driverCars.find(c=>c.id==='sealdmi')
const cold=label=>import('../src/physics/dimensions.js?validation='+label)
function measuredCar(){
  const steeringMap=Object.fromEntries([['left',-1],['right',1]].map(([side,sign])=>[side,[180,stock.lock].map(knot=>{
    const wheel=sign*knot,a=angles(stock,wheel)
    return [knot,1/Math.abs(curvature(stock,wheel)),Math.abs(a.left)*180/Math.PI,Math.abs(a.right)*180/Math.PI]
  })]))
  return {...stock,custom:true,steeringMap}
}

// Count the actual evaluator and demo entry points without disabling JIT
// for the entire physics suite. The test loader only adds two increments.
const counterKey='parking-lab:dimension-assessment-test'
const calls=[0,0]
globalThis[Symbol.for(counterKey)]=calls
const hooks=registerHooks({load(url,context,next){
  const out=next(url,context)
  const path=url.split('?')[0]
  const index=path.endsWith('/physics/dimensions.js')?0:path.endsWith('/physics/motor.js')?1:-1
  if(index<0)return out
  const source=typeof out.source==='string'?out.source:new TextDecoder().decode(out.source)
  const anchor=index===0?'function evaluate(car,modsOnly=false,localIds=[]) {':'export function demoFrames(layout, car, {keyframesOnly=false}={}) {'
  assert.equal(source.split(anchor).length,2,'the call counter must attach only at the tested function entry')
  return {...out,source:source.replace(anchor,anchor+'\n  globalThis[Symbol.for('+JSON.stringify(counterKey)+')]['+index+']++;')}
}})
after(()=>{hooks.deregister();delete globalThis[Symbol.for(counterKey)]})
function reads(){
  const result=calls.slice()
  calls.fill(0)
  return result
}
function count(work){
  reads()
  return work(reads)
}

class Element{
  constructor(){this.style={};this.children=[];this.named=new Map();this.isConnected=true;this.open=false}
  append(...children){this.children.push(...children)}
  querySelector(key){
    if(!this.named.has(key))this.named.set(key,new Element())
    return this.named.get(key)
  }
  scrollIntoView(){this.scrolled=true}
  get valueAsNumber(){return this.value===''?NaN:Number(this.value)}
}

test('dimension preview, actual calibration form submit, reset and reopened preview run one exact batch',async()=>{
  const {setupDimensions,routeWarnings}=await cold('form')
  const document=globalThis.document
  globalThis.document={createElement:()=>new Element()}
  try{
    let applied,reopened,shown,warnings
    function mount(current){
      const options=new Element()
      const dimensions=setupDimensions(options,current,next=>{
        applied=next
        warnings=routeWarnings(next,false,[])
        reopened=mount(next)
      },()=>assert.fail('did not ask to restore'),false,[])
      const details=options.children[0]
      calibrationForm(options,current,()=>assert.fail('this was a dimensions submission'),dimensions)
      const field=dimensions.form.querySelector('div').children.flatMap(label=>label.children).find(input=>input.name==='w')
      const status=dimensions.form.querySelector('[role=status]')
      return {details,dimensions,field,status}
    }
    await count(async reads=>{
      const first=mount(measuredCar())
      first.details.open=true
      first.field.value=2.14
      first.dimensions.form.oninput()
      await wait(270)
      shown=first.status.textContent
      assert.match(shown,/^可手动练习，以下示范将停用。/)
      assert.deepEqual(await reads(),[1,scenes.length])
      let prevented=false
      first.dimensions.form.onsubmit({preventDefault(){prevented=true}})
      assert.ok(prevented&&reopened);assert.equal(applied.w,2.14)
      assert.deepEqual(applied.steeringMap,measuredCar().steeringMap)
      const notices=warnings.flatMap((why,i)=>why ? [scenes[i].name+' · '+why]:[])
      assert.equal(shown,'可手动练习，以下示范将停用。\n'+notices.join('。\n'))
      assert.deepEqual(await reads(),[0,0])
      reopened.details.open=true
      reopened.dimensions.form.oninput()
      await wait(270)
      assert.equal(reopened.status.textContent,shown)
      assert.deepEqual(await reads(),[0,0])
      warnings[4]='mutated'
      assert.notEqual(routeWarnings(structuredClone(applied))[4],'mutated')
    })
  }finally{if(document===undefined)delete globalThis.document;else globalThis.document=document}
})

test('invalid/colliding JSON drafts are not retained, in either order',async()=>{
  const {routeWarnings}=await cold('nonfinite')
  const a={...stock,rearTrack:null},b={...a,name:a.name+' another calibration'}
  const valid=scenes.map(()=>'')
  const invalid=scenes.map(()=>'后轮距须在 1.1 至 2.1 之间')
  const lensError=scenes.map(()=>'后摄 请选择校正针孔或鱼眼镜头，请先恢复默认镜头')
  await count(async reads=>{
    assert.deepEqual(routeWarnings(a),valid)
    assert.deepEqual(routeWarnings({...a,rearTrack:NaN}),invalid)
    assert.deepEqual(routeWarnings({...a,rearTrack:Infinity}),invalid)
    assert.deepEqual(routeWarnings({...a,rearTrack:NaN}),invalid)
    assert.deepEqual(routeWarnings(a),valid)
    assert.deepEqual(await reads(),[4,scenes.length])
    assert.deepEqual(routeWarnings({...b,rearTrack:NaN}),invalid)
    assert.deepEqual(routeWarnings(b),valid)
    assert.deepEqual(routeWarnings({...b,rearTrack:Infinity}),invalid)
    assert.deepEqual(routeWarnings(b),valid)
    assert.deepEqual(await reads(),[3,scenes.length])
    assert.deepEqual(routeWarnings({...b,rearLens:null}),valid)
    assert.deepEqual(routeWarnings({...b,rearLens:Infinity}),lensError)
    assert.deepEqual(routeWarnings({...b,rearLens:null}),valid)
    assert.deepEqual(await reads(),[2,scenes.length])
  })
})

test('a fresh exact key includes lens, tyre, geometry, all wheel knots, stock identity and neighbor mode',async()=>{
  const {routeWarnings}=await cold('key')
  const car={...measuredCar(),rearLens:defaultRearLens(stock),tireLoad:{
    frontKg:1100,rearKg:1000,frontK:220,rearK:230,frontCirc:0,rearCirc:0}}
  const changed=(fn)=>{const next=structuredClone(car);fn(next);return next}
  const plans=[
    [car,false,[]],
    [changed(c=>c.w=1.96),false,[]],
    [changed(c=>c.front+=.002),false,[]],
    [changed(c=>c.id='seal'),false,[]],
    [changed(c=>c.steeringMap.left[0][2]+=.01),false,[]],
    [changed(c=>c.steeringMap.right[1][1]+=.002),false,[]],
    [changed(c=>c.rearLens.fx+=.1),false,[]],
    [changed(c=>c.tireLoad.rearK+=1),false,[]],
    [car,true,[]],[car,true,['sealdmi']],[car,true,['sealdmi','seal']],[car,true,['seal','sealdmi']],
    [stock,false,[]],
  ]
  await count(async reads=>{
    const expected=plans.map(args=>routeWarnings(...args))
    const [misses,checked]=await reads()
    assert.equal(misses,plans.length);assert.equal(checked,scenes.length*plans.length)
    for(let i=0;i<plans.length;i++)assert.deepEqual(routeWarnings(...structuredClone(plans[i])),expected[i])
    assert.deepEqual(await reads(),[0,0])
    // Restoring the stock profile never matches custom inputs but may reuse
    // the previously validated stock result. An in-place edit is a new key.
    car.rearLens.cx+=.2
    routeWarnings(car)
    assert.equal((await reads())[0],1)
    assert.deepEqual(routeWarnings(stock),expected.at(-1))
    assert.deepEqual(await reads(),[0,0])
  })
})

test('the cap stays at 24, first-in first-out, with no eviction for rejected drafts',async()=>{
  const {routeWarnings}=await cold('eviction')
  const candidate=i=>({...stock,cacheProbe:i})
  await count(async reads=>{
    for(let i=0;i<24;i++)routeWarnings(candidate(i))
    assert.deepEqual(await reads(),[24,24*scenes.length])
    routeWarnings(candidate(0))
    for(let i=0;i<4;i++)routeWarnings({...candidate(24+i),rearTrack:2.3})
    routeWarnings(candidate(0))
    assert.deepEqual(await reads(),[4,0])
    routeWarnings(candidate(24));routeWarnings(candidate(1));routeWarnings(candidate(0));routeWarnings(candidate(24))
    assert.deepEqual(await reads(),[2,2*scenes.length])
  })
})
