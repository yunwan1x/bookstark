import {fleet,credits,modelType,provenance,sources,licenseURL} from '../../vehicles/fleet.js'
import {driverCars,parkedOnly} from '../../controls/drivers.js'
import {curvature} from '../../physics/physics.js'
import {localCars} from '../../vehicles/mod-mesh.js'
import {loadLocal} from '../../vehicles/local-mod.js'
const $=q=>document.querySelector(q)
const mm=v=>Math.round(v*1000)
const link=(url,t)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+t+'</a>'
export function licenseInfo(id){
 const credit=credits[id]
 if(!credit)return '按车型尺寸及外观特征制作的简化模型，未经实车扫描或厂商核验。'
 const [name,author,url,license]=credit
 return link(url,name)+' · '+author+'。网格经减面、缩放及重新着色，轮组与车牌已替换。改编车模按 '+link(licenseURL(license),'CC '+license.toUpperCase()+' 4.0')+' 分发。'+(id==='su7'?'限非商业使用，改编须相同方式共享。':'与中国版配置细节可能有差异。')
}
export function vehicleInfo(car){
 const {id,radius,ratio,lock,wb,track}=car
 const R=1/curvature(car,lock)
 const leftR=-1/curvature(car,-lock)
 const desc={
  su7:['原厂尺寸与半径','公告尺寸和轮距','创始版转向行程'],
  golf:['中国版配置','公告尺寸和轮距','海外转向机介绍（仅参考）'],
  b17:['公告尺寸','2014 款配置','同代半径参考'],
  m03:['原厂转向参数','公告尺寸和轮距'],
  seal:['中国版配置','公告尺寸和轮距','海外规格（仅参考）'],
  sealdmi:['尊荣型配置与半径','1.5T 公告尺寸与轮距','年款与轮胎','亚特兰蒂斯灰实拍','美态香红内饰实拍'],
  et5:['国内配置','公告尺寸和轮距','海外转弯直径'],
  l6:['中国版配置','公告尺寸和轮距','同代转向行程','2025 Pro 原厂尺寸']
 }
 const outer=Math.hypot(R+track/2,wb)
 const row=(key,v)=>'<div><span>'+key+'</span><b>'+v+'</b></div>'
 return '<h3>'+car.name+(car.custom?' · 自定义':'')+'</h3><span class="edition">'+car.trim+'</span><div id="modelData">'+
 (id==='sealdmi'?row('车漆','亚特兰蒂斯灰')+row('内饰','红棕 / 米白（美态香红）'):'')+
 row('长 × 宽 × 高',[car.l,car.w,car.h].map(mm).join(' × ')+' mm')+row('轴距',mm(wb)+' mm')+
 row('前 / 后轮距',mm(track)+' / '+mm(car.rearTrack)+' mm')+
 row('前 / 后悬',mm(car.l-wb-car.rear)+' / '+mm(car.rear)+' mm')+row('轮胎',car.tyre)+
 row('转向模型 · 单侧限位',(car.steeringMap?'自填曲线':ratio.toFixed(2)+' ∶ 1')+'　±'+lock+'°')+
 row('外前轮半径 · 计算值',(car.steeringMap?'左 '+Math.hypot(leftR+track/2,wb).toFixed(2)+' / 右 ':'')+outer.toFixed(2)+' m')+
 row('最小转弯半径 · '+(['b17','et5'].includes(id)?'同代参考':'资料值'),radius.toFixed(2)+' m')+'</div>'+
 '<p class="modelNote">'+(car.custom?'当前采用自定义参数。':provenance[id]+(id!=='m03'?'以外前轮中心为假定口径反算固定转向比，待实测。':''))+(id==='sealdmi'?' 座舱参考同年车内照片，眼点与镜面未经实车标定。未模拟油电切换。':' 座舱、眼点和镜面为通用模拟，未做实车标定。')+(id==='m03'&&!car.custom?'按固定比计算与资料相差 '+Math.abs(outer-radius).toFixed(3)+' m，半径测点待核对。':'')+'</p>'+
 '<details class="mod"><summary>参数来源与模型许可</summary><p>'+sources[id].map((u,i)=>link(u,desc[id][i])).join('　')+'</p><p>'+licenseInfo(id)+'</p></details>'
}
const downloads={
  seal:['https://sketchfab.com/3d-models/2024-byd-seal-2e82d2aaaa3d47debf39b1160d3fe376','海豹 2024 · Ddiaz Design · CC BY-NC-SA'],
  m03:['https://sketchfab.com/3d-models/xpeng-mona-m03-2025-508f8d6b66a8478b8677d88a1c73db99','MONA M03 2025 · MimmoLagonigro · CC BY']
}
function neighborInfo(){
 const reports=parkedOnly.map(c=>{
   const reason=c.id==='m03'
      ? '按固定转向比推算，外前轮中心半径比资料值大约 40 cm。测量口径和转向曲线待核实。'
      : provenance[c.id]
   return '<h4>'+c.name+' · '+modelType(c)+'</h4><p>'+reason+' '+link(sources[c.id].at(c.id==='m03'?0:-1),'参数参考')+'</p><p>'+licenseInfo(c.id)+'</p>'
 }).join('')
 return '<details class="mod" id="neighborInfo"><summary>仅作邻车的 3 款车型与许可</summary><p>以下车型的转向参数有待核实，暂不开放试驾。旧参照点保留在「其他练习与旧版记录」。</p>'+reports+'</details>'
}

export function showCars(car,change,drive,flat,modsOnly,onFilter){
 const options=$('#options'),local=localCars.get(car.id)
 const list=driverCars.map(c=>'<button data-model="'+c.id+'" aria-pressed="'+(car.id===c.id)+'" class="'+(car.id===c.id?'active':'')+'">'+c.name+'<small>'+c.trim.slice(0,4)+' · '+(localCars.has(c.id)?'本地 MOD':modelType(c))+'</small></button>').join('')
 const neighbors=fleet.filter(c=>!modsOnly||credits[c.id]||localCars.has(c.id))
 options.innerHTML='<div id="modelList" role="group" aria-label="驾驶车型与邻车筛选">'+list+
 '<button id="onlyMods" aria-pressed="'+modsOnly+'">邻车仅用 MOD<small>'+(modsOnly?'已开启':'已关闭')+' · '+neighbors.length+' 款邻车</small></button></div>'+
 '<p class="edition">分车保存参数、坐姿和镜面角度。</p>'+
 vehicleInfo(car)+neighborInfo()+
 (flat?'':'<details class="mod" id="modImport"><summary>导入本地车模 · GLB</summary><p>仅选有权使用的自包含 GLB。需 Y 轴朝上、车身居中，不含展台。仅本次会话替换所选车型的外观，包含所有同款邻车。轮心和镜壳未经对齐验收。物理与镜面参数独立计算。</p>'+
 '<p><label>替换车型　<select id="modTarget">'+[car,...parkedOnly].map(c=>'<option value="'+c.id+'">'+c.name+(c.id===car.id?' · 驾驶车':' · 仅邻车')+'</option>').join('')+'</select></label></p><div id="modFields"></div></details>')+
 '<div id="driveConfirm"><small id="resetWarning">换车或更改邻车将重置本次练习</small>'+
 '<button class="wide primary" id="useCar" aria-describedby="resetWarning">'+(flat?'开始俯视练习':'进入驾驶位')+'</button></div>'
 const label=$('#vehicleName')
 label.innerHTML=car.name+'<small>'+(local?'本地 MOD'+(local.userData.staticWheels?' · 车轮静态':''):modelType(car))+(flat?'':'　·　拖动查看外观')+'</small>'
 for(const btn of options.querySelectorAll('[data-model]'))btn.onclick=()=>{
   const next=driverCars.find(c=>c.id===btn.dataset.model)
   if(next&&next.id!==car.id)change(next)
 }
 $('#onlyMods').onclick=onFilter
 $('#useCar').onclick=drive
 if(!flat){
   const select=$('#modTarget')
   select.onchange=()=>modFields(parkedOnly.find(c=>c.id===select.value)||car,reload)
   select.onchange()
 }
 function reload(id){
   change(car)
   if(id===car.id)return
   // Keep the neighbour editor visible without moving the driver into it.
   $('#modImport').open=true
   $('#modTarget').value=id
   $('#modTarget').onchange()
   $('#modTarget').scrollIntoView({block:'center'})
 }
}

function modFields(target,reload){
 const {id}=target,local=localCars.get(id)
 const option=downloads[id]
 const resource=option?'<p>可选外观　'+link(...option)+'。与当前参数年款不同，需登录下载，未内置或验证该文件。</p>':''
 $('#modFields').innerHTML=resource+'<p><label>车头方向　<select id="modDir">'+['-Z','+Z','-X','+X'].map(d=>'<option>'+d+'</option>').join('')+'</select></label></p><input id="modFile" type="file" accept=".glb"><div id="modAlert" role="status"></div>'+(local?'<button id="modReset" class="wide">移除本地模型</button>':'')
 const field=$('#modFile'),status=$('#modAlert')
 if(local)status.innerText=target.name+' · 本地 MOD'+(local.userData.staticWheels?' · 车轮静态':'')
 field.onchange=async()=>{
   const file=field.files[0]
   if(!file)return
   field.disabled=true;status.innerText='正在加载车模…'
   try{
     const model=await loadLocal(file,target,$('#modDir').value)
     if(!status.isConnected)return
     localCars.set(id,model);reload(id)
   }catch(e){status.innerText='无法导入。'+String(e.message).slice(0,180);field.disabled=false}
 }
 if(local)$('#modReset').onclick=()=>{localCars.delete(id);reload(id)}
}
