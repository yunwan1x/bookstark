import {curvature,angles,measuredWheels} from '../physics/physics.js'
// Both steering directions use the same sampling angles but independent radii
// and independent measured road-wheel rotations. Keep old V4 profiles intact.
export const steeringPoints=car=>car.steeringMap?.left?.map(row=>row[0])??
  [90,180,360,car.lock].filter((a,i,all)=>a<=car.lock&&all.indexOf(a)===i)

export function validatePoints(car,points){
  if(!Array.isArray(points)||points.length<2||points.length>1000)
    throw Error('每侧请填 2 至 1000 个转角，包含一个中间角和打满角。')
  let prev=0
  for(const a of points){
    if(!Number.isFinite(a)||a<=0||a>car.lock)throw Error('测点须大于 0° 且不超过 '+car.lock+'°。')
    if(a<=prev)throw Error('测点须按角度递增，不能重复。')
    prev=a
  }
  if(prev!==car.lock)throw Error('请包含两侧打满角 '+car.lock+'°，以免超出实测范围。')
  return points
}
export function parsePoints(car,text){
  const points=text.trim().split(/[\s,，;；、]+/).map(Number)
  return validatePoints(car,points.sort((a,b)=>a-b))
}

// The saved map always uses rear axle midpoint radii (m). The outer front
// wheel center is one wheelbase ahead and half a front track farther out.
const datums={rear:'后轴中点半径',front:'外前轮中心半径',diameter:'外前轮中心直径',
  innerAngle:'内前轮偏转角',outerAngle:'外前轮偏转角'}
const wheelDatum=d=>d==='innerAngle'||d==='outerAngle'
const unitOf=d=>wheelDatum(d)?'°':'m'
const rad=Math.PI/180
const offset=(car,d)=>d==='innerAngle'?-car.track/2:car.track/2
function validateMeasurement(car,value,datum){
  if(!Object.hasOwn(datums,datum))throw Error('请选择测量位置')
  if(!Number.isFinite(value)||value<=0)throw Error('半径无效。请填正数，单位为米。')
  if(!Number.isFinite(car.wb)||car.wb<=0||!Number.isFinite(car.track)||car.track<=0)
    throw Error('请先核对轴距和前轮距。')
}
export function measurement(car,rearRadius,datum){
  validateMeasurement(car,rearRadius,datum)
  if(datum==='rear')return rearRadius
  if(wheelDatum(datum)){
    if(rearRadius<=car.track/2)throw Error('后轴半径必须大于前轮距的一半。')
    return Math.atan2(car.wb,rearRadius+offset(car,datum))/rad
  }
  const value=Math.hypot(rearRadius+car.track/2,car.wb)*(datum==='diameter'?2:1)
  if(!Number.isFinite(value))throw Error('换算结果超出范围，请核对测量单位。')
  return value
}
export function rearRadius(car,value,datum){
  if(wheelDatum(datum)&&!(value>0&&value<90))
    throw Error('车轮转角须大于 0° 且小于 90°。请填写前轮相对直行的偏转角。')
  validateMeasurement(car,value,datum)
  if(wheelDatum(datum)){
    const rear=car.wb/Math.tan(value*rad)-offset(car,datum)
    if(!Number.isFinite(rear)||rear<=car.track/2+1e-9)
      throw Error('前轮角度与轴距、前轮距不符，请核对内外轮和角度。')
    return rear
  }
  if(datum==='rear'){
    if(value<=car.track/2)throw Error('后轴半径必须大于前轮距的一半。')
    return value
  }
  const r=value/(datum==='diameter'?2:1)
  if(r<=Math.hypot(car.wb,car.track))throw Error('外前轮轨迹与轴距、前轮距不符，请核对半径或直径。')
  const rear=Math.sqrt((r-car.wb)*(r+car.wb))-car.track/2
  if(!Number.isFinite(rear)||rear<=0)throw Error('换算结果超出范围，请核对测量单位。')
  return rear
}

// Independent check. This point is never added to the fit.
export function checkSteering(car,side,angle,datum,observed){
  if(side!=='left'&&side!=='right')throw Error('请选择左转或右转。')
  if(!Number.isFinite(angle)||angle<=0||angle>car.lock)throw Error('请填大于 0° 且不超过 '+car.lock+'° 的转角。')
  const r=1/Math.abs(curvature(car,side==='left'?-angle:angle))
  const sign=side==='left'?-1:1
  const key=(datum==='innerAngle')===(sign>0)?'right':'left'
  const predicted=wheelDatum(datum)&&measuredWheels(car)? Math.abs(angles(car,sign*angle)[key])/rad : measurement(car,r,datum)
  const knot=!!car.steeringMap?.[side]?.some(([a])=>a===angle)
  if(observed==null)return {predicted,knot}
  if(!wheelDatum(datum)||!measuredWheels(car))rearRadius(car,observed,datum)
  else if(!(observed>0&&observed<90))throw Error('轮角请填正数且小于 90°')
  const delta=predicted-observed
  return {predicted,knot,delta,percent:delta/observed*100}
}

export function createCalibration(car,values,angles=steeringPoints(car)){
  validatePoints(car,angles)
  const steeringMap={}
  for(const side of ['left','right']){
    let previous=Infinity
    const points=values[side]||[]
    if(points.length!==angles.length)throw Error('请填完两侧各角度的后轴中点半径')
    steeringMap[side]=angles.map((angle,i)=>{
      const r=Number(points[i])
      if(!Number.isFinite(r)||r<=Math.max(car.track*.5+.1,car.wb/Math.sqrt(3))||r>=previous||r>1000)
        throw Error((side==='left'?'左':'右')+'转 '+angle+'° 的半径无效。请填正数，半径应随打角增大而减小，且等效前轮角须小于 60°。')
      previous=r
      return [angle,r]
    })
  }
  return {...car,custom:true,steeringMap}
}

const selectStyle='font:inherit;color:white;background:#101719;border:1px solid #ffffff33;border-radius:7px;padding:8px 3px;min-width:0'
const fmt=v=>String(Number(v.toFixed(6)))
export function calibrationForm(parent,car,onApply,dimensions){
  const details=document.createElement('details')
  details.id='curveForm'
  if(measuredWheels(car)){
    details.innerHTML='<summary>双轮角度与半径 · 独立标定</summary><p>两前轮偏角和曲率分别插值。恢复固定比会清除这组数据。</p><button type="button" class="wide" id="editWheelMap">编辑双轮测点</button><button type="button" class="wide" id="curveFixed">恢复固定转向比</button>'
    parent.append(details)
    const read=()=>{const c=dimensions.readDraft();return c&&dimensions.accept(c)?c:null}
    dimensions.form.onsubmit=e=>{e.preventDefault();const c=read();if(c)dimensions.onSave(c)}
    details.querySelector('#editWheelMap').onclick=()=>{
      parent.querySelector('#labEngineering').open=true
      const panel=parent.querySelector('#labWheels')
      panel.open=true
      panel.scrollIntoView({block:'start'})
    }
    details.querySelector('#curveFixed').onclick=()=>{const c={...car};delete c.steeringMap;delete c.calibrationDatum;if(dimensions.accept(c))onApply(c)}
    return read
  }
  const storedPoints=steeringPoints(car)
  let pts=[],fields=[],saved=[]
  details.innerHTML=`
    <summary>左右转向曲线 · ${car.steeringMap?'自填数据':'固定比估算'}</summary>
    <label>实测口径
      <select id="curveDatum" style="${selectStyle}">
      ${Object.entries(datums).map(([key,label])=>'<option value="'+key+'">'+label+'（'+unitOf(key)+'）</option>').join('')}
      </select>
    </label>
    <p id="curveHint"></p>
    <button id="curvePointToggle" type="button" class="wide" aria-expanded="false" aria-controls="curvePointEditor">自定义测点角度</button>
    <section id="curvePointEditor" hidden>
      <p>每侧至少两个角度，含打满 ${car.lock}°。填正数，用逗号分隔。可在接近打满处加密。更新后保留相同角度的数值，移除的行不参与标定。</p>
      <textarea id="curvePoints" aria-label="方向盘测点角度" rows="2" style="${selectStyle};width:100%;box-sizing:border-box;user-select:text;font-size:16px"></textarea>
      <button type="button" class="wide" id="curveUpdate">更新测点表格</button>
    </section>
    <form novalidate>
      <div class="curve-grid">
        <span>方向盘</span><span id="curveLeft"></span><span id="curveRight"></span>
      </div>
      <p role="alert"></p>
      <button class="wide primary" type="submit">应用曲线并重开</button>
    </form>
    ${car.steeringMap?'<button id="curveFixed" type="button" class="wide">恢复固定转向比</button>':''}
    <button id="curveCheckToggle" type="button" class="wide" aria-expanded="false" aria-controls="curveCheck">用另一组实测值核对</button>
    <section id="curveCheck" hidden></section>
    <p>左右两侧按曲率分别插值，保存时换算为后轴中点半径。修改轴距、前轮距、转向比或限位会清除原曲线。请先保存新限位，再录入新角度。实测记录请另行备份。</p>`
  const q=s=>details.querySelector(s)
  const form=q('form'),alert=q('[role=alert]'),select=q('#curveDatum'),check=q('#curveCheck')
  const grid=form.querySelector('.curve-grid'),pointList=q('#curvePoints')
  let datum='rear'
  const angularHint=d=>(d==='innerAngle'?'左转取左前轮，右转取右前轮。':'左转取右前轮，右转取左前轮。')+
    '填写车轮相对直行的偏转角绝对值。另一轮按理想阿克曼几何推算。'
  // Keep the exact rear radius behind a rounded display when changing units.
  // Toggling the selector alone must not mark the saved calibration as edited.
  const rendered=new WeakMap()
  function decode(x,base){
    if(x.validity.badInput)throw Error('请核对输入的数字。')
    if(x.value==='')return null
    const stored=rendered.get(x)
    if(stored&&stored.text===x.value&&(datum==='rear'||(stored.wb===base.wb&&stored.track===base.track)))return stored.r
    return rearRadius(base,x.valueAsNumber,datum)
  }
  const savedByAngle=new Map(['left','right'].flatMap((side,i)=>
    (car.steeringMap?.[side]||[]).map(([a,r])=>[i?a:-a,r])))
  function labels(base){
    const angular=wheelDatum(datum),unit=angular?'角度':datum==='diameter'?'直径':'半径'
    q('#curveHint').textContent=(angular?angularHint(datum):
      (datum==='rear'?'取左右后轮中心的中点。':'左转取右前轮，右转取左前轮，沿轮迹中心量。')+
      '请勿填轮胎外沿或车身扫过的范围。')+'灰字为模型参考值。切换口径会换算已填数字。'
    q('#curveLeft').textContent=angular?'左转 · '+(datum==='innerAngle'?'左轮':'右轮'):'左转'+unit
    q('#curveRight').textContent=angular?'右转 · '+(datum==='innerAngle'?'右轮':'左轮'):'右转'+unit
    fields.forEach((x,i)=>{
      const a=pts[Math.floor(i/2)],sign=i%2?1:-1
      x.setAttribute('aria-label','方向盘'+(sign<0?'左':'右')+a+'度'+datums[datum]+(angular?'（度）':'（米）'))
      const radius=base?Math.abs(1/curvature(base,sign*a)):Infinity
      x.placeholder=Number.isFinite(radius)?measurement(base,radius,datum).toFixed(4):''
    })
    if(q('#curveCheckLabel'))q('#curveCheckLabel').textContent='实测'+unit+'（'+unitOf(datum)+'）'
  }
  function switchDatum(next,base){
    // Convert the full draft atomically, including the optional hold-out.
    const toConvert=check.childElementCount?[...fields,q('#curveMeasure')]:fields
    const format=r=>r==null?'':next==='rear'?String(r):fmt(measurement(base,r,next))
    const values=toConvert.map((x,i)=>{
      try{
        // Reformat intact saved cells from their canonical radius even when
        // the draft geometry has changed. Display conversion is not an edit.
        const unchanged=i<fields.length&&!x.validity.badInput&&x.value===x.defaultValue
        const r=unchanged?saved[i]:decode(x,base)
        return {r,text:format(r),wb:base.wb,track:base.track}
      }catch(e){
        if(x.id==='curveMeasure')throw Error('请先修正或清空核对用的实测值。'+e.message)
        throw e
      }
    })
    datum=next
    toConvert.forEach((x,i)=>{
      if(i<fields.length)x.defaultValue=format(saved[i])
      x.value=values[i].text
      rendered.set(x,values[i])
    })
    labels(base)
  }
  // Reuse inputs by signed angle to preserve drafts and the unrounded
  // rear radius when inserting an intermediate knot or changing units.
  function showPoints(points,base){
    const cells=new Map(fields.map((field,i)=>[(i%2?1:-1)*pts[Math.floor(i/2)],field]))
    const children=[...grid.children].slice(0,3)
    const nextFields=[],nextSaved=[]
    for(const a of points){
      const label=document.createElement('span')
      label.textContent=a+'°'
      label.style.overflowWrap='anywhere'
      children.push(label)
      for(const direction of [-1,1]){
        const key=a*direction,r=savedByAngle.get(key)??null
        let x=cells.get(key)
        if(!x){
          x=document.createElement('input')
          Object.assign(x,{type:'number',inputMode:'decimal',step:'any',min:0})
          if(r!=null){
            const text=datum==='rear'?String(r):fmt(measurement(base,r,datum))
            x.defaultValue=x.value=text
            rendered.set(x,{r,text,wb:base.wb,track:base.track})
          }
        }
        children.push(x);nextFields.push(x);nextSaved.push(r)
      }
    }
    pts=points;fields=nextFields;saved=nextSaved
    pointList.value=points.join(', ')
    grid.replaceChildren(...children)
    labels(base)
  }
  datum=select.value=car.steeringMap&&wheelDatum(car.calibrationDatum)?car.calibrationDatum:'rear'
  showPoints(storedPoints,car)
  const guardPoints=()=>{
    if(pointList.value!==pts.join(', '))throw Error('角度列表已编辑，请先点「更新测点表格」。')
  }
  function editPoints(open){
    q('#curvePointEditor').hidden=!open
    q('#curvePointToggle').setAttribute('aria-expanded',String(open))
    q('#curvePointToggle').textContent=open?'收起测点编辑':'自定义测点角度'
  }
  q('#curvePointToggle').onclick=()=>editPoints(q('#curvePointEditor').hidden)
  pointList.oninput=()=>{alert.textContent='';compare()}
  q('#curveUpdate').onclick=()=>{
    alert.textContent=''
    const base=dimensions.readDraft()
    if(!base)return
    try{
      if(base.lock!==car.lock)throw Error('限位已改变。请先应用新限位。')
      showPoints(parsePoints(car,pointList.value),base)
      compare()
      grid.scrollIntoView({block:'nearest'})
    }catch(e){alert.textContent=e.message;alert.scrollIntoView({block:'nearest'})}
  }
  const changed=()=>storedPoints.join(',')!==pts.join(',')||fields.some(x=>x.validity.badInput||x.value!==x.defaultValue)
  function calibrated(base){
    if(base.lock!==car.lock)throw Error('限位已改变，当前测点对应原限位。请恢复原限位，或撤销曲线修改后先应用新限位。')
    if(car.steeringMap&&!base.steeringMap)
      throw Error('轴距、前轮距或转向比已改变。请先撤销曲线编辑并应用车辆参数，再录入新曲线。')
    const rows=fields.map((x,i)=>{
      try{return decode(x,base)}
      catch(e){throw Error((i%2?'右':'左')+'转 '+pts[Math.floor(i/2)]+'° · '+e.message)}
    })
    if(rows.includes(null))throw Error('请填完左右两侧的实测值。灰色参考值不会自动填入。')
    for(let i=2;i<rows.length;i++)if(rows[i]>=rows[i-2]&&wheelDatum(datum))
      throw Error((i%2?'右':'左')+'转 '+pts[Math.floor(i/2)]+'° 的前轮偏转角应大于上一测点。')
    const result=createCalibration(base,{left:rows.filter((_,i)=>!(i%2)),right:rows.filter((_,i)=>i%2)},pts)
    result.calibrationDatum=datum
    return result
  }
  function compare(){
    if(check.hidden)return
    const out=q('#curveResult')
    try{
      guardPoints()
      const base=dimensions.inspect()
      if(!base)throw Error('请先核对车辆尺寸。')
      const draft=changed(),model=draft?calibrated(base):base
      const observed=q('#curveMeasure'),a=q('#curveAngle').valueAsNumber
      const data=checkSteering(model,q('#curveSide').value,a,datum,
        observed.value===''&&!observed.validity.badInput?null:observed.valueAsNumber)
      const prefix=draft?'草稿曲线':model.steeringMap?'已存曲线':'固定比估算'
      const unit=wheelDatum(datum)?'°':' m'
      const lines=[prefix+' · '+datums[datum]+' '+data.predicted.toFixed(3)+unit]
      if(data.delta!=null){
        const signed=(v,n)=>Number(v.toFixed(n))>0?'+'+v.toFixed(n):Number(v.toFixed(n))<0?v.toFixed(n):(0).toFixed(n)
        lines.push('模型 − 实测　'+signed(data.delta,3)+unit+'（'+signed(data.percent,1)+'%）')
      }
      if(data.knot)lines.push('此角度已用于标定。另选一个角度，才能独立验证。')
      else if(a===model.lock)lines.push('打满半径可能已用于估算，建议另选中间角度。')
      out.textContent=lines.join('\n')
      out.style.color=''
    }catch(e){out.textContent=e.message;out.style.color='#ffd78e'}
  }
  q('#curveCheckToggle').onclick=e=>{
    if(!check.childElementCount){
      check.innerHTML=`<p>选一个未用于标定的转角。核对使用上方口径，结果不写入曲线。</p>
        <div class="curve-grid" style="grid-template-columns:1fr 1.3fr 1.8fr">
          <span>方向</span><span>转角（°）</span><span id="curveCheckLabel"></span>
          <select id="curveSide" aria-label="核对方向" style="${selectStyle}"><option value="left">左转</option><option value="right">右转</option></select>
          <input id="curveAngle" aria-label="核对方向盘角度" type="number" inputmode="decimal" step="any" value="${car.lock>270?270:135}">
          <input id="curveMeasure" aria-labelledby="curveCheckLabel" type="number" step="any" inputmode="decimal">
        </div>
        <output style="display:block;font-size:13px;white-space:pre-line;line-height:1.75;margin-top:8px" id="curveResult"></output>`
      labels(dimensions.inspect())
    }
    check.hidden=!check.hidden
    e.currentTarget.setAttribute('aria-expanded',String(!check.hidden))
    e.currentTarget.textContent=check.hidden?'用另一组实测值核对':'收起实测核对'
    compare()
    if(!check.hidden)check.scrollIntoView({block:'nearest'})
  }
  select.onchange=()=>{
    alert.textContent=''
    const base=dimensions.readDraft()
    if(!base){select.value=datum;return}
    try{switchDatum(select.value,base);compare()}
    catch(e){select.value=datum;alert.textContent=e.message}
  }
  form.oninput=()=>{alert.textContent='';compare()}
  check.oninput=compare
  dimensions.form.addEventListener('input',()=>{labels(dimensions.inspect());compare()})

  // Check the live input values, including programmatic edits and pasted data.
  // Commit only when both forms describe a single valid vehicle.
  function readDraft(source='save'){
    alert.textContent=''
    const base=dimensions.readDraft()
    if(!base)return null
    if(source==='fixed'){
      const candidate={...base}
      delete candidate.steeringMap
      delete candidate.calibrationDatum
      return dimensions.accept(candidate)?candidate:null
    }
    try{guardPoints()}catch(e){
      alert.textContent=e.message
      details.open=true
      editPoints(true)
      alert.scrollIntoView({block:'nearest'})
      return null
    }
    if(!changed()&&(source!=='curve'||car.steeringMap)){
      if(base===car)return car
      return dimensions.accept(base)?base:null
    }
    try{
      const candidate=calibrated(base)
      return dimensions.accept(candidate)?candidate:null
    }catch(e){
      alert.textContent=e.message
      details.open=true
      alert.scrollIntoView({block:'nearest'})
      return null
    }
  }
  const apply=source=>{
    const candidate=readDraft(source)
    if(candidate)(source==='dimensions'?dimensions.onSave:onApply)(candidate)
  }
  form.onsubmit=e=>{e.preventDefault();apply('curve')}
  dimensions.form.onsubmit=e=>{e.preventDefault();apply('dimensions')}
  if(car.steeringMap)q('#curveFixed').onclick=()=>apply('fixed')
  parent.append(details)
  return readDraft
}
