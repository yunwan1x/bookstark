import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {controlHint,tipFor,tipPosition,forwardPane} from '../src/ui/deck-tips.js'

const rect=(left,top,right,bottom)=>({left,top,right,bottom})
function place(target,w,h,width,height,blocks){
  const {left,top}=tipPosition(target,w,h,width,height,blocks)
  assert.ok(left>=8&&top>=8&&left+w<=width-8&&top+h<=height-8)
  return rect(left,top,left+w,top+h)
}
function separate(a,b){
  assert.ok(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom,
    JSON.stringify({tip:a,obstruction:b}))
}

test('the lower left display dimmer leaves the runway, PFD and flight guidance clear',()=>{
  // Forward view, default HUD, 960 × 540. The old cursor offset put
  // the right end of the description over the entire attitude display.
  const knob=rect(77,450,117,495)
  for(const panel of [rect(7,56,194,297),rect(7,56,157,220)]){
    const blocks=[
      {rect:rect(326,349,461,478),priority:16},
      {rect:rect(464,349,603,478),priority:16},
      {rect:rect(336,86,624,254),priority:5},
      {rect:rect(244,495,715,531),priority:3},
      {rect:panel,priority:8}
    ]
    for(const height of [65,84,105,126]){
      const tip=place(knob,298,height,960,540,blocks)
      separate(tip,knob)
      for(const {rect} of blocks)separate(tip,rect)
    }
  }
})

test('the projected display being explained stays visible after pan and orientation changes',()=>{
  for(const [width,height] of [[320,568],[390,844],[844,390],[1366,768]]){
    const w=Math.min(342,width-16)
    for(const start of [-.06,.28,.62]){
      const screen=rect(width*start,height*.6,width*(start+.28),height*.83)
      const blocks=[{rect:screen,priority:16},{rect:rect(0,0,width,76),priority:3}]
      const tip=place(screen,w,97,width,height,blocks)
      for(const {rect} of blocks)separate(tip,rect)
    }
  }
})

test('the portrait approach protects the runway below the ceiling and above the displays',()=>{
  const view={enabled:true,fullWidth:1672,fullHeight:941,offsetX:343.5,offsetY:-579,width:985,height:1520}
  const pane=forwardPane(view,390,844)
  // Flight capture at 390 × 844. Threshold, centreline and the nearest
  // landing lights are below the midpoint, not in the top half of the HUD.
  assert.ok(pane.left<=140&&pane.right>=250&&pane.top<=425&&pane.bottom>=555)
  const pfd=rect(91,661,180,774),nd=rect(184,661,272,774)
  const blocks=[
    {rect:pane,priority:12},{rect:pfd,priority:16},{rect:nd,priority:16},
    {rect:rect(7,141,168,302),priority:8},{rect:rect(7,779,384,820),priority:3},
    {rect:rect(6,618,60,748),priority:3},{rect:rect(288,618,384,748),priority:3}
  ]
  for(const target of [pfd,nd]){
    const tip=place(target,296,83,390,844,blocks)
    for(const {rect} of blocks)separate(tip,rect)
  }
  // Bottom controls consume part of the stage on a touch screen. Scale the
  // protected pane with the rendered canvas, never with the whole window.
  const cropped=forwardPane(view,390,744)
  assert.ok(cropped.top<360&&cropped.bottom>=498&&cropped.bottom<501)
  const controls=rect(0,744,390,844)
  const tip=place(rect(91,582,180,682),296,83,390,844,[
    {rect:cropped,priority:12},{rect:controls,priority:3}
  ])
  separate(tip,cropped)
  separate(tip,controls)
})

test('short landscape windscreen follows the camera crop, including an off-screen runway',()=>{
  const view={enabled:true,fullWidth:1672,fullHeight:941,offsetX:0,offsetY:0,width:1672,height:941}
  const pane=forwardPane(view,844,390)
  assert.ok(pane.left<=300&&pane.right>=544&&pane.top<=64&&pane.bottom>=180)
  const blocks=[
    {rect:pane,priority:12},{rect:rect(289,256,402,344),priority:16},
    {rect:rect(410,256,522,344),priority:16},{rect:rect(7,57,194,228),priority:8},
    {rect:rect(188,355,655,390),priority:3}
  ]
  for(const h of [65,84,104]){
    const tip=place(rect(70,318,105,351),296,h,844,390,blocks)
    for(const {rect} of blocks)separate(tip,rect)
  }
  const zoom={...view,width:820,height:450,offsetX:800,offsetY:100}
  const cropped=forwardPane(zoom,844,390)
  assert.equal(cropped.left,0)
  assert.ok(cropped.right<300&&cropped.bottom>290)
  assert.equal(forwardPane({...zoom,offsetY:485},844,390),null)
  assert.equal(forwardPane(null,844,390),null)
})

for(const model of ['b748','a380']){
  test(model+' dimmer feedback reflects actual detents, input method and read-only mode',()=>{
    const a=createFlight('final',{model}),code='dial:brightness'
    const hint=(source,mode)=>controlHint(tipFor(a,code),code,source,mode)
    assert.match(hint('mouse')[0],/仪表亮度/)
    assert.match(hint('mouse')[1],/滚轮/)
    assert.match(hint('touch')[1],/拖动/)
    assert.doesNotMatch(hint('touch')[1],/滚轮/)
    assert.match(hint('keyboard')[1],/Shift \+ Enter/)
    command(a,'brightness',.95)
    for(const input of ['keyboard','mouse','touch']){
      const [,text,value]=hint(input,'只读')
      assert.equal(value,'只读 · 95%')
      assert.match(text,/恢复操作/)
      assert.doesNotMatch(text,/滚轮|Enter|拖动/)
      assert.equal(hint(input)[2],'95%')
    }
    command(a,'brightness',2)
    assert.equal(hint('keyboard')[2],'140%')
  })
}

test('read-only screens describe the display without offering an unavailable zoom action',()=>{
  const raw=['主飞行显示器','当前姿态。 点击切换近景。','放大']
  for(const mode of ['机库预览','只读']){
    const [,body,label]=controlHint(raw,'screen:pfd','keyboard',mode)
    assert.equal(label,mode)
    assert.doesNotMatch(body,/点击切换/)
  }
  assert.deepEqual(controlHint(raw,'screen:pfd','mouse',''),raw)
  const sensor=controlHint(['海拔高度','读取当前高度。','4250 ft'],'info:altitude','mouse','机库预览')
  assert.equal(sensor[1],'读取当前高度。')
})
