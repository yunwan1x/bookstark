import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrivals,arrivalsBlocks} from '../src/render/terminal-arrivals.js'

// Match the kit signature. A finite number in the finish slot used to
// slip through the geometry checks and fail only when B1 was rendered.
const finishAt={box:7,round:7,post:6,tube:4}
const finishes=new Set(['matte','alloy','walnut','polymer','rubber','leather','wool','stone','glass','lit',
  'oak','terrazzo','linen','brushed','lacquer','tyre','glazing'])
function validate(type,args){
  if(!(type in finishAt))return
  const index=finishAt[type]
  const material=args[index]??'matte'
  assert.ok(finishes.has(material),type+' finish '+material+' in '+args)
  assert.ok(Number.isInteger(args[index-1])&&args[index-1]>=0&&args[index-1]<=0xffffff,type+' tint '+args)
  if(type==='box'||type==='round')assert.ok(Number.isFinite(args[index+1]??0))
}
function build(hk){
  const geometry=[],moving=[]
  function kit(records){
    const k={hk,night:!hk}
    for(const op of ['box','round','post','tube','screen','photo','sign','seat','plant','bag']){
      k[op]=(...args)=>{validate(op,args);records.push([op,...args])}
    }
    k.animate=fn=>{
      const pieces=[]
      moving.push({pieces,update:fn(kit(pieces))})
    }
    return k
  }
  arrivals(kit(geometry))
  return {geometry,moving}
}
const hk=build(true),jp=build(false)
const near=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
function clear(u,d,w=0,l=0){
  for(const [x,z,a,b] of arrivalsBlocks){
    assert.ok(Math.abs(x-u)>=a+w+.29||Math.abs(z-d)>=b+l+.29,
      'obstacle '+[x,z,a,b]+' intrudes into '+[u,d,w,l])
  }
}
test('L1 central spine, both cross aisles, escalator reservations and all three exits remain clear',()=>{
  clear(0,48,1.1,48)
  clear(0,34,53.5,1)
  clear(0,86,53.5,2)
  clear(28.5,25.5,5.5,7.5)
  clear(-39.5,71,5.5,11)
  for(const u of [-32,0,32])clear(u,90,1.2,6)
  for(const d of [38,66]){
    const nearest=Math.min(...arrivalsBlocks.filter(([,z])=>z===d).map(([x,,a])=>Math.abs(x)-a))
    near(nearest,1.4)
  }
})
test('arrival actions and staff positions lie off the fixed furniture',()=>{
  for(const [u,d] of [[0,36.6],[6.5,48.15],[0,64.5],[5,81.6],[22.7,89.2],
    [-5.65,38.85],[5.65,38.85],[-5.65,66.9],[5.65,66.9],[40.8,52.8],[22.7,91.45]])clear(u,d)
  clear(3.25,48.15,3.25,0)
  clear(2.5,81.6,2.5,0)
  clear(22.7,87.6,0,1.6)
  for(const [u,d,w,l] of arrivalsBlocks){
    assert.ok(w>0&&l>0&&Math.abs(u)+w<=54&&d>=l&&d+l<=96)
  }
})
test('kit builds finite, bounded installations and localized signs in both regions',()=>{
  for(const scene of [hk,jp]){
    assert.deepEqual(new Set(scene.geometry.filter(([op])=>op==='screen').map(a=>a[6])),
      new Set(['passport','belt','belt01','belt02','map','arrivals','rail']))
    for(const [op,...args] of scene.geometry){
      assert.ok(args.flat().every(n=>typeof n==='string'||Number.isFinite(n)))
      if(op==='tube')continue
      const [u,y,d,w,h,l]=args
      assert.ok(Math.abs(u)<=54&&y>=0&&d>=0&&d<=96)
      if(['box','post','round'].includes(op)){
        assert.ok(w>0&&h>0&&l>0&&y>=h/2-.0001&&y+h/2<=5.2,op+' '+args)
      }
    }
  }
  const names=scene=>scene.geometry.filter(([op])=>op==='sign').map(a=>a[6])
  assert.ok(names(hk).includes('入境檢查    ↑'))
  assert.ok(names(jp).includes('入国審査    ↑'))
  assert.ok(names(jp).includes('01   手荷物受取'))
  assert.ok(names(hk).includes('02   行李提取'))
})
function pose(update,t){
  const o={position:{set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{}}
  update(o,t,{})
  return [o.position.x,o.position.y,-o.position.z,o.rotation.y]
}
test('each suitcase completes a full racetrack lap at 0.49 m/s without jumping or colliding',()=>{
  assert.equal(hk.moving.length,16)
  const period=(42+4.8*Math.PI)/.49
  const cases=hk.moving.map(({pieces,update})=>{
    assert.ok(pieces.length>=10)
    assert.ok(['lacquer','linen'].includes(pieces[0].at(-1)))
    assert.ok(pieces.every(item=>item.at(-1)===pieces[0].at(-1)))
    const first=pose(update,0),last=pose(update,period)
    for(let i=0;i<3;i++)near(first[i],last[i])
    return update
  })
  for(let step=0;step<=360;step++){
    const t=step*period/360
    const active=[]
    for(const update of cases){
      const [u,y,d,a]=pose(update,t)
      const [x,,z,b]=pose(update,t+.05)
      near(y,.574)
      near(Math.hypot(Math.max(0,Math.abs(Math.abs(u)-17)-10.5),d-52),2.4)
      near(Math.hypot(x-u,z-d),.49*.05)
      assert.ok(Math.cos(a-b)>.9999)
      for(const [px,pz] of active)assert.ok(Math.hypot(u-px,d-pz)>1.05)
      active.push([u,d])
    }
  }
})

test('visible floor contacts stay inside the captured obstacle plan',t=>{
  const missed=[]
  function check(u,d,kind){
    if(!arrivalsBlocks.some(([x,z,a,b])=>Math.abs(u-x)<=a+.0001&&Math.abs(d-z)<=b+.0001))
      missed.push([u,d,kind])
  }
  for(const [op,u,y,d,w,h,l] of hk.geometry){
    // Flush floor markings are traversable, unlike fixed appliances.
    if(op==='box'&&y===.011&&h===.01&&l===.049)continue
    if(op==='post'&&y-h/2<.035){
      for(let j=0;j<24;j++)check(u+w/2*Math.cos(j*Math.PI/12),d+w/2*Math.sin(j*Math.PI/12),op)
    }else if((op==='box'||op==='round')&&y-h/2<.035){
      for(const a of [-1,1])for(const b of [-1,1])check(u+w*a/2,d+l*b/2,op)
    }else if(op==='seat'||op==='plant')check(u,d,op)
  }
  t.diagnostic(hk.geometry.length+' static kit calls, '+arrivalsBlocks.length+' blocks, '+
    hk.geometry.filter(([op])=>op==='seat').length+' chairs')
  assert.deepEqual(missed.slice(0,8),[])
})

test('four-sided belt numbers and painted clear zones wrap around both carousels',()=>{
  for(const s of [-1,1]){
    const signs=hk.geometry.filter(([op,u,,,,,n])=>op==='sign'&&Math.abs(u-s*6.5)<.56&&n===(s>0?'01':'02'))
    assert.deepEqual(new Set(signs.map(item=>item[8])),new Set(['N','S','E','W']))
    const lines=hk.geometry.filter(([op,u,y,d,w,h,l,color])=>op==='box'&&s*u>0&&color===0xe5ab35)
    assert.equal(lines.length,50)
    for(const [,u,y,d,,h] of lines){
      near(Math.hypot(Math.max(0,Math.abs(Math.abs(u)-17)-10.5),d-52),3.706)
      assert.ok(y+h/2<.02)
    }
  }
})

test('both faces of each meeting point plate clear the rail posts and stripe',()=>{
  for(const scene of [hk,jp])for(const s of [-1,1]){
    const plates=scene.geometry.filter(([op,u,y,,,,,label])=>op==='sign'&&label==='Meeting point'&&u*s>0&&y<1)
    assert.equal(plates.length,4)
    for(const [,u,y,d,w,h,title,,face] of plates){
      const offset=u-s*2.96
      assert.ok(Math.abs(offset)>.026)
      assert.equal(face,offset>0?'E':'W')
      assert.ok(title.endsWith(s>0?'B':'A'))
      assert.ok(y+h/2<.853-.074/2)
      for(let i=-2;i<=2;i++)assert.ok(Math.abs(d-74.12-i*1.55)>w/2+.027)
    }
  }
})
test('local island photographs and waiting bays are framed on both sides',()=>{
  for(const scene of [hk,jp]){
    const photos=scene.geometry.filter(([op])=>op==='photo')
    assert.equal(photos.length,8)
    for(const s of [-1,1])for(const [x,d,id] of [[17,52,scene===hk?6:7],[10.5,91.82,8]]){
      const pair=photos.filter(([,u])=>u===s*x)
      assert.deepEqual(pair.map(a=>a[7]),['S','N'])
      for(const [,,y,z,w,h,index,face] of pair){
        assert.equal(id,index)
        assert.ok(y>h/2&&w>3&&Math.abs(z-d)<.2)
        assert.equal(face,z>d?'N':'S')
      }
    }
    assert.deepEqual(new Set(scene.moving.map(m=>m.pieces[0].at(-1))),new Set(['linen','lacquer']))
    assert.equal(scene.geometry.filter(a=>a[8]==='tyre'&&a[4]===.242).length,336)
  }
})
