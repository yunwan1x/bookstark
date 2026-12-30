import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {pose as cityPose} from '../src/scenes/city/route.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {busStation} from '../src/scenes/free/traffic-path.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {StreetBatch:Batch,coats}=await import('../src/scenes/free/finishes.js')
const {shadeTree,lowPlanter}=await import('../src/scenes/free/planting.js')
const {housingDetails}=await import('../src/scenes/free/housing.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
const {streetLot}=await import('../src/scenes/city/building-plan.js')
const {streetBlocks,aboveRamp,entranceGarden}=await import('../src/scenes/free/blocks.js')
const {photoUV}=await import('../src/scenes/free/blocks-materials.js')
const {crossroads}=await import('../src/scenes/free/corners.js')
const {buildSlice,buildNodes}=await import('../src/scenes/free/street-model.js')
const {entrance}=await import('../src/scenes/free/entrance.js')
const {expressRoad}=await import('../src/scenes/free/express-road.js')
const {mountain}=await import('../src/scenes/free/mountain.js')
const {landscape}=await import('../src/scenes/free/landscape.js')
const {cityBelt}=await import('../src/scenes/free/city-belt.js')
const {tunnels,tunnelMix,cabinExposure,rampCeiling,rampLintel}=await import('../src/scenes/free/valley.js')
const {worldLight}=await import('../src/rendering/world-light.js')
const {canopyFootprints}=await import('../src/scenes/highway/stop-materials.js')
const {Group,MeshBasicMaterial,Raycaster,DoubleSide,Vector3,Vector4,
  Matrix4,PerspectiveCamera,OrthographicCamera}=await import('three')
hooks.deregister()

const net=configureStreets(makeNetwork(addExpress),33)
const materials={solid:true,blockPhoto:true,blockLeaf:true,finish:true,entryGlass:true,contact:true,pool:true}
function tile(road,start){
  const b=new Batch(materials)
  streetBlocks(b,road,start,Math.min(start+100,road.length))
  return b.parts
}

test('street details stay outside the drivable space up to city bus height',t=>{
  let tiles=0,faces=0
  // Sample quads and their centres. Road covers and grilles are flush
  // with the asphalt. The 3.29 m bus is the tallest urban vehicle.
  function sample(x,y,z){
    if(y<.05||y>7.5)return
    const q=net.nearest(x,z,y-1.65)
    if(!q||q.dist>12||y-q.y<.05||y-q.y>3.3)return
    const edge=q.road.edge(q.s,Math.sign(q.offset))
    if(q.dist<edge-.01)assert.fail(q.road.id+' at '+q.s+' m, obstruction '+[x,y,z])
  }
  for(const road of net.roads){
    if(!['city','alley'].includes(road.kind)||road.id==='yard')continue
    let frontages=0
    for(let a=0;a<road.length;a+=100){
      const parts=tile(road,a)
      tiles++
      if(parts.has('blockPhoto'))frontages++
      for(const [name,{p,c,uv,idx}] of parts){
        assert.ok(Object.hasOwn(materials,name),name)
        if(name==='finish'){
          const {level}=parts.get(name)
          assert.equal(level.length,p.length/3)
          assert.ok(level.every(k=>Number.isInteger(k)&&k>=0&&k<coats.size))
        }
        assert.equal(p.length%12,0)
        assert.equal(c.length,p.length)
        assert.equal(uv.length*3,p.length*2)
        assert.ok(p.every(Number.isFinite)&&c.every(Number.isFinite))
        assert.ok(uv.every(v=>v>=0&&v<=1))
        assert.ok(idx.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3))
        for(let i=0;i<p.length;i+=12){
          let x=0,y=0,z=0
          for(let j=i;j<i+12;j+=3){
            sample(p[j],p[j+1],p[j+2])
            x+=p[j];y+=p[j+1];z+=p[j+2]
          }
          sample(x/4,y/4,z/4)
          faces++
        }
      }
    }
    assert.ok(frontages>0,road.id)
  }
  t.diagnostic(tiles+' street tiles, '+faces+' quads checked')
})

test('a streamed bus stop has one timetable, remains aligned and rebuilds identically',()=>{
  const school=net.get('school'),key=Math.floor(busStation/100)*100
  const timetable=photoUV('schedule')
  const first=tile(school,key)
  let count=0
  for(const a of [key-100,key,key+100]){
    const {p,uv}=(a===key?first:tile(school,a)).get('blockPhoto')
    for(let i=0;i<uv.length;i+=8){
      if(!timetable.every((u,k)=>u===uv[i+k]))continue
      const j=i/2*3,q=net.nearest(p[j],p[j+2],0)
      assert.equal(q.road.id,'school')
      assert.ok(Math.abs(q.s-busStation)<7&&q.offset>q.road.edge(q.s,1))
      count++
    }
  }
  assert.equal(count,1)
  tile(net.get('old'),100)
  assert.deepEqual(tile(school,key),first)
})

function sceneMaterials(){
  const stub=new MeshBasicMaterial()
  return new Proxy({},{get:()=>stub})
}

test('各镜头只裁掉完整落在视锥外的街道索引，阴影按灯光位置裁剪，测量仍用全量几何',()=>{
  const road=net.get('ramp'),materials=sceneMaterials()
  const b=buildSlice(materials,road,{a:0,z:100,segments:road.stretches.filter(s=>s.m<100)})
  const driver=new PerspectiveCamera(65,1.67,.045,355)
  const mirror=new PerspectiveCamera(49,2,.14,160)
  const sun=new OrthographicCamera(-32,32,28,-28,2,128)
  driver.position.set(92,1.15,1.79);driver.lookAt(107,1,1.79)
  mirror.position.set(92,1.1,.81);mirror.lookAt(72,1,1.2)
  sun.position.set(74,57,27);sun.lookAt(78,0,1)
  const point=new Vector4(),matrix=new Matrix4()
  try{
    for(const angle of [0,-.14]){
      b.root.rotation.y=angle
      b.root.updateMatrixWorld(true)
      for(const camera of [driver,mirror,sun]){
        camera.updateMatrixWorld(true)
        let trimmed=0
        for(const mesh of b.root.children){
          const g=mesh.geometry,{position}=g.attributes
          const full={...g.drawRange}
          matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
          const clip=k=>{
            const i=g.index.getX(k)
            point.set(position.getX(i),position.getY(i),position.getZ(i),1).applyMatrix4(matrix)
            const {x,y,z,w}=point
            return (x< -w?1:0)|(x>w?2:0)|(y< -w?4:0)|(y>w?8:0)|(z< -w?16:0)|(z>w?32:0)
          }
          if(camera===sun)mesh.onBeforeShadow(null,mesh,driver,sun,g)
          else mesh.onBeforeRender(null,null,camera,g)
          const {start,count}=g.drawRange
          const end=Math.min(start+count,g.index.count)
          trimmed+=g.index.count-(end-start)
          for(let i=0;i<g.index.count;i+=3){
            if(i>=start&&i<end)continue
            assert.ok(clip(i)&clip(i+1)&clip(i+2),[mesh.name,i,angle,camera.type])
          }
          if(camera===sun)mesh.onAfterShadow(null,mesh,driver,sun,g)
          else mesh.onAfterRender(null,null,camera,g)
          assert.deepEqual(g.drawRange,full)
        }
        assert.ok(trimmed>0,camera.type)
      }
    }
  }finally{b.dispose();materials.solid.dispose()}
})

test('entrance, lockers and booth keep opaque finishes in a single opaque batch',()=>{
  const g=new Group(),keys=new Set(),materials=sceneMaterials()
  entrance(g,materials)
  g.traverse(o=>{
    if(!o.isMesh)return
    keys.add(o.name)
    const a=o.geometry.attributes
    if(o.name!=='finish')return
    assert.equal(a.level.count,a.position.count)
    const finishes=new Set(a.level.array)
    for(const [name,i] of coats)if(finishes.has(i))keys.add(name)
  })
  for(const k of ['entryGlass','entryPrint','grate','metal','teak','stone','enamel','plastic','foil','rubber'])
    assert.ok(keys.has(k),k)
})

test('小区住宅的立面落在基座上，两侧草地不覆盖地库斜坡',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide})
  const b=new Batch(new Proxy({},{get:()=>mat}))
  aboveRamp(b)
  for(const _ of b.bake()){}
  const positions=b.root.getObjectByName('blockPhoto').geometry.attributes.position
  const bases=b.root.children.filter(mesh=>mesh.name==='finish'||mesh.name==='pave')
  const down=new Vector3(0,-1,0),towers=new Set()
  for(let i=0;i<positions.count;i++){
    const p=new Vector3().fromBufferAttribute(positions,i)
    if(Math.abs(p.y-1.65)>.001||p.x>45)continue
    const row=Math.round(p.z/28)
    towers.add(row)
    p.y+=.02
    assert.ok(new Raycaster(p,down,0,.022).intersectObjects(bases).length,'楼座 '+row)
  }
  assert.equal(towers.size,5)
  // Survey the actual planted slab. Keep the roof and recessed light
  // housings below the soffit, all the way to the crest of the opening.
  const up=new Vector3(0,1,0),deck=b.root.getObjectByName('pave')
  for(const side of [-3.1,-1.7,0,1.7,3.1])for(let i=0;i<=32;i++){
    const {x,y,z}=net.get('ramp').pose(rampLintel.s-i/8,side)
    const hits=new Raycaster(new Vector3(x,y,z),up,0,9).intersectObject(deck)
    assert.ok(hits[0].distance>rampCeiling+.03)
    assert.ok(Math.abs(hits.at(-1).point.y-1.65)<.0001)
  }
  const garden=new Batch(b.m)
  entranceGarden(garden)
  for(const _ of garden.bake()){}
  const turf=garden.root.getObjectByName('turf')
  for(const x of [28,52,81,112])for(const z of [-63,-26,-3,0,3,26,63]){
    const ray=new Raycaster(new Vector3(x,.1,z),down,0,.2)
    assert.equal(ray.intersectObject(turf).length>0,Math.abs(z)>4)
  }
  b.dispose();garden.dispose();mat.dispose()
})

test('the ramp roof and lintel intercept sunlight until the cabin reaches the opening',()=>{
  const materials=sceneMaterials(),road=net.get('ramp'),root=new Group()
  materials.pave.side=DoubleSide
  buildNodes(root,net,materials)
  const slice=buildSlice(materials,road,{a:0,z:100,segments:road.stretches.filter(s=>s.m<100)})
  const roof=root.userData.canopy.getObjectByName('Ramp canopy').getObjectByName('pave')
  const wall=slice.root.getObjectByName('pave')
  const sun=worldLight.sunDirW.value
  for(const mesh of [roof,wall])assert.ok(mesh.castShadow&&mesh.receiveShadow)
  const cast=(s,offset,height)=>{
    const {x,y,z}=road.pose(s,offset)
    return new Raycaster(new Vector3(x,y+height,z),sun,0,8).intersectObjects([roof,wall])[0]
  }
  assert.equal(cast(26,1.7,.03).object,roof)
  const lintel=cast(39,1.7,.03)
  assert.equal(lintel.object,roof)
  assert.ok(Math.abs(lintel.point.x-65)<.24)
  assert.equal(cast(43,-3.42,.03).object,wall)
  assert.equal(cast(43,1.7,.03),undefined)
  const sample=(s,day=1,cloud=0)=>{
    const {x,y,z}=road.pose(s,1.7)
    return cabinExposure(new Vector3(),{day,info:net.nearest(x,z,y)},y,cloud,sun)
  }
  assert.deepEqual(sample(36),sample(36,.12,1))
  assert.equal(sample(36).x,0)
  assert.ok(sample(36).z>sample(36).y)
  assert.deepEqual(sample(52).toArray(),[1,1,1])
  let prev=sample(36)
  for(let i=1;i<=260;i++){
    const s=36+i*.05,cur=sample(s)
    assert.ok(cur.x>=prev.x&&cur.x-prev.x<.032,s)
    assert.ok(cur.y>=prev.y&&cur.z>=prev.z,s)
    if(cast(s,1.7,1.1))assert.ok(cur.x<.51,s)
    else assert.ok(cur.x>.36,s)
    prev=cur
  }
  slice.dispose()
  root.traverse(m=>m.geometry?.dispose())
  materials.pave.dispose()
})

test('road, wall and bridge geometry has finite metre coordinates and correctly sized lighting attributes',()=>{
  const library=sceneMaterials(),seen=new Set()
  for(const [id,a] of [['ramp',0],['school',400],['shops',100],['yard',0],['bridge',300],['G3park',0]]){
    const road=net.get(id),z=Math.min(a+100,road.length)
    const segments=road.stretches.filter(s=>s.m>=a&&s.m<z)
    const b=buildSlice(library,road,{a,z,segments})
    for(const mesh of b.root.children){
      const {position,uv,level}=mesh.geometry.attributes
      seen.add(mesh.name)
      assert.equal(position.count,uv.count)
      assert.ok(position.array.every(Number.isFinite)&&uv.array.every(Number.isFinite),id+' '+mesh.name)
      if(level)assert.equal(position.count,level.count)
      if(mesh.name==='blockPhoto'&&id==='shops'){
        assert.ok(level.array.some(x=>x>.1))
        assert.ok(level.array.some(x=>x===0))
      }
    }
    b.dispose()
  }
  for(const k of ['pool','water','court','pavers','repair','contact','finish','entryGlass'])assert.ok(seen.has(k),k)
})

test('the paint filter uses measured end sections only for survey stripes and keeps the raycast edges',()=>{
  const library=sceneMaterials(),widths=new Set()
  let marked=0,plain=0,bends=0
  for(const [id,a] of [['ramp',0],['school',400],['village',100],['river',100],['G3park',0]]){
    const road=net.get(id),z=Math.min(a+100,road.length)
    const segments=road.stretches.filter(s=>s.m>=a&&s.m<z)
    const b=buildSlice(library,road,{a,z,segments})
    const {stripeAcross:axis,position:p}=b.root.getObjectByName('paint').geometry.attributes
    assert.equal(axis.count,p.count)
    for(let i=0;i<p.count;i+=4){
      if(!axis.getX(i)&&!axis.getY(i)){
        for(let j=i;j<i+4;j++)assert.equal(Math.hypot(axis.getX(j),axis.getY(j)),0)
        plain++
        continue
      }
      for(const [l,r]of [[i,i+1],[i+3,i+2]]){
        const dx=axis.getX(l),dz=axis.getY(l)
        assert.equal(dx,axis.getX(r))
        assert.equal(dz,axis.getY(r))
        // The packed axes refer to the original double-precision survey.
        // The world positions in a streamed vertex buffer are float32.
        assert.ok(Math.abs(p.getX(r)-p.getX(l)-dx)<.0005)
        assert.ok(Math.abs(p.getZ(r)-p.getZ(l)-dz)<.0005)
        const mm=Math.round(Math.hypot(dx,dz)*1000)
        assert.ok([112,115,140,180].includes(mm),id+' / '+mm)
        widths.add(mm)
      }
      if(axis.getX(i)!==axis.getX(i+3)||axis.getY(i)!==axis.getY(i+3))bends++
      marked++
    }
    b.dispose()
  }
  assert.ok(marked>100&&plain>0&&bends>0)
  assert.deepEqual(widths,new Set([112,115,140,180]))
})

test('street templates retain recessed glazing, cloth awnings, timber seats and metal frames',()=>{
  const shops=tile(net.get('shops'),100)
  assert.ok(shops.get('entryGlass').p.length>=12)
  assert.ok(shops.get('finish').level.includes(coats.get('cloth')))
  const bus=tile(net.get('school'),Math.floor(busStation/100)*100)
  for(const k of ['teak','metal','rubber'])assert.ok(bus.get('finish').level.includes(coats.get(k)))
  assert.ok(bus.get('entryGlass').p.length>=24)
  assert.ok(bus.get('contact').p.length>=9*12)
})

test('toll joint coordinates follow both plazas, approach patches and corrugated rails stay finite',()=>{
  const b=new Batch({})
  expressRoad(net,(_,draw)=>draw(b))
  const {uv,p}=b.parts.get('cement')
  const count=new Map()
  for(let j=0;j<p.length;j+=3){
    const site=net.express.sites.find(o=>o.toll&&Math.hypot(p[j]-o.base.x,p[j+2]-o.base.z)<150)
    const q=site.world(uv[j/3*2],uv[j/3*2+1])
    assert.ok(Math.hypot(q.x-p[j],q.z-p[j+2])<1e-5)
    count.set(site.key,1)
  }
  assert.equal(count.size,2)
  assert.ok(b.parts.get('repair').p.length>=5*36)
  assert.ok(b.parts.get('finish').level.includes(coats.get('metal')))
  for(const part of b.parts.values())assert.ok(part.p.every(Number.isFinite)&&part.uv.every(Number.isFinite))
})

test('canopy contact shadows follow the separate toll, fuel and charging roofs',()=>{
  for(const site of net.express.sites){
    const b=new Batch({}),materials={}
    canopyFootprints({site:{...site,levelCourt:true},b,materials,point:(...p)=>p})
    const a=b.parts.get('canopyShade')
    if(site.refuge){assert.equal(a,undefined);continue}
    assert.equal(materials.canopyShade.depthWrite,false)
    const centres=[]
    for(let j=0;j<a.p.length;j+=12){
      centres.push([(a.p[j]+a.p[j+6])/2,(a.p[j+2]+a.p[j+8])/2])
      assert.ok(a.p[j+1]>.025&&a.p[j+1]<.05)
    }
    assert.deepEqual(centres,site.toll?[[44.75,0]]:[[43.2,-35],[43.2,36],[57,92]])
  }
})

test('the tactile path passes between the platform post and the bench without a break',()=>{
  const r=net.get('school'),a=500,z=600
  const b=buildSlice(sceneMaterials(),r,{a,z,segments:r.stretches.filter(s=>s.m>=a&&s.m<z)})
  const {position,color}=b.root.getObjectByName('pavers').geometry.attributes
  const kerb=r.pose(busStation,r.edge(busStation,1))
  let length=0
  for(let i=0;i<position.count;i+=4){
    if(color.getZ(i)>.2||position.getX(i)<kerb.x)continue
    const d=kerb.z-position.getZ(i),end=kerb.z-position.getZ(i+2)
    if(end<=-6.33||d>=6.33)continue
    assert.ok(position.getX(i)-kerb.x>1&&position.getX(i+1)-kerb.x<1.55)
    assert.ok(position.getX(i+2)-kerb.x<1.55&&position.getX(i+3)-kerb.x>1)
    assert.ok(Math.abs(position.getX(i+1)-position.getX(i)-.37)<.0001)
    length+=Math.min(6.33,end)-Math.max(-6.33,d)
  }
  assert.ok(Math.abs(length-12.66)<.001)
  b.dispose()
})

test('new junctions, commercial buildings and guide boards clear the full bus envelope',()=>{
  const mat=new MeshBasicMaterial(),m=new Proxy({},{get:()=>mat})
  const scan=(root,id)=>root.traverse(child=>{
    const a=child.geometry?.attributes.position?.array
    if(!a)return
    for(let j=0;j<a.length;j+=3){
      const x=a[j],y=a[j+1],z=a[j+2]
      if(y<.22||y>3.35)continue
      const q=net.nearest(x,z,y-1.65)
      if(!q?.road.edge||q.dist>10.5||y-q.y<.22||y-q.y>3.3)continue
      const edge=q.road.edge(q.s,Math.sign(q.offset))
      // Only a registered roadwork obstacle may take up the shoulder.
      // Its visible mesh must stay inside the collision volume and leave
      // the passing coach (centre 1.54 m from the line) room for mirrors.
      if(q.road.works&&q.offset>=3.15&&q.dist<edge-.01){
        const marked=net.nearby(x,z).some(o=>{
          if(o.kind!=='roadworks'||y>o.y+o.h+.001)return false
          const dx=x-o.x,dz=z-o.z,c=Math.cos(o.yaw),s=Math.sin(o.yaw)
          return Math.abs(dx*c+dz*s)<=o.w/2+.001&&Math.abs(dx*s-dz*c)<=o.l/2+.001
        })
        if(marked)continue
      }
      if(q.dist<edge-.01)assert.fail(id+' '+child.name+' at '+q.road.id+' '+q.s+' m')
    }
    child.geometry.dispose()
  })
  for(const p of net.nodes.values())if(p.arms){
    const root=new Group()
    crossroads(root,p,m)
    scan(root,p.id)
  }
  for(const r of net.roads)if(r.district)for(let a=0;a<r.length;a+=100){
    const z=Math.min(a+100,r.length)
    const segments=r.stretches.filter(seg=>seg.m>=a&&seg.m<z)
    scan(buildSlice(m,r,{a,z,segments}).root,r.id)
  }
  mat.dispose()
})

test('指路牌与步行碰撞共用支柱，避开盲道，驾驶位可看清牌面',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide}),m=new Proxy({},{get:()=>mat})
  const ray=new Raycaster()
  let count=0
  for(const r of net.roads)for(const {s,side,p,support} of r.guides||[]){
    const id=r.id+' '+s
    const a=Math.max(0,s-32),z=Math.min(r.length,s+32)
    const b=buildSlice(m,r,{a,z,segments:r.stretches.filter(seg=>seg.m>=a&&seg.m<z)})
    const near=net.nearest(support.x,support.z,support.y)
    assert.ok(net.nearby(support.x,support.z).includes(support)&&support.kind==='fixture'&&!support.walkOnly&&!support.carOnly,id)
    const edge=near.dist-r.edge(near.s,side)
    assert.ok(edge>support.w/2&&edge+support.w/2<1.8-.3,id)
    ray.set(new Vector3(support.x,support.y+.75,support.z),new Vector3(1,0,0))
    ray.far=.1
    assert.ok(ray.intersectObject(b.root.getObjectByName('solid')).length,id)
    const q=r.pose(s-side*25,side*r.width*.25)
    const view=new Vector3(q.x,q.y+1.18,q.z)
    const w=r.kind==='alley'?2.25:3.1
    for(const u of [-.4,-.2,0,.2,.4])for(const v of [-.16,0,.16]){
      const target=new Vector3(p.x+w*u*Math.cos(p.yaw),p.y+3.43+w*v,p.z+w*u*Math.sin(p.yaw))
      ray.set(view,target.sub(view).normalize())
      ray.far=32
      const first=ray.intersectObject(b.root).find(hit=>hit.object.name!=='blockLeaf')
      assert.equal(first?.object.name,'signs',id)
    }
    count++
    b.dispose()
  }
  assert.equal(count,32)
  mat.dispose()
})

test('both tunnel ridges have varied relief, clear lanes and gradual exposure in either direction',()=>{
  for(const [id,a,z] of tunnels){
    const road=net.get(id),b=new Batch({})
    mountain(road,a,z,(_,draw)=>draw(b))
    const mix=s=>tunnelMix({road,s})
    for(const [s,sign] of [[a,1],[z,-1]]){
      assert.equal(mix(s-sign*6),0)
      assert.equal(mix(s+sign*15),1)
      assert.ok(mix(s)>0&&mix(s)<mix(s+sign*8))
    }
    let max=-Infinity,min=Infinity,ceiling=0
    for(const name of ['cut','woodland','leaf']){
      const {p,uv}=b.parts.get(name)
      assert.ok(p.every(Number.isFinite)&&uv.every(Number.isFinite))
      for(let i=0;i<p.length;i+=3){
        const q=net.nearest(p[i],p[i+2])
        if(!q||q.dist>9.42)continue
        const h=p[i+1]-q.y
        assert.ok(h>6.96||h<-.9,id+' '+name+' at '+q.s+' height '+h)
        if(q.s<a||q.s>z||q.dist>1||name==='leaf')continue
        ceiling++
        max=Math.max(h,max)
        min=Math.min(h,min)
      }
    }
    assert.ok(ceiling>70&&max-min>20)
    for(const s of [a,z]){
      const p=road.pose(s),c=Math.cos(p.yaw),t=Math.sin(p.yaw)
      const lip=new Set()
      for(const name of ['cut','woodland']){
        const xyz=b.parts.get(name).p
        for(let i=0;i<xyz.length;i+=3){
          const dx=xyz[i]-p.x,dz=xyz[i+2]-p.z
          if(Math.abs(dx*t-dz*c)>.001||Math.abs(dx*c+dz*t)>13.61)continue
          const h=xyz[i+1]-p.y
          if(h<0)continue
          assert.ok(h>11.345&&h<11.695,id+' '+s+' portal gap at '+h)
          lip.add(Math.round(dx*c+dz*t))
        }
      }
      assert.equal(lip.size,9)
    }
  }
})

test('隧道灯槽贴合拱顶，桥面反光片固定在独立栏杆上',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide}),m=new Proxy({},{get:()=>mat})
  const ray=new Raycaster(),b=new Batch(m)
  const samples=tunnels.flatMap(([id,a,z])=>[a+2,a+250,a+Math.floor((z-a-1)/8)*8+2].map(s=>[net.get(id),s]))
  landscape(net,(p,draw)=>{
    if(samples.some(([r,s])=>Math.hypot(r.pose(s).x-p.x,r.pose(s).z-p.z)<10))draw(b)
  })
  for(const _ of b.bake()){}
  for(const [road,s] of samples)for(const u of [-8.23,-1.5,1.5,8.23]){
    const p=road.pose(s,u)
    ray.set(new Vector3(p.x,p.y+5,p.z),new Vector3(0,1,0))
    ray.far=1.5
    const [lamp,channel]=ray.intersectObject(b.root)
    assert.equal(lamp.object.name,'light')
    assert.equal(channel.object.name,'finish')
    assert.ok(channel.distance-lamp.distance<.05)
  }
  b.dispose()
  for(const id of ['south','bridge','home','old']){
    const r=net.get(id),span=r.stretches.filter(k=>k.bridge)
    const a=span[0].s,z=a+48,segments=span.filter(k=>k.s<z)
    const b=buildSlice(m,r,{a,z,segments})
    const {position:v}=b.root.getObjectByName('finish').geometry.attributes
    const heights=[]
    for(let i=0;i<v.count;i+=4)heights.push(Math.abs(v.getY(i+2)-v.getY(i)))
    assert.ok(heights.some(h=>Math.abs(h-1.09)<.001),id)
    assert.ok(!heights.some(h=>Math.abs(h-.86)<.001),id)
    assert.ok(b.root.getObjectByName('lamps'),id)
    b.dispose()
  }
  mat.dispose()
})

test('distant building rows and windbreaks stay off the roads and fill both sides of town',()=>{
  const b=new Batch({})
  cityBelt(net,(_,draw)=>draw(b))
  for(const name of ['solid','blockPhoto','leaf']){
    const {p,uv}=b.parts.get(name)
    assert.ok(p.every(Number.isFinite)&&uv.every(Number.isFinite))
    let east=false,west=false
    for(let i=0;i<p.length;i+=3){
      const q=net.nearest(p[i],p[i+2])
      if(q)assert.ok(q.dist>q.road.width/2+5,name+' at '+q.road.id+' '+q.s)
      if(p[i]>2360)east=true
      if(p[i]<500)west=true
    }
    assert.ok(east&&west)
  }
})

test('parking stops remain below the sill and the contact atlas only reaches the adjoining footway',()=>{
  for(const [id,start] of [['homesLot',150],['parkLot',200],['mallLot',250]]){
    const r=net.get(id),a=start,z=a+100
    const b=buildSlice(sceneMaterials(),r,{a,z,segments:r.stretches.filter(o=>o.m>=a&&o.m<z)})
    const parts=Object.fromEntries(b.root.children.map(m=>[m.name,m.geometry.attributes]))
    const {position,level}=parts.finish
    let stops=0
    for(let i=0;i<position.count;i++){
      if(level.getX(i)!==coats.get('rubber')||position.getY(i)>.14)continue
      const q=net.nearest(position.getX(i),position.getZ(i))
      if(q?.road!==r||q.dist>r.edge(q.s,Math.sign(q.offset)))continue
      // Check both the aisle clearance and the actual surveyed tyre stop.
      // The rubber footprint is 188 mm deep, tapering to 116 mm at the top.
      const stop=net.nearby(position.getX(i),position.getZ(i)).find(o=>o.kind==='wheelStop'&&
        Math.hypot(o.x-position.getX(i),o.z-position.getZ(i))<1)
      assert.ok(stop&&q.dist>r.width*.5+4.54&&q.dist<r.width*.5+4.78)
      const depth=(position.getX(i)-stop.x)*Math.sin(stop.yaw)-(position.getZ(i)-stop.z)*Math.cos(stop.yaw)
      const top=position.getY(i)-stop.y
      assert.ok(top>=-.001&&top<=stop.h+.002)
      assert.ok(Math.abs(depth)<=(top>.10?stop.l/2:.094)+.001)
      stops++
    }
    assert.ok(stops>200)
    assert.equal(parts.road.level.count,parts.road.position.count)
    assert.ok(parts.contact.uv.array.some(x=>x>1))
    assert.ok(parts.contact.uv.array.every(x=>x>=0&&x<=2.001))
    b.dispose()
  }
})


test('停车场林带的树根进入草坪，草坡不盖住车道和人行道',()=>{
  const bark=photoUV('bark'),down=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,1)
  for(const id of ['mallLot','parkLot','homesLot']){
    const r=net.get(id)
    const b=buildSlice(sceneMaterials(),r,{a:0,z:r.length,segments:r.stretches})
    try{
      const lawn=b.root.getObjectByName('turf')
      lawn.material.side=DoubleSide
      const terrain=lawn.geometry.attributes.position
      for(let i=0;i<terrain.count;i++)assert.ok(terrain.getY(i)<0)
      // Sample the actual low ring of each stem. The trunk atlas starts
      // at the first bark texel on one face of every hexagonal trunk.
      const {position:p,uv}=b.root.getObjectByName('blockPhoto').geometry.attributes
      let checked=0
      for(let i=0;i<p.count;i+=4){
        if(p.getY(i)>=0||Math.abs(uv.getX(i)-bark[0])>1e-6||Math.abs(uv.getY(i)-bark[1])>1e-6)continue
        const x=p.getX(i),z=p.getZ(i)
        down.ray.origin.set(x,.2,z)
        const hit=down.intersectObject(lawn,false)[0]
        assert.ok(hit&&hit.point.y>p.getY(i),id+' '+[x,z,p.getY(i),hit?.point.y])
        checked++
      }
      assert.ok(checked>30,id+' '+checked)
    }finally{b.dispose()}
  }
})

test('东门步道连上坡口，树池落在铺装上，后排树根伸入起伏草坪',()=>{
  const materials=sceneMaterials()
  materials.turf.side=DoubleSide
  const road=net.get('ramp')
  const b=buildSlice(materials,road,{a:0,z:100,segments:road.stretches.filter(s=>s.m<100)})
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,3)
  const height=(x,z,layer)=>{
    down.ray.origin.set(x,2,z)
    return down.intersectObject(b.root.getObjectByName(layer),false)[0]?.point.y
  }
  try{
    for(const sign of [-1,1]){
      for(const x of [66.5,68,77,83.98,84.02,86,89.99,90.01,92]){
        const level=height(x,sign*6.41,x>=84&&x<90?'pave':'pavers')
        assert.ok(Math.abs(level-.12)<.001,[x,sign,level])
      }
      for(const x of [68,77,86]){
        // Check the actual perforated plate, not just the trunk centre.
        const z=sign*9.62
        const grid=height(x,z,'blockPhoto')
        const walk=height(x,z,'finish')
        assert.ok(grid>walk&&grid-walk<.034,[x,z,grid,walk])
      }
    }
    const bark=photoUV('bark')
    const {position:p,uv}=b.root.getObjectByName('blockPhoto').geometry.attributes
    let rings=0
    for(let i=0;i<p.count;i+=4){
      if(Math.abs(p.getZ(i))<24||p.getY(i)>1.32)continue
      if(Math.abs(uv.getX(i)-bark[0])>1e-6||Math.abs(uv.getY(i)-bark[1])>1e-6)continue
      // The lower ring uses six faces. Verify each vertex against the
      // triangulated slope, including the downhill side.
      const foot=p.getY(i)
      if(Math.abs(p.getY(i+1)-foot)>.00001)continue
      for(let j=0;j<6;j++){
        const k=i+4*j,x=p.getX(k),z=p.getZ(k)
        assert.ok(Math.abs(p.getY(k)-foot)<.00001)
        const soil=height(x,z,'turf')
        assert.ok(soil>foot&&soil-foot<.34,[x,z,soil,foot])
      }
      rings++
    }
    assert.ok(rings>=8)
  }finally{b.dispose();materials.turf.dispose()}
})

test('入口花池的冠幅与投影留在挡墙或步道之外，不抬高过街视线',()=>{
  for(const side of [-1,1]){
    const boxes=[44,48,52,56,60].map(s=>[s*side,4.64,.01,3.9])
    for(const dir of [-1,1])boxes.push([side*61+dir,9.85,.12,2.74])
    for(const [seed,z,y,length] of boxes){
      const b=new Batch({})
      lowPlanter(b,{x:0,y,z:z*side,yaw:Math.PI/2},length,seed)
      for(const [id,{p}] of b.parts){
        for(let i=0;i<p.length;i+=3){
          assert.ok(p[i+1]<1.29)
          assert.ok(p[i+2]*side>(z>9?8.42:3.7))
          if(id==='blockLeaf'&&i%12===0)assert.ok(p[i+1]<y+.497)
        }
      }
    }
  }
})

test('花池石材与土面拼成闭合外壳，斜切面共面且法线朝外',()=>{
  for(const length of [2.74,3.9]){
    const batch=new Batch(materials)
    lowPlanter(batch,{x:83,y:.01,z:-4.64,yaw:Math.PI/2},length,44)
    const edges=new Set()
    let volume=0
    for(const id of ['finish','blockPhoto']){
      const {p,level}=batch.parts.get(id)
      if(id==='finish')assert.ok(level.every(k=>k===coats.get('solidStone')))
      for(let i=0;i<p.length;i+=12){
        const v=[0,1,2,3].map(j=>new Vector3().fromArray(p,i+3*j))
        const [a,b,c,d]=v
        const n=b.clone().sub(a).cross(c.clone().sub(a))
        const m=c.clone().sub(a).cross(d.clone().sub(a))
        assert.ok(n.clone().normalize().dot(m.clone().normalize())>.999999)
        volume+=a.dot(n.add(m))/6
        for(let j=0;j<4;j++){
          const u=v[j].toArray(),w=v[(j+1)%4].toArray()
          assert.ok(!edges.has(u+'>'+w))
          edges.add(u+'>'+w)
        }
      }
    }
    for(const edge of edges)assert.ok(edges.has(edge.split('>').reverse().join('>')))
    assert.ok(volume>length*.28&&volume<length*.5)
  }
})

test('花池中间只穿过种植土和底板，枝叶基部埋在土下，四面池沿围合',()=>{
  for(const length of [2.74,3.9]){
    const materials=sceneMaterials(),b=new Batch(materials)
    materials.finish.side=materials.blockPhoto.side=DoubleSide
    lowPlanter(b,{x:0,y:0,z:0,yaw:0},length,44)
    const crowns=b.parts.get('blockLeaf').p
    for(const _ of b.bake()){}
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    const stone=b.root.getObjectByName('finish'),soil=b.root.getObjectByName('blockPhoto')
    const probe=(x,z)=>{
      ray.ray.origin.set(x,2,z)
      const hits=ray.intersectObjects([stone,soil],false)
      return hits.filter((f,i)=>!i||f.distance-hits[i-1].distance>1e-5)
    }
    try{
      for(const x of [-.31,0,.31])for(const d of [-.44,-.17,0,.17,.44]){
        const hits=probe(x,length*d)
        assert.deepEqual(hits.map(f=>f.object.name),['blockPhoto','finish'])
        assert.ok(hits[1].point.y<0)
      }
      const bed=probe(0,0)[0].point.y
      for(const side of [-1,1]){
        for(const [x,z] of [[side*.412,0],[0,side*(length/2-.045)]]){
          const [top]=probe(x,z)
          assert.equal(top.object,stone)
          assert.ok(top.point.y-bed>.045&&top.point.y-bed<.065)
        }
      }
      for(let i=0;i<crowns.length;i+=12){
        const x=(crowns[i]+crowns[i+3])/2,z=(crowns[i+2]+crowns[i+5])/2
        const [hit]=probe(x,z)
        assert.equal(hit.object,soil)
        assert.ok(crowns[i+1]<hit.point.y&&crowns[i+7]>hit.point.y)
      }
    }finally{b.dispose()}
  }
})

test('near trees have closed stems, fixed branch junctions and no low leaves over the bus lane',()=>{
  const plant=(x,street)=>{
    const b=new Batch(materials)
    shadeTree(b,{x,y:0,z:8,yaw:.37},7.3,street)
    return b.parts
  }
  for(const street of [true,false]){
    const b=plant(26,street),leaf=b.get('blockLeaf')
    assert.deepEqual(plant(26,street),b)
    assert.notEqual(plant(27,street).get('blockLeaf').p[2],leaf.p[2])
    const trunk=b.get('blockPhoto'),n=street?8:6
    const start=trunk.uv.findIndex((u,j)=>j%8===0&&u>.875&&trunk.uv[j+1]>.75&&trunk.uv[j+1]<.875)
    assert.ok(start>=0)
    for(let j=0;j<n;j++){
      const i=start*1.5+j*12
      assert.deepEqual(trunk.p.slice(i+9,i+12),trunk.p.slice(i+n*12,i+n*12+3))
      const next=start*1.5+(j+1)%n*12
      assert.deepEqual(trunk.p.slice(i+3,i+6),trunk.p.slice(next,next+3))
    }
    const anchors=new Set()
    for(let j=0;j<leaf.p.length;j+=12){
      anchors.add([0,1,2].map(k=>((leaf.p[j+k]+leaf.p[j+3+k])*.5).toFixed(2)).join('/'))
      if(street)assert.ok(leaf.p[j+1]>3.3)
    }
    assert.ok(anchors.size>=8)
  }
})

test('residential planting beds hold real foliage and upper floors can use different windows',()=>{
  let site
  for(let s=666;s<=1332;s+=18){
    const lot=streetLot(s,1)
    if(lot?.plan.form==='garden'){site=lot;break}
  }
  assert.ok(site)
  const b=new Batch({})
  address(b,site,housingDetails)
  const leaves=b.parts.get('leaf'),rooms=b.parts.get('blocks')
  const distinct=new Set()
  for(let j=0;j<rooms.p.length;j+=12){
    if(Math.abs(rooms.p[j+7]-rooms.p[j+1]-3.12)<.01)
      distinct.add(rooms.uv.slice(2*j/3,2*j/3+8).join('/'))
  }
  assert.ok(distinct.size>=5)
  const ground=cityPose(site.s,site.front).y
  assert.ok(leaves.p.filter((y,i)=>i%3===1&&y-ground>.38&&y-ground<.59).length>=28)
})
