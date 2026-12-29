// A persistent action stays available after one of the independent data
// sources fails. Retry just those sources. Never reload the classroom.
export function recovery(bar,retry,stop,request){
  const issues=new Map()
  let working=false
  const status=bar.querySelector('span')
  function draw(){
    retry.disabled=working
    bar.hidden=!issues.size&&!working
    status.textContent=working?'正在重新载入…':Array.from(issues.values(),v=>v.text).join(' ')
  }
  function warn(id,text,run){
    issues.set(id,{text,run})
    draw()
  }
  function clear(id){issues.delete(id);draw()}
  retry.onclick=async()=>{
    if(working)return
    working=true;stop();draw()
    try{
      for(const [id,source] of [...issues]){
        try{clear(id);await source.run()}
        catch(e){console.warn('重试未成功',id,e.message);issues.set(id,source)}
      }
    }finally{
      working=false;draw();request()
    }
  }
  return {warn,clear,reset(){issues.clear();draw()}}
}
