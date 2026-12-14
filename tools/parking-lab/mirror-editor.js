import {mirrorGeometry} from './optics.js'
import {copyMirrorFit,fitLimits,mirrorRow,mirrorRadius} from './mirror-fit.js'

// Always replace the arrays. A playing or previously captured pose can share
// the parent record, but editing it must not change an earlier frame.
export function setMirrorFit(cfg,i,j,value){
  const rows=[0,1,2].map(id=>mirrorRow(cfg,id).slice())
  if(j<0)rows[i]=[0,0,0,0]
  else rows[i][j]=value
  cfg.mirrorFit=copyMirrorFit({mirrorFit:rows})
}

export function fitHint(car,cfg,i){
  const {center}=mirrorGeometry({x:0,z:0,yaw:0},car,cfg,i)
  const coords=center.toArray().map(v=>+(v*1000).toFixed(1)).join(' / ')
  const state=mirrorRow(cfg,i).slice(0,3).some(Boolean)?'已微调':'估算'
  return '镜心'+state+'　'+coords+' mm。以车身中心地面投影为原点，右、上、后为正。'
}

export function mirrorEditor(parent,cfg,i,title,meter,paint){
  const row=mirrorRow(cfg,i)
  const limits=fitLimits(i)
  for(let j=0;j<(i===1?3:4);j++){
    const radius=j===3
    const [lo,hi]=limits[j]
    const label=['右移','升高','后移','曲率半径'][j]
    const control=document.createElement('div')
    control.className='fitAxis'
    control.innerHTML='<label for="fitAxis'+j+'">'+label+'<output></output></label>'
    parent.append(control)
    const out=control.querySelector('output')
    if(radius&&!cfg.convex){
      out.textContent='平面'
      const b=document.createElement('button')
      b.textContent='启用两侧凸面外镜'
      b.onclick=()=>{
        cfg.convex=true
        parent.replaceChildren()
        mirrorEditor(parent,cfg,i,title,meter,paint)
        paint()
      }
      control.append(b)
      continue
    }
    const pad=document.createElement('div')
    control.append(pad)
    const from=radius?'1000':String(lo),to=radius?'2000':'+'+hi
    pad.innerHTML='<span>'+from+'</span><input type="range" id="fitAxis'+j+'" min="'+lo+'" max="'+hi+'" step="'+(radius?1:.5)+'" aria-label="'+title+label+'，毫米"><span>'+to+'</span>'
    const slider=pad.querySelector('input')
    const exact=radius?document.createElement('input'):null
    const button=radius?document.createElement('button'):null
    function sync(value){
      meter(slider,value)
      if(radius){
        exact.value=value
        button.textContent=mirrorRow(cfg,i)[3]?'跟随默认':'已跟随默认'
      }
      out.textContent=radius?'mm':(value>0?'+':'')+value+' mm'
      slider.setAttribute('aria-valuetext',value+' mm')
    }
    slider.oninput=()=>{
      setMirrorFit(cfg,i,j,slider.valueAsNumber)
      sync(slider.valueAsNumber)
      paint()
    }
    if(radius){
      Object.assign(exact,{id:'fitValue',type:'number',required:true,min:lo,max:hi,step:1,inputMode:'numeric'})
      exact.setAttribute('aria-label',title+'曲率半径，毫米')
      const caption=control.querySelector('label')
      caption.htmlFor=exact.id
      caption.insertBefore(exact,out)
      exact.oninput=()=>{
        if(!exact.validity.valid)return
        setMirrorFit(cfg,i,j,exact.valueAsNumber)
        meter(slider,exact.valueAsNumber)
        slider.setAttribute('aria-valuetext',exact.value+' mm')
        button.textContent='跟随默认'
        paint()
      }
      button.id='fitFollow'
      button.onclick=()=>{
        setMirrorFit(cfg,i,j,0)
        sync(Math.round(mirrorRadius(cfg,i)*1000));paint()
      }
      caption.after(button)
    }
    sync(radius?Math.round(mirrorRadius(cfg,i)*1000):row[j])
  }
}
