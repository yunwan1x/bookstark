import * as T from 'three'
import {loadCityModels} from '../city/city-assets.js'
import {heroPeople} from '../city/hero-people.js'

// The roadside and the café use the same glTF packets. Every table,
// seat and cup shares geometry, textures and one set of draw calls.
export const cafeTables=[[59.893,-1.906],[59.893,1.2],[62.593,-1.906],[62.593,1.2],[65.091,-1.906]]
function settings(t,models){
  const root=new T.Group(),batches=[],sites={}
  root.name='服务区陈设'
  t.b.root.add(root)
  function place(key,x,y,d,angle=0,scale=1){
    if(!models[key])return
    const m=new T.Matrix4().makeRotationY(-t.basis(d).yaw+angle)
    m.scale(new T.Vector3(scale,scale,scale))
    m.setPosition(...t.point(x,y,d))
    sites[key]??=[]
    sites[key].push(m)
  }
  if(models.table&&models.chair){
    t.materials.cafeSet.visible=false
    for(const [i,[x,d]] of cafeTables.entries()){
      place('table',x,.145,d,0,1.292)
      for(const k of [-1,1])place('chair',x,.145,d+k*.774,k===1?0:Math.PI)
      if(i!==1)place('cup',x+.085,.144+1.292*.602,d+.177,2*i)
      if(i%2)place('geranium',x,.144+1.292*.602,d-.08,0,.46)
    }
  }
  place('apples',68.391,1.207,.121,.1,.836)
  place('geranium',68.614,1.195,8.266,1,.637)
  place('cup',68.595,1.19,11.46,.46)
  place('cup',64.435,1.063,22.162,-.11)
  place('geranium',66.488,1.064,22.191,1,.593)
  for(const [key,list] of Object.entries(sites)){
    const source=models[key].scene
    const bounds=new T.Box3().setFromObject(source,true),centre=bounds.getCenter(new T.Vector3())
    const shift=new T.Matrix4().makeTranslation(-centre.x,-bounds.min.y,-centre.z)
    source.traverse(o=>{
      if(!o.isMesh)return
      const local=shift.clone().multiply(o.matrixWorld)
      const mesh=new T.InstancedMesh(o.geometry,o.material,list.length)
      mesh.name='服务区 '+key
      list.forEach((m,i)=>mesh.setMatrixAt(i,m.clone().multiply(local)))
      batches.push(mesh);root.add(mesh)
    })
  }
  return ()=>{
    t.materials.cafeSet.visible=true
    root.removeFromParent()
    for(const m of batches)m.dispose()
  }
}

// Reuse the actors loaded for the plaza. The clerk can appear before
// the smaller movable items finish decoding.
export function serviceProps(t){
  const actors=new T.Group()
  t.b.root.add(actors)
  actors.name='服务区旅客'
  let crowd,remove
  const visible=new Set(),list=[]
  const props=loadCityModels(loaded=>{remove=settings(t,loaded)},new Set(['cup','geranium','apples','table','chair']))
  return {draw(sim,network,origin,models,seconds){
    if(!models||!(models.mei||models.elder||models.casual))return
    crowd??=heroPeople(actors,models)
    const {l,s}=sim.visitor??{l:37.5,s:origin},d0=s-t.site.s,time=sim.time
    const visitor=sim.walker
    list.length=0
    function add(rig,id,x,d,yaw,options={},lift=.15){
      const key=models[rig]&&(rig!=='mother'||models.mei)?rig:models.casual?'casual':models.mei?'mei':'elder'
      const p=network.pose(t.site.s+d,x,origin)
      sim.people.push({x:p.x,z:p.z,radius:.346})
      const range=Math.hypot(x-l,d-d0)-(visible.has(id)?3:0)
      if(range<(sim.actorRange??43))list.push({range,key,id,x,d,yaw,options,lift})
    }
    const delta=visitor?visitor.s-t.site.s-10.079:0
    const near=visitor&&visitor.l<69.6?Math.max(0,1-Math.hypot(visitor.l-67.36,delta)/4.43):0
    const welcome=near*Math.max(0,Math.cos(time*1.52))**4
    add('mother',91,69.654,10.079,-1.564+.34*near*delta,{scale:.99,nod:.16*welcome,
      handle:{x:-.071,y:1.23,z:.415,weight:.584*near+.37*welcome}})
    add('elder',57,63.286,16.426,-Math.PI*.5,{sit:1,seatHeight:.458,phone:.78})
    add('casual',26,62.588,-1.142,Math.PI-.083,{sit:1,seatHeight:.439})
    add('casual',28,69.542,.918,-1.51,{scale:.97})
    add('elder',37,69.634,18.699,.044)
    const read=.19*Math.sin(time*.731)
    // Laterally offset from the hose. The attendant reaches towards the
    // keypad, then lowers the hand while checking the display.
    for(const [id,x,d] of [[33,53.324,95.784],[74,63.859,85.904]]){
      const touch=seconds<(id===33?78:58)?Math.max(0,Math.cos(time*1.133+id))**3:0
      add('worker',id,x,d,1.797+read*(1-touch),{scale:.994,nod:.14+touch*.084,
        handle:{x:-.185,y:1.310,z:.597,weight:touch}},.024)
    }
    add('casual',45,43.149,34.335,1.262+read,{phone:.85},.016)
    add('elder',30,43.083,-33.394,1.927-read,{phone:.76},.016)
    // The camera chooses the six closest rigs. Physical contacts stay
    // valid at the driver's position even when a free camera flies away.
    list.sort((a,b)=>a.range-b.range)
    visible.clear()
    crowd.begin()
    for(const {key,id,x,d,yaw,options,lift} of list){
      const [X,y,z]=t.point(x,lift,d)
      const frame={x:X,y,z,yaw:t.basis(d).yaw}
      const glance=Math.sin(time*.74+id*.7)*(id===91?.12:.22)
      if(crowd.add(key,id,frame,yaw,time,0,0,glance,options))visible.add(id)
    }
    crowd.end()
  },dispose(){
    crowd?.dispose();actors.removeFromParent();remove?.();props.dispose()
  }}
}
