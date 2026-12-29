// Read the same installed geometry as the player. Include repeated draws,
// compare portions visible to the camera and list the dominant material keys.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
await inspect(process.env.ROUND||'08/stats',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {ready,wait,tab,view,event,seek}=operate(p)
  await ready();await tab('views')
  const records=[]
  for(const [id,i] of [['right',264],['wheel',373],['driver',475],['tire',835],['front',494],['orbit',595],['top',495]]){
    await view(id);await seek(i)
    await wait()
    const data=await p.evaluate(()=>{
      const {scene,debug,s}=window.lesson
      const m=new Map()
      scene.stage.root.traverseVisible(o=>{
        if(!o.isMesh)return
        const path=[]
        for(let k=o;k;k=k.parent)path.unshift(k.name)
        const label=path.slice(1,4).join('.')
        const geo=o.geometry
        const row=m.get(label)||{label,n:0,calls:0,materials:{}}
        const tris=(geo.index?.count??geo.attributes.position.count)/3
        row.n+=tris;row.calls++
        const kind=o.material.name
        row.materials[kind]=(row.materials[kind]||0)+tris
        m.set(label,row)
      })
      return {id:debug.shot.key,i:s.i,finalTriangles:debug.triangles,finalCalls:debug.calls,rows:[...m.values()].sort((a,b)=>b.n-a.n)}
    })
    console.log(id,i,data.finalTriangles,data.finalCalls,data.rows.slice(0,5).map(r=>[r.label,r.n]))
    records.push(data)
    await shot(id+'-'+i)
  }
  writeFileSync(dir+'/cost.json',JSON.stringify(records,null,2))
},{width:1280,height:900})
