import test from 'node:test'
import assert from 'node:assert/strict'
import {scenes,makeLayout} from '../src/scenes/garage/layout.js'
import {adjacentScene,bindScenePick,sceneTitle,sceneMenu,siteInfo} from '../src/ui/scene-picker.js'

test('换场或失去指针捕获后不延用旧滑动，新的点按、键盘和滑动都可操作',()=>{
  const calls=[]
  const button={setPointerCapture(){},hasPointerCapture:()=>true,releasePointerCapture(){}}
  const reset=bindScenePick(button,{stepScene:i=>calls.push(i),selectScene:()=>calls.push('open')})
  const down={button:0,isPrimary:true,pointerId:7,clientX:120,clientY:30}
  const up={...down,clientX:48}
  for(const cancel of [reset,button.onpointercancel,button.onlostpointercapture]){
    button.onpointerdown(down)
    cancel(down)
    button.onpointerup(up)
    button.onclick({detail:1})
    assert.deepEqual(calls,[])
  }
  button.onclick({detail:0})
  button.onpointerdown(down);button.onpointerup(up);button.onclick({detail:1})
  button.onpointerdown(down);button.onpointerup(down);button.onclick({detail:1})
  assert.deepEqual(calls,['open',1,'open'])
})

test('场景菜单的顺序独立于存档编号，左右成对展示，手动限制只出现在对应按钮上',()=>{
  const order=[3,0,7,4,9,8,11,10,13,12,1,2,5,6,14,15,16,17,18,19,20,21]
  assert.equal(new Set(order.map(sceneTitle)).size,scenes.length)
  for(const [pos,i] of order.entries()){
    assert.equal(adjacentScene(i,1),order[(pos+1)%order.length])
    assert.equal(adjacentScene(i,-1),order.at(pos-1))
    const menu=sceneMenu(i,scenes.map((_,j)=>j===i?'起点不可用':''))
    const entries=[...menu.matchAll(/<button data-scene="(\d+)"[^>]*>.*?<\/button>/gs)]
    assert.deepEqual(entries.map(m=>Number(m[1])),order)
    for(const [html,id] of entries){
      assert.equal(html.includes('仅手动'),Number(id)===i)
      assert.equal(html.includes('aria-pressed="true"'),Number(id)===i)
      assert.ok(html.includes(sceneTitle(id)))
    }
    assert.doesNotMatch(menu,/undefined|NaN/)
  }
})

test('两种方向的入口净宽和白线宽分别按实际布局显示，出库测实体车位',()=>{
  for(const [i,scene] of scenes.entries()){
    const info=siteInfo(makeLayout(i))
    assert.doesNotMatch(info,/undefined|NaN/)
    if(scene.kind)assert.ok(sceneTitle(i).startsWith(scene.side===1?'右侧':'左侧'))
    if(i===5||i===6)assert.match(info,/车道宽 3.80 m · 026 号位 · 宽 2.60 m × 长 5.65 m/)
    if(scene.kind==='protruding')assert.match(info,/宽 2.75 m.*入口净宽 2.57 m/)
    if(scene.kind==='double')assert.match(info,/入口净宽 2.38 m · 两侧柱面之间/)
    if(scene.kind==='single')assert.match(info,/入口净宽 2.50 m · 柱面/)
    if(scene.kind==='wall')assert.match(info,/入口净宽 2.50 m · 侧墙/)
  }
})
