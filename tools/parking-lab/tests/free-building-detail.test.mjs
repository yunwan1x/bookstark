import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {pose} from '../src/scenes/city/route.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Batch,cell}=await import('../src/scenes/city/geom.js')
const {Ray,Vector3}=await import('three')
const {shopDetails}=await import('../src/scenes/city/building-plan.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
const {housingDetails}=await import('../src/scenes/free/housing.js')
const {market,plotSite,template}=await import('../src/scenes/free/frontage-plan.js')
const {place,photoUV}=await import('../src/scenes/free/blocks-materials.js')
const {tower}=await import('../src/scenes/free/blocks.js')
hooks.deregister()

const sides=[-1,1],origin={x:0,y:0,z:0,yaw:0}

test('商街同侧相邻和正对面的橱窗都不撞图，整圈保留所有店铺',()=>{
  const road={id:'shops',length:855}
  const row=(j,side)=>template(road,36+18*j,side,j)
  const tenants=id=>sides.map(d=>shopDetails(plotSite(id),d))
  for(const side of sides){
    const seen=new Set()
    for(let j=0;j<market.length;j++){
      const id=row(j,side)
      seen.add(id)
      for(const other of [row(j+1,side),row(j,-side)]){
        const both=[...tenants(id),...tenants(other)]
        for(const key of ['n','k'])assert.equal(new Set(both.map(t=>t[key])).size,4,id+' / '+other)
      }
    }
    assert.deepEqual(seen,new Set(market))
  }
})

function facade(materials,id,seed,draw){
  const batch=new Batch(materials)
  place(batch,'plot'+id,origin,source=>{
    draw?.()
    const site=plotSite(id)
    address(source,site,housingDetails)
    return pose(id,site.setback,.034)
  },1,seed)
  return batch.parts.get('blockPhoto')
}

test('重复使用街铺模板时只变窗墙饰面，门头和店面照片不串色，重入保留原样',()=>{
  const materials={}
  let builds=0
  const render=seed=>facade(materials,450,seed,()=>builds++)
  const a=render(0),palette=new Set()
  let displays=0
  for(let seed=1;seed<=10;seed++){
    const b=render(seed)
    assert.deepEqual(b.uv,a.uv)
    assert.deepEqual(b.p,a.p)
    for(let j=0;j<a.uv.length;j+=8){
      const i=j*3/2,colour=b.c.slice(i,i+12)
      if(a.uv[j]>.5&&a.uv[j]<.875&&a.uv[j+1]>.25){
        if(a.c[i])palette.add((b.c[i]/a.c[i]).toFixed(4))
      }else{
        assert.deepEqual(colour,a.c.slice(i,i+12))
        if(a.uv[j]<.5&&a.uv[j+1]>.1875)displays++
      }
    }
  }
  assert.ok(palette.size>=3&&displays>0)
  assert.deepEqual(render(0),a)
  assert.equal(builds,1)
})

test('住宅卷帘固定在整扇窗内侧的轨道高度，避开首层店招和阳台栏杆',()=>{
  const materials={},drops=new Set()
  for(const id of market){
    const {p,uv}=facade(materials,id,0),windows=[],blinds=[]
    // Roof plant screens use the same louvres above the last floor.
    const roof=4.34+plotSite(id).plan.levels*3.12
    for(let i=0;i<uv.length;i+=8){
      const j=i*3/2
      const pane={x:p[j],bottom:p[j+1],top:p[j+7],l:p[j+2],r:p[j+5]}
      if(pane.bottom<4.25||pane.bottom>roof||Math.abs(pane.x-p[j+3])>.001)continue
      if(uv[i]>.5&&uv[i]<.875&&uv[i+1]>.625)windows.push(pane)
      if(uv[i]>5/6&&uv[i]<11/12&&uv[i+1]<1/12)blinds.push(pane)
    }
    for(const b of blinds){
      const window=windows.find(w=>b.l>w.l&&b.r<w.r&&b.bottom>w.bottom&&b.top<w.top&&
        b.x<w.x&&b.x>w.x-.06)
      assert.ok(window,'卷帘与窗洞错位 '+id)
      const drop=b.top-b.bottom
      assert.ok(drop>.47&&drop<1.75)
      drops.add(drop.toFixed(1))
    }
  }
  assert.ok(drops.size>=5)
})

test('住宅和写字楼在完整楼层处收台，封闭露台且机房完全坐落在顶板上',()=>{
  for(const office of [false,true]){
    let retreats=0
    for(let seed=0;seed<20;seed++){
      const b=new Batch({})
      tower(b,origin,seed,office,14)
      assert.deepEqual([...b.parts.keys()],['blockPhoto','solid'])
      const {p}=b.parts.get('blockPhoto')
      const rise=office?3.8:3.1
      const at=i=>{
        const points=[]
        for(let j=0;j<p.length;j+=3)if(Math.abs(p[j+1]-i*rise)<.001)points.push([p[j],p[j+2]])
        return [0,1].map(d=>Math.max(...points.map(v=>Math.abs(v[d]))))
      }
      const base=at(0),roof=at(14)
      assert.ok(base[0]>8&&base[1]>6&&roof[0]>5&&roof[1]>4)
      const slabs=b.parts.get('solid').p,step=roof[0]<base[0]-.1
      assert.equal(slabs.length,(step?3:2)*72)
      if(step){
        retreats++
        const level=Math.round(slabs[1]/rise)
        assert.ok(level>=4&&level%4===0)
        assert.deepEqual(at(level),base)
        assert.ok(Math.abs(slabs[0])>base[0]&&Math.abs(slabs[2])>base[1])
        assert.ok(slabs[1]<level*rise&&slabs[7]>level*rise)
      }
      const start=slabs.length-72
      assert.ok(Math.abs(slabs[start+1]-slabs[start-72+7])<.02)
      for(let j=start;j<slabs.length;j+=3)
        assert.ok(Math.abs(slabs[j])<roof[0]&&Math.abs(slabs[j+2])<roof[1])
    }
    assert.ok(retreats>0&&retreats<20)
  }
})

test('公寓照片与突出门楣对齐，净高不低于 2.1 米且不超出两侧门柱',()=>{
  const materials={},id=108,site=plotSite(id)
  const lobby=sides.map(d=>shopDetails(site,d)).find(t=>t.n===4)
  const batch=new Batch(materials)
  place(batch,'plot'+id,origin,source=>{
    address(source,site,housingDetails)
    return pose(id,site.front,.034)
  })
  const {p,uv}=batch.parts.get('blockPhoto')
  const photo=photoUV('shop',cell(4,2,4))
  const close=(a,b)=>Math.abs(a-b)<.001
  let sill,head
  for(let i=0;i<uv.length;i+=8){
    const j=i*3/2
    if(!close(uv[i],photo[0])||!close(uv[i+1],photo[1])||!close(p[j],-.008))continue
    assert.ok(close((p[j+2]+p[j+5])/2,lobby.u))
    const fraction=(uv[i+5]-uv[i+1])/(photo[5]-photo[1])
    sill=p[j+1]
    // The photographed bronze hood starts 54% of the way up the image.
    head=sill+(p[j+7]-sill)*.54/fraction
  }
  assert.ok(Number.isFinite(head))
  const metal=batch.parts.get('finish').p
  let count=0
  for(let i=0;i<metal.length;i+=12){
    if(Math.abs(metal[i+1]-head)>.025||metal[i+7]-metal[i+1]<.19)continue
    if(Math.abs(metal[i+2]-lobby.u)>lobby.width*.18)continue
    assert.ok(metal[i+1]-sill>=2.1)
    assert.ok(metal[i]>=-.302&&metal[i+3]>=-.302)
    count++
  }
  assert.equal(count,4)
})

// Cast from just outside the doors. An intact wall at the old address
// would occlude the whole recess, even with a correctly modelled counter.
function across(parts,y,z,glass){
  const ray=new Ray(new Vector3(-.232,y,z),new Vector3(1,0,0))
  const point=new Vector3(),tri=[new Vector3(),new Vector3(),new Vector3()]
  let x=Infinity
  for(const [name,{p,idx}] of parts){
    if(glass?name!=='entryGlass':!['blockPhoto','solid','finish'].includes(name))continue
    for(let i=0;i<idx.length;i+=3){
      for(let j=0;j<3;j++)tri[j].fromArray(p,idx[i+j]*3)
      if(ray.intersectTriangle(...tri,false,point))x=Math.min(x,point.x)
    }
  }
  return x
}

test('七类街铺的近柜、玻璃与后墙在入口内独立可见，卷闸和取餐窗保留原墙',()=>{
  const seen=new Set(),materials={}
  for(const id of market){
    const site=plotSite(id),b=new Batch(materials)
    place(b,'plot'+id,origin,source=>{
      address(source,site,housingDetails)
      return pose(id,site.front,.034)
    })
    for(const dir of sides){
      const {n,u,width,shutter,pickup}=shopDetails(site,dir)
      if(shutter||pickup||n===4||width<6){
        const x=across(b.parts,1.105,u,true)
        assert.ok(x===Infinity||x<0)
        assert.ok(across(b.parts,1.105,u,false)<.001)
        continue
      }
      seen.add(n)
      const pane=n===3||n===7?-.184:-.156
      // Above both pulls, to the right of the centre stile.
      const door=u+.55
      assert.ok(Math.abs(across(b.parts,2.035,door,true)+.052)<.00001)
      const back=across(b.parts,2.035,door,false)
      assert.ok(back>3.46&&back<4.61,id+' / '+n+' / '+back)
      for(const side of sides){
        const z=u+side*width*.304
        assert.ok(Math.abs(across(b.parts,.86,z,true)-pane)<.00001)
        const counter=across(b.parts,.86,z,false)
        assert.ok(counter>.27&&counter<1.51,id+' / '+n+' / '+counter)
        assert.ok(Math.abs(across(b.parts,2.111,z,false)-back)<.00001)
      }
    }
  }
  assert.deepEqual(seen,new Set([0,1,2,3,5,6,7]))
})

test('纵向货架按单柜宽度摆放，药房中岛保持通道净空',()=>{
  const trades=new Set()
  for(const id of market){
    const b=new Batch({}),site=plotSite(id)
    address(b,site,{...housingDetails,interior(batch,f,shop){
      const first=batch.parts.get('retail')?.p.length??0
      housingDetails.interior(batch,f,shop)
      if(![0,1,3,5].includes(shop.n))return
      trades.add(shop.n)
      const {p}=batch.parts.get('retail')
      const point=new Vector3(),a=new Vector3(),c=new Vector3()
      const into=new Vector3().fromArray(f.point(0,0,1)).sub(point.fromArray(f.point(0,0,0)))
      const edge=new Vector3().fromArray(f.point(1,0,0)).sub(point)
      let walls=0,counters=0
      for(let i=first;i<p.length;i+=12){
        a.fromArray(p,i).sub(point);c.fromArray(p,i+3).sub(point)
        const w=a.distanceTo(c)
        if(Math.abs(a.dot(into)-c.dot(into))>.1){
          assert.ok(w>.79&&w<1.36,[id,shop.n,w])
          walls++
        }else if(shop.n===5&&a.dot(into)<2){
          assert.ok(w>.7&&w<1.73,[id,shop.n,w])
          const left=a.dot(edge)/edge.lengthSq(),right=c.dot(edge)/edge.lengthSq()
          assert.ok(right<=shop.left-.269||left>=shop.right+.269,[id,left,right])
          counters++
        }
      }
      assert.ok(walls>=6&&walls<=8,shop.n+' / '+walls)
      if(shop.n===5)assert.ok(counters>=2)
    }})
  }
  assert.deepEqual(trades,new Set([0,1,3,5]))
})
