import {distantPeople} from './distant-people.js'
import {pose} from './route.js'
import {heroPeople} from './hero-people.js'
import {rand} from './geom.js'

const wardrobe=['visitor','elder','resident','mei','casual','mother','hiker','kenji']
const ordinary={}
const appearances=wardrobe.map(model=>({model}))
export const crossingLook=(s,side,index)=>appearances[(Math.round(s)+(side>0?4:0)+index)%appearances.length]

// Cast both pavements in address order once. Prefer the least recently
// used appearance and leave the people already working at a site unique.
// A camera turn, replay or reversal never changes a person's appearance.
export function castPassers(sites){
  const last=new Map()
  return sites.slice().sort(([a],[b])=>a-b).map(([s,side],i)=>{
    const id=20000+i*2
    function choose(n){
      let best=-Infinity,model
      for(const [j,key] of wardrobe.entries()){
        let separation=Math.min(85,s-(last.get(key)??-100))
        if(s>259&&s<371&&['visitor','resident','mother'].includes(key)||
           s>675&&s<796&&['visitor','kenji','mother'].includes(key)||
           s>6350&&s<6460&&['mei','elder','kenji'].includes(key))separation=Math.min(16,separation)
        const score=separation+rand(n,j)*8
        if(score>best){best=score;model=key}
      }
      last.set(model,s)
      return model
    }
    return {s,side,id,model:choose(id),partner:rand(s,3)>.6?choose(id+1):null}
  })
}
// A small distance margin avoids swapping models as two people pass.
export function cityCrowd(scene,distant){
  const pool=[],queue=[],previous=new Set()
  let near,far,q,viewer
  function fallback(key,id,s,x,h,yaw,t,walk,wave,glance,frame,options){
    if(far?.add(key,id,frame??pose(s,x,h),yaw,t,walk,wave,options))return
    distant.add(id,s,x,h,yaw,t,walk,wave,glance,frame,options)
  }
  return {
    attach(models){near=heroPeople(scene,models);far=distantPeople(scene,models.crowd)},
    begin(state,focus){
      q=focus||state;viewer=focus
      queue.length=0
      near?.begin()
      far?.begin()
      distant.begin()
    },
    add(id,s,x,h,yaw,t,walk=0,wave=false,glance=0,frame=null,options=ordinary){
      const key=options.model??wardrobe[Math.floor(rand(id,64)*wardrobe.length)]
      if(viewer&&!frame){
        const ds=viewer.person.s-s,dx=viewer.person.l-x
        if(Math.abs(ds)<13&&Math.abs(dx)<13){
          // Moving pedestrians ease around the standing driver in their
          // own heading frame. Preserve the phase of the original path.
          const c=Math.cos(yaw),a=Math.sin(yaw)
          const cross=dx*c-ds*a,along=ds*c+dx*a
          if(walk>.12&&Math.abs(cross)<.76&&Math.abs(along)<1.65){
            const lift=1-Math.min(1,Math.max(0,(Math.abs(along)-.46)/1.19))
            const shift=(cross<0?1:-1)*(.76-Math.abs(cross))*lift*lift*(3-2*lift)
            s-=a*shift;x+=c*shift
          }
          viewer.register(pose(s,x,h),.238)
        }
      }
      const distance=Math.hypot(s-q.s,x-q.off)
      const bias=previous.has(id)?3:0
      if(!near||distance>(options.range??28)+bias){
        fallback(key,id,s,x,h,yaw,t,walk,wave,glance,frame,options)
        return
      }
      const i=queue.length,entry=pool[i]??={}
      const score=distance-bias-(options.priority||0)+(!viewer&&s<q.s-4?5:0)
      Object.assign(entry,{key,id,s,x,h,yaw,t,walk,wave,glance,options,score})
      // The bus provides one scratch vector for all its passengers.
      entry.frame=frame?Object.assign(entry.saved??={},frame):null
      queue.push(entry)
    },
    end(){
      if(near){
        queue.sort((a,b)=>a.score-b.score)
        previous.clear()
        for(const {key,id,s,x,h,yaw,t,walk,wave,glance,frame,options} of queue){
          if(previous.size<6&&near.add(key,id,frame??pose(s,x,h),yaw,t,walk,wave,glance,options))previous.add(id)
          else fallback(key,id,s,x,h,yaw,t,walk,wave,glance,frame,options)
        }
        near.end()
      }
      far?.end()
      distant.end()
    },
    dispose(){near?.dispose();far?.dispose()}
  }
}
