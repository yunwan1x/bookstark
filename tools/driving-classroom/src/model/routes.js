import {finish} from './drive.js'

// A cache contains one lesson only. It owns the computations, never the
// learner's camera, current frame, loop or quiz. Entering a comparison
// early just finishes the same calculation from its last safe yield.
function idle(fn){
  if(typeof requestIdleCallback==='function')requestIdleCallback(fn,{timeout:120})
  else setTimeout(()=>fn({timeRemaining:()=>3}),14)
}
export function routes(prepare,key,{enqueue=idle,limit=5}={}){
  const entries=new Map()
  let scheduled=false,upcoming=[]
  function get(config){
    const id=key(config)
    let row=entries.get(id)
    if(row)entries.delete(id)
    else row={work:prepare({...config})}
    entries.set(id,row)
    if(entries.size>limit)entries.delete(entries.keys().next().value)
    return row
  }
  function read(config={}){
    const row=get(config)
    if(row.work){row.value=finish(row.work);row.work=null}
    return row.value
  }
  function run(deadline){
    scheduled=false
    if(!upcoming.length)return
    const stop=performance.now()+Math.min(3,Math.max(.75,deadline.timeRemaining()-.5))
    do{
      const row=upcoming[0]
      if(!row.work){upcoming.shift();continue}
      const step=row.work.next()
      if(step.done){
        row.value=step.value;row.work=null
        upcoming.shift()
      }
    }while(upcoming.length&&performance.now()<stop)
    schedule()
  }
  function schedule(){
    if(scheduled||!upcoming.length)return
    scheduled=true;enqueue(run)
  }
  function warm(list){
    upcoming=list.map(get).filter(row=>row.work)
    schedule()
  }
  function clear(){upcoming=[];entries.clear()}
  return {read,warm,clear}
}
