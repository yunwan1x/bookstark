import test from 'node:test'
import assert from 'node:assert/strict'
import {gazeOffset,lessonPosition} from '../src/training/lesson-placement.js'

test('844 横屏看右镜时看前方按钮让出内镜，按钮不能移入预警区',()=>{
  const bar={left:330,right:514,top:44,bottom:88}
  const cabin={left:100,right:348,top:50,bottom:123}
  const hazard={left:673,right:836,top:55,bottom:83,weight:100}
  const area={left:0,right:844}
  const dx=gazeOffset(area,bar,[cabin,hazard])
  assert.ok(bar.left+dx>cabin.right&&bar.right+dx<hazard.left)
  assert.equal(gazeOffset(area,bar,[{...cabin,top:98},hazard]),0)
  assert.equal(gazeOffset(area,bar,[cabin,{...hazard,left:519}]),0)
})

test('026 观察点，升高 6 cm 的驾驶位仍可点左镜，转头时讲解避开镜子',()=>{
  const area={left:8,right:908,top:49,bottom:370}
  for(const glass of [
    {left:0,top:267,right:119,bottom:353},
    {left:316,top:210,right:480,bottom:302},
    {left:404,top:257,right:501,bottom:314}
  ]){
    const {x,y}=lessonPosition(area,308,139,[{...glass,weight:500}])
    assert.ok(x>=area.left&&x+308<=area.right&&y>=area.top&&y+139<=area.bottom)
    assert.ok(x>=glass.right+5||x+308<=glass.left-5||y>=glass.bottom+5||y+139<=glass.top-5)
  }
})
test('竖屏两侧不能绕开时，讲解可以绕到镜子上方',()=>{
  const pane={left:122,top:292,right:166,bottom:335,weight:500}
  const {x,y}=lessonPosition({left:8,right:312,top:58,bottom:369},300,161,[pane])
  assert.ok(x>=8&&x<=12&&y>=58&&y+161<=pane.top-5)
})
