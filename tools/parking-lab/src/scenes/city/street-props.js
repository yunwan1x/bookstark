import * as T from 'three'
import {edge,far,pose} from './route.js'
import {foodPickups,streetLot,shopProps,parkEntrance,parkSeating,streetCart,shadeSeat} from './building-plan.js'
import {contact} from './hero-gear.js'
import {offset} from './geom.js'
import {conflict} from './pavement.js'

export const courierParking=s=>[s-1.08,edge(s)+.76]

// One instance buffer per GLB primitive, shared by all the addresses in
// the streaming window. Keep these under the world, outside the moving fleet.
export function streetProps(scene,models){
  const group=new T.Group(),sites=new Map()
  group.name='街道设施'
  scene.add(group)
  function store(name,s,local){
    if(!sites.has(name))sites.set(name,[])
    sites.get(name).push({s,local})
  }
  function place(name,s,x,h,angle=0){
    if(!models[name])return
    const p=pose(s,x,h)
    const local=new T.Matrix4().makeRotationFromEuler(new T.Euler(p.pitch,-p.yaw,0,'YXZ'))
    local.setPosition(p.x,p.y,p.z).multiply(new T.Matrix4().makeRotationY(angle))
    store(name,s,local)
  }
  // Follow the same rigid storefront as the threshold, even on a bend.
  function atWindow(site,{name,u,d,angle,scale,lift}){
    if(!models[name])return
    const {s,side,front}=site,p=pose(s,side*front)
    const local=new T.Matrix4().makeRotationY(-p.yaw-side*Math.PI/2+angle)
    const at=offset(p,side*d,.211+lift,-side*u)
    local.setPosition(...at).scale(new T.Vector3(scale,name==='table'?1.19:scale,scale))
    store(name,s-side*u,local)
  }
  for(let s=0;s<=6480;s+=18){
    for(const side of [-1,1]){
      const site=streetLot(s-(side>0?0:4),side)
      if(site)for(const item of shopProps(site))atWindow(site,item)
    }
  }
  // Recess the stall and bench inside the promenade, behind the bollards.
  atWindow(parkEntrance,streetCart)
  atWindow(parkEntrance,parkSeating)
  atWindow(parkEntrance,shadeSeat)
  atWindow(parkEntrance,{...shadeSeat,u:-shadeSeat.u})
  atWindow(parkEntrance,{name:'bin',u:3.298,d:14.361,lift:-.046,scale:1,angle:-.352})
  if(models.cart){
    // The narrow front serving board is 1.020 m above the wheel treads.
    const {u,d,lift}=streetCart
    const counter=(name,x,scale,angle)=>atWindow(parkEntrance,
      {name,u:u+x,d:d-.662,lift:lift+1.02,scale,angle})
    counter('apples',-.59,.807,-.051)
    counter('apples',.029,.835,.032)
    counter('cup',.573,1,1.23)
    counter('cup',.713,1,.18)
    atWindow(parkEntrance,{name:'apples',u:.291,d:2.307,lift,scale:1,angle:.113})
  }
  atWindow(parkEntrance,{name:'geranium',u:1.634,d:1.737,lift:-.046,scale:1.27,angle:-.64})
  atWindow(parkEntrance,{name:'geranium',u:1.979,d:1.463,lift:-.046,scale:.89,angle:.56})
  const school=streetLot(756,1)
  for(const u of [-3.13,-2.41,2.41,3.13]){
    atWindow(school,{name:'geranium',u,d:-.547,lift:-.051,scale:1.31,angle:u*.743})
  }
  for(const s of [41.75,94.54,188.25,233.72,313.41,443.79,588.33,813.82,1023.96,
    1151.86,1286.24,5793.42,5914.55,6105.4,6232.22,6341.82,6423.59]){
    if(!conflict(s,14,1))place('hydrant',s,edge(s)+.529,.156,-1.29)
  }
  for(const {s} of foodPickups)place('scooter',...courierParking(s),.155,-.14)
  place('scooter',6414.8,5.36,.155,-.18)
  for(const s of [62.6,74.8,206,220,352,361,709,733,747.85,762.4,970,1016,5843.7,5856.4,6235,6244,6405.55,6411.3]){
    place('bollard',s,edge(s)+.43,.155)
  }
  for(const s of [76.1,219,350.8,770.5,994.8,1014,5842.1,6246.6,6412.4]){
    place('bin',s,edge(s)+.72,.155,-Math.PI/2)
  }
  place('barrier',269,-6.24,.014,Math.PI/2)
  for(const s of [265.3,267.7,270.3,272.68])place('cone',s,-3.3,.015)
  for(const [a,z] of [[0,1350],[5600,6500]]){
    for(let s=a+13;s<z;s+=49){
      if(conflict(s,16)||Math.abs(s-808)<10||s>931&&s<1045||s>6360&&s<6440)continue
      const side=s%2?1:-1
      const x=side>0?edge(s):far(s)
      place('drain',s,x-side*.36,.005,Math.PI/2)
      if(s%3===0)place('cover',s+4,x-side*1.54,.002)
    }
  }
  place('cover',6397.5,3.56,.002)
  place('drain',6402.04,4.02,.005,Math.PI/2)
  const batches=[],contacts=[]
  function makeBatch(key,list,geometry,material,casts){
    const mesh=new T.InstancedMesh(geometry,material,list.length)
    mesh.name=key
    mesh.count=0
    mesh.receiveShadow=true
    mesh.castShadow=casts
    group.add(mesh)
    scene.userData.cityBatches?.add(mesh)
    batches.push({list,mesh})
  }
  for(const [key,places] of sites){
    const source=models[key].scene
    const bounds=new T.Box3().setFromObject(source,true)
    const centre=bounds.getCenter(new T.Vector3()),dimensions=bounds.getSize(new T.Vector3())
    const resting=key!=='drain'&&key!=='cover'
    const shift=new T.Matrix4().makeTranslation(-centre.x,resting?-bounds.min.y:0,-centre.z)
    if(resting&&key!=='cup'){
      const shade=new T.Matrix4().makeScale((dimensions.x+.31)*1.81,1,(dimensions.z+.28)*1.8)
      shade.setPosition(0,.006,0)
      for(const {s,local} of places)contacts.push({s,matrix:local.clone().multiply(shade)})
    }
    source.traverse(o=>{
      if(!o.isMesh)return
      const local=shift.clone().multiply(o.matrixWorld)
      const list=places.map(({s,local:m})=>({s,matrix:m.clone().multiply(local)}))
      makeBatch(key,list,o.geometry,o.material,resting)
    })
  }
  let floor,shadow
  if(contacts.length){
    floor=contact()
    shadow=new T.MeshBasicMaterial({color:0x10151e,transparent:true,depthWrite:false,vertexColors:true})
    makeBatch('Street contact',contacts,floor,shadow,false)
  }
  let window,expanded
  return {
    update(s,walking=false){
      const k=Math.floor(s/16)
      if(k===window&&walking===expanded)return
      window=k;expanded=walking
      // On foot the player may approach the same shop from either side.
      // Keep the whole walkable area covered, even at a tile boundary.
      const start=k*16-(walking?132:53),end=k*16+(walking?148:113)
      for(const {mesh,list} of batches){
        mesh.count=0
        for(const item of list)if(item.s>=start&&item.s<end)mesh.setMatrixAt(mesh.count++,item.matrix)
        mesh.visible=!!mesh.count
        if(!mesh.visible)continue
        mesh.instanceMatrix.needsUpdate=true
        mesh.computeBoundingSphere()
      }
    },
    dispose(){
      group.removeFromParent()
      floor?.dispose();shadow?.dispose()
      for(const {mesh} of batches){
        scene.userData.cityBatches?.delete(mesh)
        mesh.dispose()
      }
    }
  }
}
