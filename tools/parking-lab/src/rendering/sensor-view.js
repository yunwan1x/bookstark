import {rearRay} from '../camera/camera.js'

// GPU readback starts at bottom left in the raw camera orientation. The
// monitor displays a horizontal reflection with its origin at top left.
const offset=(w,h,x,y)=>4*(w*h-1-y*w-x)
const gamma=Uint8ClampedArray.from({length:256},(_,i)=>{
  const x=i/255
  return 255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)
})
const clamp=(v,max)=>Math.max(0,Math.min(v,max))

export function inspectPixel(frame,car,x,y){
  const {width:w,height:h,objects,labels,rgb,lens}=frame
  const i=offset(w,h,x,y),id=labels[i+2]
  const result={x,y,id,object:objects[id],rgb:[0,1,2].map(k=>gamma[rgb[i+k]])}
  const ray=rearRay(car,(x+.5)/w,(y+.5)/h)
  if(!id||!ray)return result
  const range=(labels[i]*256+labels[i+1])/1000
  const {x:a,y:b,z:c}=ray.direction
  let dir=[a,b,c]
  if(lens.multi){
    // The cube feed samples the nearest face texel, not a continuous ray.
    const size=Math.round(w*.8),max=Math.max(Math.abs(a),Math.abs(b),Math.abs(c))
    dir=dir.map(v=>Math.abs(v)===max?Math.sign(v):2*(Math.floor((v/max+1)*size/2)+.5)/size-1)
    const n=Math.hypot(...dir)
    dir=dir.map(v=>v/n)
  }
  const point=[lens.offset,lens.height,lens.back].map((v,k)=>v+dir[k]*range)
  const depth=range*dir.reduce((sum,v,k)=>sum+v*lens.forward[k],0)
  return {...result,range,depth,point,behind:point[2]-car.l/2}
}

function imageFor(frame,ctx,mode){
  const {width:w,height:h,rgb,labels,objects}=frame
  const img=ctx.createImageData(w,h),pixels=img.data
  const colors=objects.map((_,i)=>[0,1,2].map(k=>i?146+91*Math.cos(2*Math.PI*(i*.618034+k/3)):0))
  for(let i=0,j=pixels.length-4;j>=0;i+=4,j-=4){
    const id=labels[j+2]
    pixels[i+3]=255
    if(mode===0){
      for(let k=0;k<3;k++)pixels[i+k]=gamma[rgb[j+k]]
    }else if(mode===1&&id){
      const t=clamp(Math.log1p((labels[j]*256+labels[j+1])/1000)/Math.log(11),1)
      const c=t<.5?[255,173,72]:[73,229,190],d=t<.5?[73,229,190]:[26,44,95]
      for(let k=0;k<3;k++)pixels[i+k]=c[k]+(d[k]-c[k])*(t<.5?2*t:2*t-1)
    }else if(mode===2)pixels.set(colors[id],i)
  }
  return img
}

let sequence=0
export function showFrame(frame,car,info,onClose){
  const dialog=document.createElement('dialog')
  dialog.id='sensorView';dialog.setAttribute('aria-labelledby','sensorTitle')
  dialog.innerHTML=`
    <div class="sensorRow"><strong id="sensorTitle">后摄同帧核对</strong><button id="exitSensor">返回</button></div>
    <div class="sensorCaption"></div>
    <div class="sensorRow sensorModes" aria-label="显示内容"><button>原图</button><button>距离</button><button>物体</button></div>
    <div class="sensorCanvas"><canvas tabindex="0" aria-label="点击选择后摄像素，也可用方向键移动"></canvas><i></i></div>
    <div class="sensorRow"><b id="sensorObject"></b><small id="sensorPixel"></small></div>
    <div class="sensorReadings" aria-live="polite"><div>镜头斜距<b></b></div><div>光轴深度<b></b></div><div>车尾纵距<b></b></div></div>
    <p id="sensorNote"></p>
    <p>车尾纵距沿车身向后计算。读数只对应选中表面，整车最近间距见驾驶界面。透明光效与辅助线不参与测距。</p>
    <details><summary>查看采样记录</summary><pre></pre></details>`
  const q=s=>dialog.querySelector(s)
  const {width:w,height:h,lens}=frame
  const canvas=q('canvas'),ctx=canvas.getContext('2d')
  canvas.width=w;canvas.height=h
  const tabs=[...dialog.querySelectorAll('.sensorModes button')]
  const serial=++sequence
  q('.sensorCaption').textContent=[info.scene,car.name,lens.model==='fisheye'?'鱼眼':'针孔',info.gear+' 挡',info.time.toFixed(2)+' s','采样 '+serial].join(' · ')
  const cache=[]
  function change(mode){
    tabs.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===mode)))
    ctx.putImageData(cache[mode]??=imageFor(frame,ctx,mode),0,0)
    q('#sensorNote').textContent=[
      '点画面或按方向键选点。图像已按车内屏幕方向左右翻转。',
      '暖黄表示近处，青绿过渡到深蓝表示更远，10 米外颜色相同。',
      '不同颜色区分场景物体。编号只在本次采样内有效，黑色表示无读数。'
    ][mode]
  }
  let x=w>>1,y=h>>1
  function select(a,b){
    x=clamp(a,w-1);y=clamp(b,h-1)
    const v=inspectPixel(frame,car,x,y)
    const marker=q('.sensorCanvas i')
    marker.style.left=100*(x+.5)/w+'%';marker.style.top=100*(y+.5)/h+'%'
    q('#sensorObject').textContent=v.id?'#'+v.id+'　'+v.object:'无读数'
    q('#sensorPixel').textContent='('+x+', '+y+') px'
    dialog.querySelectorAll('.sensorReadings b').forEach((el,i)=>{
      const d=[v.range,v.depth,v.behind][i]
      el.textContent=d==null?'—':d.toFixed(2)+' m'
    })
    q('pre').textContent=JSON.stringify({serial,...info,car:car.name,size:[w,h],lens,pixel:v},
      (_,v)=>typeof v==='number'?+v.toFixed(6):v,2)
  }
  canvas.onpointerdown=e=>{
    const r=canvas.getBoundingClientRect()
    select(Math.floor((e.clientX-r.left)*w/r.width),Math.floor((e.clientY-r.top)*h/r.height))
    canvas.focus({preventScroll:true})
  }
  canvas.onkeydown=e=>{
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(d){e.preventDefault();select(x+d[0],y+d[1])}
  }
  tabs.forEach((el,i)=>el.onclick=()=>change(i))
  q('#exitSensor').onclick=()=>dialog.close()
  dialog.onclose=()=>{dialog.remove();onClose()}
  change(0);select(x,y)
  document.body.append(dialog)
  dialog.showModal()
}
