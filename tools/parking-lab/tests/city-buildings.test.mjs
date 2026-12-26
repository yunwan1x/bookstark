import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {pose,LEN,junctions,edge,armLength} from '../src/scenes/city/route.js'
import {footway,track} from '../src/scenes/city/cycleway.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Batch}=await import('../src/scenes/city/geom.js')
const {skylinePlan,skyline,separate,fitCanopy}=await import('../src/scenes/city/skyline.js')
const {west}=await import('../src/scenes/city/pavement.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
const {streetLot}=await import('../src/scenes/city/building-plan.js')
const {sideStreet}=await import('../src/scenes/city/side-street.js')
const {intersections}=await import('../src/scenes/city/junctions.js')
hooks.deregister()

const lots=[]
for(let s=0;s<=LEN;s++)for(const side of [-1,1]){
  const site=streetLot(s,side)
  if(site)lots.push(site)
}

test('the neighbourhoods and the commercial centre have distinct built forms',()=>{
  const forms=(a,b)=>new Set(lots.filter(site=>site.s>=a&&site.s<b).map(site=>site.plan.form))
  const expected=[
    [0,540,['brick','mansion','garage','promenade']],
    [540,1366,['loggia','school','estate','station']],
    [track.begin,track.end,['office','lobby','gallery','atrium']],
    [5550,LEN,['garden','loggia','estate','brick']]
  ]
  for(const [start,end,types] of expected)for(const type of types)assert.ok(forms(start,end).has(type),type)
  const mall=[1746,1764,1782].map(s=>streetLot(s,1).plan)
  assert.deepEqual(mall.map(v=>v.form),['gallery','atrium','gallery'])
  assert.ok(mall[1].levels>mall[0].levels)
  const {sites}=skylinePlan()
  assert.ok(new Set(sites.filter(a=>a.hero).map(a=>a.landmark)).size>=4)
  for(const [start,end] of [[2420,2590],[2690,2840]]){
    const blocks=sites.filter(a=>a.s>=start&&a.s<end)
    assert.ok(blocks.some(a=>a.masonry)&&blocks.some(a=>!a.business)&&blocks.some(a=>a.hero))
  }
})

test('street frontage lots clear neighbouring lots and tower footprints',()=>{
  const {sites,streetRows}=skylinePlan()
  for(const [i,a] of streetRows.entries()){
    for(const b of sites)assert.ok(separate(a,b,1.5),a.s+' vs '+b.s)
    for(let j=0;j<i;j++)assert.ok(separate(a,streetRows[j],.1),a.s+' vs '+streetRows[j].s)
  }
  assert.ok(lots.some(a=>a.width<15),'inner bends need narrower frontages')
  for(const {s,side,width} of lots){
    const row=streetRows.find(a=>a.s===s&&a.x*side>0)
    assert.equal(row.d,width)
  }
})

test('cross-street shop walls leave room for the main street returns, eaves and planted yards',()=>{
  const walls=skylinePlan().sites.map(site=>({...site,low:-Infinity,high:Infinity}))
  function record(s,build){
    const b=new Batch({})
    b.cuboid=(p,w,h,d,colour,id)=>{
      if(id!=='wall')return
      const x=Math.cos(p.yaw),z=Math.sin(p.yaw)
      walls.push({s,p,low:p.y-h/2,high:p.y+h/2,axes:[[x,z,w/2],[z,-x,d/2]]})
    }
    build(b)
  }
  for(const lot of lots)record(lot.s,b=>address(b,lot))
  const first=walls.length
  for(const j of junctions)for(const side of [-1,1]){
    if(!j.side||j.side===side)record(j.s,b=>sideStreet(b,j,side))
  }
  assert.ok(walls.length>first)
  for(let i=first;i<walls.length;i++)for(let n=0;n<i;n++){
    const a=walls[i],b=walls[n]
    if(a.low>=b.high-.01||b.low>=a.high-.01)continue
    assert.ok(separate(a,b,.4),a.s+' vs '+b.s)
  }
})

test('side roads have a continuous surface into the next block or the wooded bend',()=>{
  const {sites}=skylinePlan()
  for(const j of junctions){
    const b=new Batch({}),{s}=j
    intersections(b,s,s+1)
    const mid=pose(s),c=Math.cos(mid.yaw),t=Math.sin(mid.yaw)
    const along=p=>(p.x-mid.x)*t-(p.z-mid.z)*c
    for(const side of [-1,1]){
      if(j.side&&side!==j.side)continue
      const end=armLength(j),lots=sites.filter(a=>a.remote&&a.s===s&&a.side===side)
      const ranges=[]
      for(const name of ['road','pave','grass']){
        const points=b.parts.get(name)?.p||[]
        for(let i=0;i<points.length;i+=12){
          const xs=[],ds=[]
          for(let k=i;k<i+12;k+=3){
            const x=points[k]-mid.x,z=points[k+2]-mid.z
            xs.push(side*(x*c+z*t))
            ds.push(x*t-z*c)
          }
          const left=Math.min(...xs),right=Math.max(...xs),a=Math.min(...ds),z=Math.max(...ds)
          if(right<90)continue
          if(name==='road'&&a<=.01&&z>=-.01)ranges.push([left,right])
          if(j.rural)continue
          // Both edges of a strip advance in the same direction, even
          // beyond the inner bend on the 526 m junction's right arm.
          assert.ok(ds[3]>ds[0]&&ds[2]>ds[1],'folded '+[s,side,name])
          if(name==='grass')continue
          // The end of the arm can taper significantly. Also project onto
          // the normals of the actual face, including the outer footway.
          for(const lot of lots){
            const x=side*lot.x,d=along(lot.p)
            if(left>x+lot.w/2+.5||right<x-lot.w/2-.5||a>d+lot.d/2+.5||z<d-lot.d/2-.5)continue
            const clear=xs.some((v,i)=>{
              const j=(i+1)%4,n=ds[j]-ds[i],m=v-xs[j]
              const span=xs.map((r,k)=>n*(r-x)+m*(ds[k]-d))
              const half=(Math.abs(n)*lot.w+Math.abs(m)*lot.d+Math.hypot(m,n))/2
              return Math.min(...span)>half||Math.max(...span)<-half
            })
            assert.ok(clear,
              'block overlaps '+[s,side,name,x,d,left,right,a,z])
          }
        }
      }
      let reach=90
      for(const [from,to] of ranges.sort((a,b)=>a[0]-b[0]))if(from<=reach+.01)reach=Math.max(reach,to)
      assert.ok(reach>=end+11.9,'abrupt end at '+[s,side,reach])
      if(j.rural){
        assert.equal(lots.length,0)
        assert.ok(b.parts.get('hills').p.length>320)
        continue
      }
      assert.ok(lots.some(a=>a.x*side>end+24&&Math.abs(along(a.p))<.01),'missing opposite block at '+[s,side])
    }
  }
})

test('the building skins leave a walking strip beyond both cycle tracks and road kerbs',()=>{
  for(const lot of lots){
    const {s,side}=lot,mid=pose(s)
    const b=new Batch({})
    address(b,lot)
    for(const key of ['wall','blocks','towers','shop','fascia','kit']){
      const points=b.parts.get(key)?.p
      if(!points)continue
      for(let i=0;i<points.length;i+=3){
        const x=points[i],z=points[i+2]
        const u=s+(x-mid.x)*Math.sin(mid.yaw)-(z-mid.z)*Math.cos(mid.yaw)
        const local=pose(u)
        const across=(x-local.x)*Math.cos(local.yaw)+(z-local.z)*Math.sin(local.yaw)
        assert.ok(side*(across-footway(u,side))>3,key+' near '+s)
      }
    }
  }
})

test('even a tree seeded inside an expressway tower is replanted clear of its walls and the road',()=>{
  const {sites}=skylinePlan()
  for(const {s,x,side} of sites){
    if(s<2340||s>3980||Math.abs(x)>65)continue
    const kerb=side>0?edge(s):west(s)
    const tree=fitCanopy(s,kerb,side,side*(x-kerb),21)
    assert.ok(tree,s)
    const p=pose(s,tree.x),r=tree.height*.56
    assert.ok(side*(tree.x-kerb)>r+1.7)
    for(const site of sites){
      const dx=p.x-site.p.x,dz=p.z-site.p.z
      const gaps=site.axes.map(([a,b,width])=>Math.max(0,Math.abs(a*dx+b*dz)-width))
      assert.ok(Math.hypot(...gaps)>r+.4,s+' vs '+site.s)
    }
  }
})

test('architecture streams in the existing batches with valid atlas coordinates and bounded mesh cost',()=>{
  const allowed=new Set(['wall','slab','trim','kit','crown','shop','blocks','towers','fascia','glow','glass','grass','leaf','pave','paint','lineShade'])
  function verify(build){
    const b=new Batch({})
    build(b)
    assert.equal(b.root.children.length,0)
    let faces=0
    for(const [name,{p,idx,uv}] of b.parts){
      assert.ok(allowed.has(name),name)
      if(name==='lineShade'){
        const opacity=b.parts.get(name).level
        assert.equal(opacity.length,p.length/3)
        assert.ok(opacity.every(v=>v>0&&v<=1))
      }
      assert.equal(uv.length*3,p.length*2)
      assert.ok(p.every(Number.isFinite)&&uv.every(Number.isFinite))
      faces+=idx.length/3
      if(name==='towers')for(let i=0;i<uv.length;i+=8){
        const kind=Math.floor(uv[i]/32)
        assert.ok(kind>=0&&kind<=3)
        for(let j=2;j<8;j+=2)assert.equal(Math.floor(uv[i+j]/32),kind)
      }
      if(['kit','fascia','shop','blocks','leaf'].includes(name))assert.ok(uv.every(v=>v>=0&&v<=1),name)
    }
    assert.ok(faces>0)
    return faces
  }
  const {sites,byStation}=skylinePlan()
  const nearby=lots.reduce((sum,lot)=>sum+verify(b=>address(b,lot)),0)
  let distant=0
  for(const s of byStation.keys())distant+=verify(b=>skyline(b,s))
  assert.ok(nearby/lots.length<385)
  assert.ok(distant/sites.length<265)
})
