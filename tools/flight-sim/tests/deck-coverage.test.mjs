import test from 'node:test'
import assert from 'node:assert/strict'
import {deckFrame} from '../src/render/deck-framing.js'
import {exteriorFraction,drawExterior,glassClip} from '../src/render/deck-coverage.js'

const station=(id,z=1,x=0,y=0)=>deckFrame(id,960,540,false,z,x,y)
const fraction=(frame,size=540)=>exteriorFraction(frame,1150,0,0,0,1,size)

test('camera coverage follows the plate, including a pan back onto the glass',()=>{
  for(const id of ['power','radios','fmc','progress','pfd','nd','engines','status']){
    assert.equal(fraction(station(id)),0,id)
    const raised=fraction(station(id,1,0,-1000))
    assert.ok(raised>.8,id+' upward pan must restore the outside picture')
  }
  for(const id of ['pilot','wide','left','right','modes','ceiling']){
    const area=fraction(station(id))
    assert.ok(area>0&&area<=1,id+' has glass')
  }
  for(const id of ['pilot','wide']){
    const area=fraction(station(id))
    assert.ok(area>.48&&area<.59)
    assert.equal(fraction(deckFrame(id,844,373,true)),1,'visible side openings')
    assert.ok(fraction(deckFrame(id,390,778,true))<1,'portrait bow and floor')
    assert.equal(fraction(station(id),64),1,'tiny filtered plate')
    assert.equal(fraction(station(id,2.85,0,1000)),0,'downward zoom')
  }
  assert.ok(fraction(station('pfd'),100)>0,'low resolution must retain the display edge margin')
})

test('visible pane rays, including maximum seat excursions, stay above the rejection line',()=>{
  for(const airbus of [false,true])for(const id of ['pilot','wide','power','pfd','modes','nd','ceiling']){
    for(const [width,height] of [[390,778],[320,568],[844,373],[960,540],[1280,960],[1672,941]]){
      // Use the real atlas pane vertices. The central segment of the forward
      // display bank is inset under the bottom edge of the two windshields.
      const points=id==='pilot'?[[0,137],[245,485],[824,446],[1300,424],[1672,430]]:
        [[0,416],[194,410],[251,371],[271,361],[305,356],[533,348],[585,323],[799,318],
         [851,318],[1087,322],[1127,349],[1372,355],[1449,405],[1672,422]]
      for(const zoom of [1,1.8,2.85])for(const y of [-1000,0,120,500,1000]){
        const f=deckFrame(id,width,height,airbus,zoom,0,y)
        for(const d of [-1,0,1]){
          const move=f.focused||zoom>1?0:d,dx=move*.035*580,dy=move*.093*710,dz=move*-.059*610
          const crop=Math.max(1,(1+dz/1150)*(1+Math.max(Math.abs(dx)/836,Math.abs(dy)/470.5)))
          const amount=exteriorFraction(f,1150,dx,dy,dz,crop,height)
          for(const [x,y] of points){
            const z=-67+Math.max(0,Math.abs(x-836)/836-.72)*303+Math.max(0,235-y)*.44
            const k=1-z/1150
            const sx=836+f.shift-f.ox+((x-836)*k-dx-f.shift)*1150*crop/(1150+dz-z)
            const sy=470.5-f.oy+((y-470.5)*k+dy)*1150*crop/(1150+dz-z)
            if(sx<0||sx>f.w||sy<0||sy>f.h)continue
            assert.ok(sy/f.h<=amount,id+' rejected a pane at '+[x,y])
          }
        }
      }
    }
  }
})

test('fractional drawing scale and a failed exterior pass never leave the next view clipped',()=>{
  let active=false,box=[5,7,411,523],draws=0,clears=0,target=null,fail=false
  const prior=[...box]
  const device={
    domElement:{width:633,height:279},clear(){clears++},
    getScissorTest:()=>active,setScissorTest:v=>active=v,
    getRenderTarget:()=>target,getPixelRatio:()=>.75,
    getScissor:v=>v.push(...box),setScissor:(...args)=>box=args.length===1?args[0]:args,
    render(){
      draws++
      if(fail){
        assert.ok(active)
        assert.ok(box[1]*.75<=279*(.95-.58)&&box[1]*.75>90)
        assert.ok(box[2]*.75>=633&&(box[1]+box[3])*.75>=279)
        throw Error('world interrupted')
      }
      assert.deepEqual(box,prior)
    }
  }
  const draw=f=>drawExterior(device,null,null,f,[])
  draw(0)
  assert.equal(clears,1)
  assert.equal(draws,0)
  draw(1)
  target={}
  draw(.4)
  assert.equal(draws,2)
  target=null
  fail=true
  assert.throws(()=>draw(.58),/world interrupted/)
  assert.equal(active,false)
  assert.deepEqual(box,prior)
})

test('pane scissor applies to each wet layer only and restores state on interruption',()=>{
  for(const [w,h,r] of [[960,540,1],[292,583,.75],[2050,1153,1.5]]){
    const prior=[4,7,19,33],layers=[{},{},{}]
    const box={a:null},clip=glassClip(box,...layers)
    let enabled=false,area=[...prior],target=null
    const renderer={
      domElement:{width:w,height:h},
      getPixelRatio:()=>r,getRenderTarget:()=>target,
      getScissorTest:()=>enabled,setScissorTest:v=>enabled=v,
      getScissor:b=>b.a=[...area],setScissor:(...a)=>area=a.length===1?a[0].a:a
    }
    const intact=()=>{
      assert.equal(enabled,false)
      assert.deepEqual(area,prior)
    }
    for(const layer of layers){
      clip.set(.57)
      layer.onBeforeRender(renderer)
      assert.equal(enabled,true)
      const [x,y,width,height]=area.map(a=>Math.floor(a*r))
      assert.equal(x,0)
      assert.ok(y<=h*.43-2&&y>=h*.43-5)
      assert.ok(width>=w&&y+height>=h)
      layer.onAfterRender(renderer)
      intact()
      target={}
      layer.onBeforeRender(renderer)
      intact()
      target=null
      enabled=true
      layer.onBeforeRender(renderer)
      layer.onAfterRender(renderer)
      assert.ok(enabled)
      enabled=false
      intact()
      layer.onBeforeRender(renderer)
      clip.restore()
      intact()
      clip.set(1)
      layer.onBeforeRender(renderer)
      intact()
    }
  }
})
