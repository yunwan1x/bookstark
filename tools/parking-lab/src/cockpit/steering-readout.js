import {angles,measuredWheels} from '../physics/physics.js'
import {baseDriver} from '../controls/drivers.js'
import {steeringPoints} from './steering.js'

const magnitude=rad=>(Math.abs(rad)*180/Math.PI).toFixed(1)+'°'
const number=a=>Number(a.toFixed(2))
export function readout(car,aimMagnitude,openCalibration){
  const guide=document.getElementById('angleGuide')
  const {id,lock,ratio,steeringMap}=car
  const ref=baseDriver(car)
  const source=lock!==ref.lock?'自设限位':id==='su7'||id==='l6'?'同代参考':'模拟设定'
  const mode=measuredWheels(car)?'双轮分测':steeringMap?'自填曲线':ratio!==ref.ratio?'自设固定比':'固定比估算'
  document.getElementById('steerBasis').textContent=mode+' · 单侧 '+lock+'°（'+source+'）'
  const knots=new Set(steeringMap?steeringPoints(car):[])
  const points=[...new Set([90,180,270,360,540,lock,...knots])].filter(a=>a<=lock).sort((a,b)=>a-b)
  const rows=points.map(a=>'<button type="button" data-angle="'+a+'"><span style="overflow-wrap:anywhere">'+(knots.has(a)?'· ':'')+a+'°'+(a===lock?' 打满':'')+'</span><span></span><span></span></button>').join('')
  const note=measuredWheels(car)?'两轮偏角及后轴半径按独立录入值插值。':steeringMap?'左右分别按你录入的测点插值，另一轮按几何关系推算。':
    (ratio===ref.ratio?'默认转向比将公开最小半径当作外前轮中心半径反推。':'以自设转向比 '+number(ratio)+'∶1 计算。')+'中间转角按固定比估算。'
  guide.innerHTML='<summary>方向盘与前轮转角对照</summary>'+
    '<div id="guideHead"><span></span><span>左前轮</span><span>右前轮</span></div>'+rows+
    '<p>点一行设置目标。前轮角取相对直行的绝对值。'+(knots.size?'前缀「·」为已录入测点。':'')+note+(measuredWheels(car)?'请用独立实测数据核对。':'采用低速理想阿克曼几何，未做原车逐点验证。')+'</p>'+
    '<button id="openCurve" class="wide">录入或核对实测转角</button>'
  const list=[...guide.querySelectorAll('[data-angle]')]
  let side=0
  const panel=document.getElementById('panel')
  guide.ontoggle=()=>{
    if(guide.open&&guide.isConnected)list.at(-1).scrollIntoView({block:'nearest'})
  }
  list.forEach((b,i)=>b.onclick=()=>{
    aimMagnitude(points[i])
    if(panel.scrollTop>0)document.getElementById('steerBasis').scrollIntoView({block:'center'})
  })
  document.getElementById('openCurve').onclick=openCalibration
  const wheels=[...document.querySelectorAll('#wheelStats div')].map(el=>({
    label:el.querySelector('small'),angle:el.querySelector('b'),tyre:el.querySelector('i'),el
  }))
  const title=guide.querySelector('#guideHead span')
  return function update(dir,target,a){
    if(side!==dir){
      side=dir
      title.textContent=dir<0?'左打方向':'右打方向'
      list.forEach((b,i)=>{
        const v=angles(car,dir*points[i])
        b.children[1].textContent=magnitude(v.left)
        b.children[2].textContent=magnitude(v.right)
        b.setAttribute('aria-label',title.textContent+'盘 '+points[i]+'°，左前轮 '+magnitude(v.left)+'，右前轮 '+magnitude(v.right))
      })
    }
    list.forEach((b,i)=>b.classList.toggle('selected',target===side*points[i]))
    wheels.forEach(({el,tyre,angle,label},i)=>{
      const v=i?a.right:a.left,inside=i?v>0:v<0
      angle.textContent=magnitude(v)
      label.textContent=v?inside?'内':'外':''
      el.classList.toggle('inside',inside)
      tyre.style.transform='rotate('+v+'rad)'
    })
  }
}
