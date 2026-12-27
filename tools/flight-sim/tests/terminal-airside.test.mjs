import test from 'node:test'
import assert from 'node:assert/strict'
import {airside,airsideBlocks} from '../src/render/terminal-airside.js'

function capture(hk){
  const k={hk,night:!hk},items=[],moving=[]
  for(const kind of ['box','round','post','tube','screen','sign','photo','bag','plant','seat'])
    k[kind]=(...p)=>items.push([kind,...p])
  k.animate=build=>{
    const model=[]
    const tick=build({post:(...p)=>model.push(p),bag:(...p)=>model.push(p)})
    moving.push({model,tick})
  }
  airside(k)
  return {items,moving}
}

const clear=(x,d,pad=.29)=>!airsideBlocks.some(([a,b,w,h])=>
  Math.abs(x-a)<w+pad&&Math.abs(d-b)<h+pad)
function path(...points){
  for(let j=1;j<points.length;j++){
    const [x,d]=points[j-1],[u,v]=points[j],n=Math.ceil(Math.hypot(u-x,v-d)*20)
    for(let i=0;i<=n;i++){
      const a=x+(u-x)*i/n,b=d+(v-d)*i/n
      assert.ok(clear(a,b),`Blocked at ${a},${b}`)
    }
  }
}
test('L2 furniture respects the central route, transverse street, moving walks and arrival core',()=>{
  for(const [x,d,w,h] of airsideBlocks){
    assert.ok([x,d,w,h].every(Number.isFinite)&&w>0&&h>0)
    assert.ok(Math.abs(x)+w<=54&&d-h>=0&&d+h<=34)
    const near=Math.abs(x)-w-.29,far=Math.abs(x)+w+.29,low=d-h-.29,high=d+h+.29
    assert.ok(near>=3)
    assert.ok(high<=16||low>=18)
    assert.ok(near>=36||far<=5||high<=10.6||low>=13.4)
    assert.ok(x+w+.29<=23||x-w-.29>=34||high<=18||low>=33)
  }
})
test('entrances, cashier, food, VIP and staff are accessible with pedestrian clearance',()=>{
  path([0,0],[0,17],[-16,17],[-16,24.5],[-16,27.15],[-23,27.15])
  path([-16,24.5],[-16,30.4],[-23,30.4],[-23,29.8])
  path([0,17],[-41,17],[-41,22.5],[-41,23.8],[-45,23.8])
  path([-41,22.5],[-41,31.12])
  path([0,17],[12.5,17],[12.5,27.7])
  path([12.5,27.7],[12.5,28.17],[7.63,28.17],[7.63,30.4],[12.5,30.4])
  for(const sign of [-1,1]){
    const x=45*sign
    path([0,17],[x,17],[x,5.3],[x,1.4],[49*sign,1.4],[49*sign,2.2])
    assert.ok(!clear(x,.19))
  }
})
for(const hk of [true,false])test('airside fixtures, decals and turntables • '+(hk?'HK':'JP'),t=>{
  const {items,moving}=capture(hk)
  const of=type=>items.filter(a=>a[0]===type)
  for(const [kind,x,y,d,w,h,length,...rest] of items){
    assert.ok([x,y,d,w,h,length,...rest].flat().every(v=>typeof v!=='number'||Number.isFinite(v)))
    if(kind==='tube')continue
    assert.ok(Math.abs(x)<54&&y>=0&&y<=9&&d>=0&&d<34)
    if(['sign','screen','photo','box','post','round'].includes(kind))assert.ok(w>0&&h>0)
    if(kind==='box'||kind==='round'||kind==='post'){
      assert.ok(kind==='post'||length>0)
      const hw=w/2,hd=kind==='post'?hw:length/2
      assert.ok(y-h/2>=-1e-6&&y+h/2<=9)
      if(y-h/2<2)for(const j of [-1,1])for(const i of [-1,1])
        assert.ok(!clear(x+hw*i,d+hd*j,.001),[kind,x,y,d,w,h,length].join(','))
    }
  }
  const screens=of('screen')
  assert.ok(screens.every(a=>Math.abs(a[4]/a[5]-16/9)<1e-6))
  assert.deepEqual(screens.map(a=>a[6]).sort(),['food','g07','g08'])
  for(const side of [-1,1]){
    const board=screens.find(a=>a[1]===side*49)
    assert.equal(board[6],side<0?'g07':'g08')
    assert.equal(board[7],'N')
  }
  assert.ok(of('sign').some(a=>a[7]===(hk?'免稅店':'免税店')))
  assert.equal(of('seat').length,196)
  assert.equal(moving.length,2)
  for(const {model,tick} of moving){
    assert.equal(model.length,2)
    const obj={position:{set(x,y,z){this.anchor=[x,y,-z]}},rotation:{}}
    tick(obj,0,{})
    const yaw=obj.rotation.y,[x,y,d]=obj.position.anchor
    assert.ok(!clear(x,d)&&y>0)
    tick(obj,15,{})
    assert.deepEqual(obj.position.anchor,[x,y,d])
    assert.ok(Number.isFinite(obj.rotation.y)&&obj.rotation.y!==yaw)
  }
  t.diagnostic(items.length+' kit calls, '+airsideBlocks.length+' walk blocks, '+moving.length+' animated groups')
})

test('shop returns wrap all exterior corners and retail ranges have distinct headers',()=>{
  const {items}=capture(true)
  const panels=items.filter(a=>a[0]==='sign')
  for(const x of [-52,-30,-28,-5,4,21]){
    const wall=panels.filter(a=>Math.abs(a[1]-x)<.2&&['E','W'].includes(a[8]))
    assert.equal(wall.length,3)
    assert.ok(wall.every(a=>a[3]-a[4]/2>19.42&&a[3]+a[4]/2<33))
  }
  const ranges=panels.filter(a=>a[3]>32.5&&a[2]===2.943)
  assert.equal(new Set(ranges.map(a=>a[6])).size,4)
  const pastries=items.filter(a=>a[0]==='post'&&a[4]===.061&&a[5]===.042)
  assert.equal(pastries.length,2)
  assert.ok(pastries.every(a=>a[3]>28.56&&a[3]<29.64))
})

for(const hk of [true,false])test('framed displays, product cuts and regional prints • '+(hk?'HK':'JP'),t=>{
  const {items}=capture(hk)
  const photos=items.filter(a=>a[0]==='photo'),boxes=items.filter(a=>a[0]==='box')
  const indices=Array.from(new Set(photos.map(a=>a[6]))).sort()
  assert.deepEqual(indices,[0,1,2,3,4,5,hk?6:7,8])
  for(const finish of ['oak','terrazzo','linen','brushed','lacquer'])
    assert.ok(boxes.some(a=>a[8]===finish),finish)
  const gaps=[]
  for(const [,x,y,d,w,h,index,face,crop] of photos){
    assert.ok(['S','E','W'].includes(face))
    if(crop){
      const [l,top,r,v]=crop
      assert.ok(l>=0&&top>=0&&r>.042&&v>.042&&l+r<=1.000001&&top+v<=1.000001)
      // The kit trims 0.007 of the full atlas at each edge of a tile.
      const ratio=(r-.042)/(v-.042)/(w/h)
      assert.ok(Math.abs(ratio-1)<.09,'distortion on '+index+' '+ratio)
    }
    const side=face!=='S'
    const through=boxes.find(([,u,b,z,width,height,depth])=>
      Math.abs(y-b)<(h+height)/2&&Math.abs(x-u)<(width+(side?0:w))/2&&
      Math.abs(d-z)<(depth+(side?w:0))/2)
    assert.ok(!through,`photo ${index} intersects ${through}`)
    const gap=boxes.filter(([,u,b,z,width,height,depth])=>
      Math.abs(y-b)+h/2<=height/2&&
      (side?Math.abs(d-z)+w/2<=depth/2:Math.abs(x-u)+w/2<=width/2))
      .map(([,u,,z,width,,depth])=>side?(face==='E'?x-u:u-x)-width/2:z-d-depth/2)
      .filter(g=>g>.001&&g<.018)
    assert.ok(gap.length,`missing support for ${index} at ${[x,y,d]}`)
    gaps.push(Math.min(...gap))
  }
  for(const family of [0,1,2,5]){
    const rows=photos.filter(a=>a[6]===family&&a[7]==='S').sort((a,b)=>a[2]-b[2])
    assert.equal(rows.length,family===5?2:3)
    for(let j=1;j<rows.length;j++){
      const a=rows[j-1],b=rows[j]
      assert.ok(b[2]-a[2]>(a[5]+b[5])/2)
      assert.ok(b[8][1]+b[8][3]-.042<a[8][1])
    }
  }
  for(const [,x,y,d,w,h,index,face] of photos){
    if(face!=='S'||![3,4].includes(index))continue
    const menu=items.filter(a=>a[0]==='sign'&&a[1]===x&&Math.abs(a[3]-d)<.1)
    assert.equal(menu.length,3)
    assert.ok(menu.every(a=>a[2]+a[5]/2<y-h/2))
  }
  t.diagnostic(photos.length+' panels, backing clearance '+[Math.min(...gaps),Math.max(...gaps)].map(g=>(g*1000).toFixed(1)).join('–')+' mm')
})

test('flacons have supported shoulders, narrow necks and distinct closures within the shelf',t=>{
  const {items}=capture(true)
  const necks=items.filter(a=>a[0]==='post'&&a[4]===.035&&a[3]>23&&a[1]<-5)
  const heights=new Set(),caps=new Set(),placed=[]
  assert.ok(necks.length>60)
  for(const [,x,y,d] of necks){
    const stack=items.filter(a=>['post','round'].includes(a[0])&&a[1]===x&&a[3]===d&&a[2]>y-.31&&a[2]<y+.14&&a[4]<.2)
      .sort((a,b)=>a[2]-b[2])
    const throat=stack.findIndex(a=>a[2]===y)
    assert.ok(throat>=4&&throat===stack.length-3)
    assert.ok(stack[throat-3][4]>stack[throat-2][4]&&stack[throat-2][4]>stack[throat-1][4]&&stack[throat-1][4]>.035)
    for(let i=1;i<stack.length;i++){
      const a=stack[i-1],b=stack[i]
      assert.ok(Math.abs(b[2]-a[2]-(b[5]+a[5])/2)<1e-7)
      assert.ok(b[4]<.19)
    }
    const cap=stack.at(-1),base=stack[0],height=cap[2]+cap[5]/2-base[2]+base[5]/2
    assert.ok(height<.412)
    const bottom=base[2]-base[5]/2
    assert.ok(items.some(([kind,u,b,z,w,h,length])=>
      (kind==='box'||kind==='round')&&Math.abs(b+h/2-bottom)<1e-7&&
      Math.abs(u-x)+base[4]/2<=w/2&&Math.abs(z-d)+base[4]/2<=length/2))
    assert.ok(placed.every(([u,b,z,h])=>bottom>=b+h||b>=bottom+height||Math.hypot(u-x,z-d)>.18))
    placed.push([x,bottom,d,height])
    caps.add(cap[6])
    heights.add(height.toFixed(3))
  }
  assert.equal(heights.size,5)
  assert.equal(caps.size,5)
  t.diagnostic(necks.length+' bottles, heights in metres '+Array.from(heights).sort())
})
