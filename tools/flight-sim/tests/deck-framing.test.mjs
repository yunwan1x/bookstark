import test from 'node:test'
import assert from 'node:assert/strict'
import {deckFrame,deckPinch} from '../src/render/deck-framing.js'

// These are canvas sizes. The seven-key touch pad leaves a different
// height in portrait and in landscape. Neither is the window height.
const views=[[390,778],[320,508],[390,844],[320,690],[568,296],[844,373],
  [768,960],[960,720],[1366,768],[1672,941],[2560,1080],[3440,1440],[320,844]]
const modes=['pilot','wide','modes','power','ceiling','fmc','progress','radios','left','right',
  'pfd','nd','engines','status','standby']
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)

test('every station uses equal horizontal and vertical scale, including zoom limits and pan stops',()=>{
  for(const [x,y] of views)for(const airbus of [true,false])for(const id of modes){
    for(const z of [1,1.42,2.85])for(const d of [0,1,-1]){
      const f=deckFrame(id,x,y,airbus,z,d*1e4,-d*1e4)
      close(x/f.w,y/f.h)
      const repeat=deckFrame(id,x,y,airbus,z,f.panX,f.panY)
      close(repeat.ox,f.ox)
      close(repeat.oy,f.oy)
      assert.ok(f.w>0&&f.h>0&&Math.abs(f.shift)<=26)
      if(!d){close(f.panX,0);close(f.panY,0)}
      if(f.w<=1672){
        // The side window reveal lives outside the flat instrument plate.
        // The portrait and control close-ups still stop at the front jamb.
        const alongSill=!f.focused&&f.h*z<=941+1e-8&&f.w>836
        const reach=alongSill?Math.min(1060,.75*(f.w-836)):0
        assert.ok(f.ox>=-reach-1e-8&&f.ox+f.w<=1672+reach+1e-8)
        if(d&&alongSill)close(d<0?-f.ox:f.ox+f.w-1672,reach)
      }
    }
  }
})

test('the normal forward frame keeps the flight path and the entire primary instrument row clear',()=>{
  for(const [width,height] of views){
    const f=deckFrame('pilot',width,height,false)
    const x=n=>(n-f.ox)*width/f.w,y=n=>(n-f.oy)*height/f.h
    assert.ok(x(574)>0&&x(1033)<width&&y(620)>0)
    // Include the approach horizon above the glareshield and the lower
    // PFD digits above the seat bar. The engine display stays tappable.
    assert.ok(y(168)>height*.12&&y(440)<height*.8)
    if(width<height)assert.ok(y(822)<height-40)
    assert.ok(width-x(1185)>=24)
    assert.ok(width-x(836)>0)
    close(x(836),width/2)
  }
})

test('rotating through tall and wide canvases leaves no implicit pan on the next frame',()=>{
  for(const id of modes){
    let f=deckFrame(id,390,778,true)
    const initial={...f}
    for(const [w,h] of [...views,[390,778]])f=deckFrame(id,w,h,true,1,f.panX,f.panY)
    assert.deepEqual(f,initial)
  }
})

test('standard widescreen fits the original shell before revealing the side windows',()=>{
  for(const mode of ['pilot','wide'])for(const airbus of [true,false]){
    for(const [width,height] of [[960,540],[1366,768],[1920,1080],[1672,941]]){
      const f=deckFrame(mode,width,height,airbus)
      assert.equal(f.w,1672)
      assert.equal(f.ox,0)
      close(f.h/f.w,height/width)
      assert.ok(f.oy>=0&&f.oy<=.5)
      close(f.oy+(f.h/2),470.5)
    }
    for(const [width,height] of [[844,373],[2560,1080],[3440,1440]]){
      const f=deckFrame(mode,width,height,airbus)
      assert.ok(f.ox< -200&&f.ox+f.w>1872)
      close(f.ox+f.w/2,836)
      close(f.oy+f.h/2,470.5)
    }
  }
})

test('a drag from the wide windshield can follow both window sills to the aft post',()=>{
  for(const mode of ['pilot','wide'])for(const [w,h] of [[844,373],[1366,768],[2560,1080],[3840,1080]]){
    const home=deckFrame(mode,w,h,true)
    const left=deckFrame(mode,w,h,true,1,-1e4),right=deckFrame(mode,w,h,true,1,1e4)
    for(const frame of [left,right]){
      close(frame.w,home.w)
      close(frame.h,home.h)
      close(frame.oy,home.oy)
      assert.ok(frame.ox>=-1084&&frame.ox+frame.w<=1672+1084)
    }
    close(left.panX,-right.panX)
    if(w/h<2.5){
      assert.ok(-left.panX/left.w>.28)
      assert.ok(left.ox< -590&&right.ox+right.w>2262)
    }
  }
})

test('the pilot roof appears progressively and stays fixed when zooming or moving a head',()=>{
  let previous=1
  for(let width=650;width<=1810;width++){
    const f=deckFrame('pilot',width,1000,true)
    assert.ok(f.liner>=0&&f.liner<=previous&&previous-f.liner<.01)
    close(f.liner,deckFrame('pilot',width,1000,true,2.85,300,500).liner)
    previous=f.liner
  }
  assert.equal(previous,0)
})

test('overhead pinch fixes the plate point under the moving fingers, then both ends remain reachable',()=>{
  for(const airbus of [true,false])for(const [width,height] of [[390,844],[320,568],[320,844]]){
    const frame=deckFrame('ceiling',width,height,airbus)
    const gesture={width,height,factor:2.24,x:.7,y:.29,u:.32,v:.29}
    const {zoom,frame:moved}=deckPinch('ceiling',airbus,1,0,0,gesture)
    close(frame.ox+gesture.x*frame.w,moved.ox+gesture.u*moved.w)
    close(frame.oy+gesture.y*frame.h,moved.oy+gesture.v*moved.h)
    const stop=deckPinch('ceiling',airbus,1,0,0,{...gesture,x:.76}).frame
    close(stop.ox+stop.w,1672)
    // Preserve the reading lamps and the windshield heat switch at
    // either end of the lower row in the ordinary, unzoomed view.
    assert.ok(frame.ox<50&&frame.ox+frame.w>1622)
    for(const [d,x] of [[1,1452],[-1,164]]){
      const f=d>0?moved:deckFrame('ceiling',width,height,airbus,zoom,moved.panX-1.6*moved.w,moved.panY)
      assert.ok(f.ox<x-52&&f.ox+f.w>x+52)
      assert.ok(76*1.215*width/f.w>=40)
    }
    for(const [factor,limit] of [[100,2.85],[.001,1]]){
      const result=deckPinch('ceiling',airbus,zoom,moved.panX,moved.panY,{...gesture,factor})
      close(result.zoom,limit)
    }
  }
})

test('phone overhead rail fits between the header and the seat strip at both pan limits',()=>{
  // Envelope of the two physical housings. The electrical rack begins at
  // -297 - 232*1.215. The rain selectors flank the PA panel.
  const first=-297-232*1.215,last=184+78/2
  for(const [width,height] of [[390,844],[320,568],[320,690],[320,844],[430,932],[540,720],[640,640]]){
    for(const z of [1,1.7,2.24,2.85]){
      const limits=[-1e4,0,1e4].map(panY=>{
        const f=deckFrame('ceiling',width,height,true,z,0,panY)
        return {first:(first-f.oy)*height/f.h,last:(last-f.oy)*height/f.h}
      })
      const room=height-96-72
      assert.ok(limits[0].first>=96&&limits[2].last<=height-72)
      if(limits[1].last-limits[1].first+5<=room){
        for(const l of limits)assert.ok(l.first>=96&&l.last<=height-72)
      }
    }
    // The same touch sequence as the real browser test, with integer pixels.
    if(width>390)continue
    const u=n=>Math.round(n*width),y=Math.round(.29*height)/height
    const result=deckPinch('ceiling',true,1,0,0,{width,height,
      x:(u(.68)+u(.83))/(2*width),y,u:(u(.15)+u(.49))/(2*width),v:y,
      factor:(u(.49)-u(.15))/(u(.83)-u(.68))})
    const f=result.frame
    assert.ok((last-f.oy)*height/f.h<=height-72,'lower row blocked at '+width+'×'+height)
    assert.ok((first-f.oy)*height/f.h>=96,'upper edge clipped')
  }
})
