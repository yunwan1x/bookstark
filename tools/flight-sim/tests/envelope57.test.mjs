import {stores} from "../src/sim/gate-layout.js"
import {storefronts} from '../src/render/gate-envelope-shops.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {height,span,roof,facade} from '../src/render/gate-envelope.js'

function capture(fn){
  const parts={},data={}
  for(const key of ['lining','girders','skin','glass','solid','rod','lit','timber','sign','shop']){
    data[key]=[]
    const record=(...args)=>data[key].push(args)
    parts[key]=['lining','girders','skin','glass','shop'].includes(key)?{quad:record}:record
  }
  fn({...parts,rand:()=>.5})
  return data
}
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y)
const top=([a,b,c])=>a[2]!==c[2]&&a[0]!==b[0]&&a[1]>7
test('01 continuous barrels and rectangular roof lights',()=>{
  const {glass,skin}=capture(roof)
  const panes=glass.filter(top)
  assert.equal(panes.length,72)
  for(const [a,b,c,d] of panes){
    close(a[2],b[2]);close(c[2],d[2]);close(a[0],d[0]);close(b[0],c[0])
    assert.ok(c[2]>a[2]&&b[0]>a[0])
  }
  for(let i=0;i<3;i++){
    close(height(-44+i*span),7.55)
    close(height(-44+(i+.5)*span),10.85)
  }
  assert.equal(skin.filter(face=>top(face)&&face[4]===0x574f43).length,432)
})

test('02 recessed acoustic backing, side returns and unbroken slat runs',()=>{
  const {skin,lining:faces}=capture(roof)
  assert.equal(faces.length,1728)
  for(const [a,b,c] of faces){
    close(b[0]-a[0],span/112-.016)
    close(c[2]-a[2],38/6-.024)
  }
  assert.equal(skin.filter(q=>q[4]===0x927753||q[4]===0x9c815f).length,2*faces.length)
})

test('03 folded parapet returns and weather cap cover every solid sector',()=>{
  const {skin}=capture(roof)
  const caps=skin.filter(q=>q[4]===0xb8c2c4)
  assert.equal(caps.length,72)
  const ends=skin.filter(q=>q[4]===0xe2e1db)
  assert.equal(ends.length,168)
  for(const [a,b,c] of ends)close(c[1]-b[1],.35)
  assert.equal(skin.filter(q=>q[4]===0xb0b6b4).length,336)
})

test('04 paired webs and full width flanges have no open joints',()=>{
  const {girders,solid}=capture(roof)
  const webs=girders.filter(q=>q[4]===0x849195)
  assert.equal(webs.length,84*7*2)
  assert.equal(solid.filter(q=>q[3]===.55).length,28)
  for(const [a,b,c,d] of webs){
    close(Math.abs(c[1]-b[1]),.322)
    assert.ok(Math.min(a[1],b[1],c[1],d[1])>7.15)
  }
})

test('05 diffuser axes match reflections, suspension ends touch shoes',()=>{
  const {solid,lit,rod}=capture(roof)
  assert.equal(lit.length,6)
  for(const [i,[x,y,z,w,h,len]] of lit.entries()){
    close(x,-44+(i+.5)*68/6)
    close(y,7.895);close(z,-73);close(len,37.62)
    assert.ok(solid.some(p=>p[0]===x&&p[3]>w&&p[1]-p[4]/2<y+h/2))
  }
  const hangers=rod.filter(q=>q[2]===.031)
  assert.equal(hangers.length,42)
  for(const [a,b] of hangers){
    close(a[1],8.1); close(b[1],height(a[0])-.503)
  }
})

test('06 glazing, trims and crash bars leave both apertures open',()=>{
  const {solid,lit,glass}=capture(facade)
  assert.equal(glass.filter(q=>q[0][1]===0&&q[0][2]===q[1][2]).length,18)
  for(const centre of [-12,12.5]){
    for(const [x,y,,w,h] of [...solid,...lit]){
      assert.ok(y-h/2>=3.1-1e-6||Math.abs(x-centre)-w/2>=1.7-1e-6)
    }
    for(const [a,b] of glass.filter(q=>q[0][2]===q[1][2])){
      assert.ok(a[1]>=3.1||b[0]<=centre-1.7+1e-6||a[0]>=centre+1.7-1e-6)
      assert.ok(b[0]-a[0]>1e-6)
    }
  }
})

test('07 side lights fit three rows of capped transoms without overlap',()=>{
  const {glass,solid}=capture(facade)
  for(const x of [-44,24]){
    const lights=glass.filter(([a,b])=>a[0]===x&&b[0]===x)
    assert.equal(lights.length,36)
    close(lights.reduce((sum,[a,b,c])=>sum+(b[2]-a[2])*(c[1]-b[1]),0),38*7.54)
    assert.equal(solid.filter(q=>q[0]===x&&q[3]===.31).length,12)
  }
})

test('08 veneer and metallic texture coordinates have nonzero area and metric grain',()=>{
  const {lining,girders}=capture(roof)
  for(const q of [...lining,...girders]){
    const uv=q[5]
    assert.ok((uv[2]-uv[0])*(uv[5]-uv[1])>0)
  }
  for(const q of lining){
    close(q[5][5]-q[5][1],2)
    close(q[5][2]-q[5][0],.172)
    close(q[0][0],q[3][0])
  }
})

test('09 retail doors align to clear aisles, handles anchor and shelf brackets meet posts',()=>{
  const {glass,solid,timber,shop}=capture(storefronts)
  assert.equal(shop.length,4)
  assert.equal(glass.length,24)
  for(const [a,b] of shop){
    const centre=(a[0]+b[0])/2
    for(const [x,,,w,h] of timber.filter(q=>q[4]===.92))assert.ok(Math.abs(x-centre)-w/2>=1)
  }
  const handles=solid.filter(q=>q[4]===.663)
  assert.equal(handles.length,8)
  for(const [x] of handles)assert.equal(solid.filter(q=>q[0]===x&&q[5]===.097).length,2)
  const posts=solid.filter(q=>q[4]===.89)
  assert.equal(posts.length,8)
  for(const [x] of posts)assert.equal(solid.filter(q=>q[0]===x&&q[5]===.566).length,2)
})

test('10 recessed ventilation grilles clear fascia, fit their bays and have retainers',()=>{
  const {solid,lit}=capture(storefronts)
  const blades=solid.filter(q=>q[4]===.031&&q[5]===.093)
  const units=stores.reduce((sum,s)=>sum+Math.ceil(s[2]/1.5),0)
  assert.equal(blades.length,6*units)
  assert.equal(solid.filter(q=>q[4]===.477).length,2*units)
  assert.equal(lit.filter(q=>q[1]===5.489).length,units)
  for(const [x,y,z,w,h,d] of blades){
    assert.ok(y-h/2>5.544&&y+h/2<6.09)
    assert.ok(stores.some(([a,b,c,f])=>Math.abs(a-x)+w/2<c&&z+d/2<b+f&&z>b+f-.14))
  }
})
