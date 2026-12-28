import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {credits} from '../src/vehicles/fleet.js'
import {tireWidth} from '../src/physics/footprint.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Vector3,Box3,Raycaster}=await import('three')
const {streetBody}=await import('../src/scenes/city/vehicle-lod.js')
const {wheelSpec,alloyAtlas}=await import('../src/vehicles/alloys.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}

const models=new Set(Array.from({length:28},(_,i)=>trafficModel(i)))
const samples=[]
for(const spec of models){
  const car=makeCar(spec,{stockTraffic:true})
  const levels=[spec.id==='m03'?1.06:1,spec.id==='su7'?1.14:1.236,spec.id==='et5'?.89:.61]
  for(const density of levels){
    const g=streetBody(car,spec,density)
    samples.push({spec,car,g,density,name:spec.id+' '+density})
    after(()=>g.dispose())
  }
  after(()=>car.children[0].material.dispose())
}
const close=(x,y,name)=>assert.ok(Math.abs(x-y)<.00004,name+' '+x+' vs '+y)

test('车身、牌照、轮胎与轮辋在三档简模中均无跨材质三角形和退化面',t=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  const bytes=[0,0,0],triangles=[0,0,0]
  for(const {g,density,name} of samples){
    const {position:p,surface:k,normal:n}=g.attributes
    for(let i=0;i<g.index.count;i+=3){
      const x=g.index.getX(i),y=g.index.getX(i+1),z=g.index.getX(i+2)
      assert.equal(k.getX(x),k.getX(y),name)
      assert.equal(k.getX(x),k.getX(z),name)
      a.fromBufferAttribute(p,x)
      b.fromBufferAttribute(p,y).sub(a)
      c.fromBufferAttribute(p,z).sub(a)
      assert.ok(b.cross(c).lengthSq()>1e-16,name+' triangle '+i/3)
    }
    for(let i=0;i<n.count;i++)close(a.fromBufferAttribute(n,i).length(),1,name)
    const j=density<1?2:density>1.1?1:0
    triangles[j]+=g.index.count/3
    for(const attr of [g.index,...Object.values(g.attributes)])bytes[j]+=attr.array.byteLength
  }
  t.diagnostic(models.size+' 款车，城市、高速中景、高速远景的三角面数 '+triangles+'，几何缓存字节数 '+bytes)
  for(const [i,max] of [4800,5800,2700].entries())assert.ok(triangles[i]<=max*models.size)
})

test('四轮的宽度、胎壁与轮辋半径、轮辐分叉按实际车型匹配，远处复用轮毂图集',()=>{
  for(const {g,car,spec,density,name} of samples){
    const {position:p,surface:k,uv}=g.attributes
    const {left,right,rearLeft,rearRight}=car.userData
    const {style,r,lip}=wheelSpec(spec,spec.tireRadius)
    const wheels=[left,right,rearLeft,rearRight].map(w=>({centre:w.position,width:0,rim:0,radius:0,spokes:0}))
    for(let i=0;i<p.count;i++){
      const tag=k.getX(i)
      if(tag<16)continue
      const w=wheels[+(p.getX(i)>0)+2*+(p.getZ(i)>0)]
      close(p.getY(i),Math.max(0,w.centre.y+uv.getX(i)),name)
      close(p.getZ(i),w.centre.z+uv.getY(i),name)
      const radius=Math.hypot(uv.getX(i),uv.getY(i))
      if(tag===16){
        w.width=Math.max(w.width,2*Math.abs(p.getX(i)-w.centre.x))
        w.radius=Math.max(w.radius,radius)
      }
      if(tag===17)w.rim=Math.max(w.rim,radius)
      if(tag===19)w.spokes+=.25
    }
    for(const [j,w] of wheels.entries()){
      close(w.width,tireWidth(spec,j>=2),name)
      close(w.rim,lip*r,name)
      close(w.radius,r,name)
      assert.equal(w.spokes,density<1?0:[10,6,10,20][style],name)
    }
  }
})

function plateBounds(geometry,sign){
  const {position:p,surface:k}=geometry.attributes,box=new Box3(),v=new Vector3()
  for(let i=0;i<p.count;i++){
    if(k.getX(i)===8&&sign*p.getZ(i)>0)box.expandByPoint(v.fromBufferAttribute(p,i))
  }
  return box
}
test('简化内置和独立车牌时，前后牌照的边界与高精车完全相同',()=>{
  for(const {g,car,name} of samples)for(const side of [-1,1]){
    const original=car.userData.sprung.at(-1).geometry
    const ref=plateBounds(original,side)
    assert.ok(!ref.isEmpty(),name)
    assert.deepEqual(plateBounds(g,side),ref,name)
  }
})

// Sample a 2.5 m square at the car from a driver's eye 24 m away.
// At each pixel keep only the nearest face. Counting triangles alone
// would accept both a thick red boot lid and a buried light guide.
function lightMask(g,spec,side){
  const size=240,scale=size/2.5,eye=1.22
  const depth=new Float64Array(size*size),mask=new Uint8Array(size*size)
  const {position:p,surface:k}=g.attributes,index=g.index?.array
  const points=Array.from({length:p.count},(_,i)=>{
    const f=1/(1-side*p.getZ(i)/24)
    return [size/2+p.getX(i)*scale*f,(eye+(p.getY(i)-eye)*f)*scale,f]
  })
  const limit=1/(1-.30*spec.l/24)
  for(let i=0;i<(index?.length??p.count);i+=3){
    const first=index?.[i]??i,tag=k.getX(first)
    const [x,y,z]=points[first],[u,v,w]=points[index?.[i+1]??i+1],[X,Y,Z]=points[index?.[i+2]??i+2]
    if(Math.max(z,w,Z)<limit)continue
    const det=(u-x)*(Y-y)-(v-y)*(X-x)
    if(Math.abs(det)<1e-10)continue
    const l=Math.ceil(Math.min(x,u,X)),r=Math.floor(Math.max(x,u,X))
    const b=Math.ceil(Math.min(y,v,Y)),t=Math.floor(Math.max(y,v,Y))
    const light=side<0?tag===4||tag>=10&&tag<=12:tag===5
    for(let j=b;j<=t;j++)for(let h=l;h<=r;h++){
      const s=((h-x)*(Y-y)-(j-y)*(X-x))/det,q=((j-y)*(u-x)-(h-x)*(v-y))/det
      if(s<0||q<0||s+q>1)continue
      const at=j*size+h,f=z+s*(w-z)+q*(Z-z)
      if(f>depth[at]){depth[at]=f;mask[at]=tag===8?2:+light}
    }
  }
  return mask
}
test('迎面和跟车时，日行灯、灯罩和细尾灯保留轮廓，格栅和车身不能挡住车牌',()=>{
  for(const side of [-1,1]){
    const reference=new Map()
    for(const {name,car,g,spec} of samples){
      if(!reference.has(car))reference.set(car,lightMask(car.children[0].geometry,spec,side))
      const a=reference.get(car),b=lightMask(g,spec,side)
      let total=0,common=0,plate=0
      for(let i=0;i<a.length;i++){
        if(a[i]===1)total++
        if(b[i]===1){total++;if(a[i]===1)common++}
        if(b[i]===2)plate++
      }
      const dice=2*common/total
      assert.ok(dice>(side<0?.72:.75),name+' '+(side<0?'front ':'rear ')+dice)
      const bounds=plateBounds(g,side),size=bounds.getSize(new Vector3())
      const pixels=240/2.5/(1-Math.abs(bounds.max.z)/24)
      assert.ok(plate>.88*size.x*size.y*pixels**2,name+' plate '+side+' '+plate)
    }
  }
})

test('近景整车与轮组逐面隔离材质，纵沟与胎肩使用同一接地平面',t=>{
  const checked=new Set()
  let count=0
  for(const {car,spec} of samples){
    for(const mesh of car.children){
      const g=mesh.geometry
      if(!g?.attributes.surface||checked.has(g))continue
      checked.add(g)
      const {surface:k,position:p,uv}=g.attributes
      const idx=g.index?.array
      for(let i=0;i<(idx?.length??k.count);i+=3){
        const a=k.getX(idx?.[i]??i),b=k.getX(idx?.[i+1]??i+1),c=k.getX(idx?.[i+2]??i+2)
        if(a!==b||a!==c)assert.fail(spec.id+' 面 '+i/3+' 混合材质 '+[a,b,c])
      }
      if(mesh!==car.userData.left&&mesh!==car.userData.rearLeft)continue
      count++
      const width=tireWidth(spec,mesh===car.userData.rearLeft)
      const grooves=new Set()
      for(let i=0;i<p.count;i++){
        const r=Math.hypot(p.getY(i),p.getZ(i))/spec.tireRadius
        if(r<.98)continue
        assert.equal(k.getX(i),6,spec.id)
        assert.equal(uv.getY(i),1)
        assert.ok(Math.abs(uv.getX(i)-.5-p.getX(i)/width)<.002)
        if(Math.abs(r-.982)<1e-5)grooves.add(uv.getX(i))
      }
      assert.equal(grooves.size,width<.21?3:4)
    }
  }
  assert.ok(count>=6)
  t.diagnostic(models.size+' 款车，共用 '+count+' 套轮组几何')
})


test('轮胎浮字采样各自的规格，前后异宽和未知规格留空',()=>{
  const old=globalThis.document,marks=[]
  const ctx={fillRect(){},drawImage(){},fillText:(text,x,y)=>marks.push({text,x,y})}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const {width,height}=alloyAtlas({})
    for(const spec of models){
      const {sidewall:v}=wheelSpec(spec,spec.tireRadius)
      const actual=marks.find(m=>Math.abs(m.x-v.x*width)<.01&&Math.abs(m.y-(1-v.y)*height)<.01)
      assert.equal(actual?.text,spec.tyre,spec.id)
      for(const override of [{rearTyre:'255/40 R19'},{tyre:'unknown'}])
        assert.equal(wheelSpec({...spec,...override},spec.tireRadius).sidewall.x,0)
    }
  }finally{
    if(old)globalThis.document=old
    else delete globalThis.document
  }
})

test('导入车漆法线减少相邻小角度折变，保留灯具、玻璃和镀铬的原法线',t=>{
  for(const {car,spec,density} of samples){
    if(density!==1.236&&density!==1.14)continue
    if(!['su7','golf'].includes(spec.id))continue
    const g=car.children[0].geometry,raw=g.clone()
    raw.computeVertexNormals()
    const {surface:k,normal:n}=g.attributes,original=raw.attributes.normal
    const a=new Vector3(),b=new Vector3()
    const dot=(x,y,i,j)=>a.fromBufferAttribute(x,i).dot(b.fromBufferAttribute(y,j))
    const panels=spec.id==='golf'?{front:[0,0],rear:[0,0],arch:[0,0],door:[0,0]}:
      {lid:[0,0],bumper:[0,0]}
    let before=0,after=0
    for(let i=0;i<n.count;i++){
      if(k.getX(i)!==1){
        assert.equal(n.getX(i),original.getX(i))
        assert.equal(n.getY(i),original.getY(i))
        assert.equal(n.getZ(i),original.getZ(i))
      }else if(dot(original,original,i,i)>.99)
        assert.ok(dot(n,original,i,i)>.94)
    }
    for(let j=0;j<g.index.count;j++){
      const i=g.index.getX(j),m=g.index.getX(j%3===2?j-2:j+1)
      if(k.getX(i)!==1||dot(original,original,i,m)<.90)continue
      const was=1-dot(original,original,i,m),now=1-dot(n,n,i,m)
      before+=was;after+=now
      const p=g.attributes.position
      const x=Math.abs(p.getX(i))/spec.w,z=p.getZ(i)/spec.l,y=p.getY(i)/spec.h
      if(spec.id==='golf'&&(y<.185||y>.56))continue
      const row=spec.id==='su7'?
        (z>.423&&y>.23&&y<.71?(y>.54?panels.lid:panels.bumper):null):
        z<-.41&&x<.4?panels.front:z>.407&&x>.15?panels.rear:
        x>.4&&z>.18?panels.arch:x>.45&&Math.abs(z)<.14?panels.door:null
      if(row){row[0]+=was;row[1]+=now}
    }
    for(const [part,[was,now]] of Object.entries(panels)){
      t.diagnostic(spec.id+' '+part+' '+(now/was).toFixed(3))
      assert.ok(was>1&&now<.59*was,part+' '+now+'/'+was)
    }
    assert.ok(after<.91*before)
    t.diagnostic(spec.id+' 相邻法线差平方和下降 '+Math.round(100*(1-after/before))+'%')
    raw.dispose()
  }
})

test('280TSI 保留前后中央车标，隐藏运动版铭牌及双圆形排气口',()=>{
  const {car,spec}=samples.find(x=>x.spec.id==='golf')
  const shell=car.children[0],{surface:k,position:p}=shell.geometry.attributes
  for(let i=0;i<p.count;i++){
    if(k.getX(i)!==3&&k.getX(i)!==11)continue
    const x=p.getX(i)/spec.w,y=p.getY(i)/spec.h,z=p.getZ(i)/spec.l
    assert.ok(!(Math.abs(x)<.035&&y>.499&&y<.52&&z>.475),'hatch')
    assert.ok(!(x>.183&&x<.225&&y>.429&&y<.444&&z<-.471),'grille')
    assert.ok(!(Math.abs(x)>.483&&y>.519&&y<.544&&z>-.237&&z<-.189),'wing')
  }
  for(const side of [-1,1]){
    const centre=new Raycaster(new Vector3(0,(side<0?.403:.555)*spec.h,4*side),new Vector3(0,0,-side))
    assert.ok(centre.intersectObject(shell,false)[0].point.z*side>.475*spec.l)
    for(const h of [.17,.18,.19,.20]){
      const ray=new Raycaster(new Vector3(side*.314*spec.w,h*spec.h,4),new Vector3(0,0,-1))
      const [hit]=ray.intersectObject(shell,false)
      assert.equal(k.getX(hit.face.a),15)
      assert.ok(hit.point.z>.45*spec.l&&hit.point.z<.476*spec.l)
    }
  }
})

test('SU7 前牌托在左右两侧均接到弧形保险杠，车牌仍处于车长范围内',()=>{
  const {car,spec}=samples.find(x=>x.spec.id==='su7')
  const [shell,mount]=car.children
  for(const x of [-.19,-.15,.15,.19]){
    const ray=new Raycaster(new Vector3(x,.319*spec.h,-4),new Vector3(0,0,1))
    const [nose]=ray.intersectObject(shell,false),hits=ray.intersectObject(mount,false).filter(hit=>hit.point.z<0)
    assert.ok(hits[0].point.z>=-spec.l/2)
    assert.ok(hits.at(-1).point.z>nose.point.z)
  }
})

test('SU7 和高尔夫采用独立轮面，左右共用几何，实心螺栓与城市车流的切削边随轮转动',()=>{
  const checked=new Set()
  for(const {spec,car,g,density} of samples){
    if(spec.id!=='su7'&&spec.id!=='golf')continue
    const {wheelFace,lip,r}=wheelSpec(spec,spec.tireRadius),aero=spec.id==='su7'
    assert.equal(wheelFace,aero?'aero':'turbine')
    assert.equal(car.userData.left.geometry,car.userData.right.geometry)
    if(!checked.has(spec.id)){
      checked.add(spec.id)
      const w=car.userData.left.geometry
      const {position:p,surface:k}=w.attributes
      const fillets=new Set(),tips=new Set()
      const count=aero?5:10
      for(let j=0;j<k.count;j++){
        const x=p.getX(j)/tireWidth(spec),y=p.getY(j),z=p.getZ(j)
        const d=Math.hypot(y,z)/(r*lip),a=Math.atan2(z,y)/Math.PI/2
        if(k.getX(j)===18&&d<.32&&x>.441)fillets.add((Math.floor(a*5)+5)%5)
        if(k.getX(j)===19&&d>.81&&d<.92)tips.add((Math.round((a-(aero?0:.05))*count)+count)%count)
      }
      assert.equal(fillets.size,5)
      assert.equal(tips.size,count)
    }
    const {surface:k}=g.attributes
    let lands=0
    for(let j=g.userData.wheelStart;j<k.count;j++)if(k.getX(j)===20)lands++
    assert.equal(lands,density>=1?4*10*4:0)
  }
  assert.equal(checked.size,2)
})

test('SU7 后备厢翻边法线与竖直外板分离，三角形位置及灯板分界仍与原包一致',()=>{
  const {car,spec}=samples.find(x=>x.spec.id==='su7')
  const {attributes:{position:p,surface:k,normal:n},index}=car.children[0].geometry
  const packet=readFileSync(new URL('../mods/su7.bin',import.meta.url))
  const count=packet.readUInt32LE(),faces=packet.readUInt32LE(4)
  assert.equal(index.count,faces*3)
  assert.ok(p.count>count&&p.count<count*1.06)
  const normals=new Vector3(),e1=new Vector3(),e2=new Vector3()
  let checked=0,fillets=0
  for(let i=0;i<index.count;i++){
    const before=packet.readUInt16LE(8+count*8+i*2),after=index.getX(i)
    if(before!==after){
      assert.equal(p.getX(after),p.getX(before))
      assert.equal(p.getY(after),p.getY(before))
      assert.equal(p.getZ(after),p.getZ(before))
      assert.equal(k.getX(before),1)
      assert.equal(k.getX(after),1)
    }
    if(i%3)continue
    const b=index.getX(i+1),c=index.getX(i+2)
    if(k.getX(after)!==1||p.getZ(after)<spec.l*.46||p.getY(after)<.91||
       p.getY(after)>1.02||Math.abs(p.getX(after))>.53)continue
    const a=new Vector3().fromBufferAttribute(p,after)
    e1.fromBufferAttribute(p,b).sub(a)
    e2.fromBufferAttribute(p,c).sub(a)
    const length=Math.max(e1.lengthSq(),e2.lengthSq(),e2.distanceToSquared(e1))
    const cross=e1.cross(e2),area=cross.length()
    // In the packet, a 2–3 mm wide taper cuts diagonally down the
    // boot from the return edge. The lower corner must not inherit
    // the normal of the thin upper deck at the other end of the cut.
    if(area>0&&area<.0006&&length>.081**2&&cross.z>.8*area&&
       Math.max(a.y,p.getY(b),p.getY(c))-Math.min(a.y,p.getY(b),p.getY(c))>.04&&
       [after,b,c].every(t=>Math.abs(p.getX(t))<.21&&p.getZ(t)>2.39&&p.getY(t)>.923)){
      for(const t of [after,b,c])assert.ok(n.getZ(t)>.96,'boot taper '+t)
      fillets++
    }
    if(area<.001||cross.normalize().z<.96)continue
    for(const vertex of [after,b,c]){
      const dot=normals.fromBufferAttribute(n,vertex).dot(cross)
      assert.ok(dot>.74,'facing '+dot+' vertex '+vertex)
      checked++
    }
  }
  assert.ok(checked>30&&fillets>0)
})
