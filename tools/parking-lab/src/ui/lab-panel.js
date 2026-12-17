import {defaultRearLens,validateRearLens} from '../camera/camera.js'
import {loadWheelTable,parseTable,runCheck,wheelTable,relativeWheelRows} from '../training/field-test.js'
import {wheelLoad,checkLoad} from '../physics/tire-load.js'
import {measuredWheels} from '../physics/physics.js'
import {seatLimits} from '../controls/seat-limits.js'
import {eyePoint} from '../camera/eye-pose.js'
const fmt=n=>Number(n.toFixed(6))
const number=(k,label,value='',step='any')=>'<label>'+label+'<input inputmode="decimal" type="number" step="'+step+'" id="lab-'+k+'" value="'+(Number.isFinite(value)?fmt(value):'')+'"></label>'
const group=(id,title,html)=>'<details id="'+id+'" class="labGroup"><summary>'+title+'</summary>'+html+'</details>'
const button=(id,text,primary=false)=>'<button type="button" id="'+id+'" class="wide '+(primary?'primary':'')+'">'+text+'</button>'
const warning=(node,text)=>{node.textContent=text;node.scrollIntoView({block:'nearest'})}
export function humanPanel(parent,car,cfg,refresh){
  const section=document.createElement('div')
  section.className='lab45'
  const {min,max}=seatLimits(car)
  const flags=[['neck','随颈部转动眼点'],['levelPitch','座椅升降时保持基准俯仰'],['binocular','盲区图合并左右眼可见范围']]
  section.innerHTML=group('humanOptics','转头、双眼与身高',
    '<p>设置即时生效，按车型保存。画面一次显示一个视点，盲区图可单独使用双眼。</p>'+
    button('useNeck','启用绕颈、双眼盲区与固定俯仰')+
    '<div class="seg" id="eyeChoices">'+['左眼','双眼中点','右眼'].map((s,i)=>'<button data-eye="'+(i-1)+'">'+s+'</button>').join('')+'</div>'+
    flags.map(([k,s])=>'<label>'+s+'<input type="checkbox" id="lab-'+k+'"></label>').join('')+
    '<div id="humanNumbers"></div><output id="labEyeRead"></output>'+
    '<p>以中立坐姿为起点。左右转头超过 75° 后躯干跟转，超过 135° 后仅转动视线。可低头 40°、抬头 35°。眼点限制在座舱内。角度和躯干转动为模拟设定。</p>'+
    '<div class="labGrid">'+number('stature','身高 cm（选填）',cfg.stature||'')+number('eyeHeight','正视眼高 cm',100*car.eye+cfg.height)+'</div>'+
    '<p>身高供记录。实测坐姿时眼睛离地高度决定眼点。可调 '+fmt(100*car.eye+min)+'–'+fmt(100*car.eye+max)+' cm，按整厘米调节座椅。超出时先在车型尺寸中修改基础眼高。</p>'+
    button('applyHeight','套用坐姿')+'<output id="humanMsg" role="status"></output>')
  parent.append(section)
  const q=k=>section.querySelector(k)
  const read=(syncHeight=false)=>{
    const p=eyePoint(car,cfg)
    q('#labEyeRead').textContent='当前眼点 · 离地 '+(p.y*100).toFixed(1)+' cm，距中线 '+Math.abs(p.x*100).toFixed(1)+' cm'
    for(const b of section.querySelectorAll('[data-eye]'))b.classList.toggle('active',+b.dataset.eye===cfg.eyeSide)
    for(const [k] of flags)q('#lab-'+k).checked=cfg[k]
    if(syncHeight)q('#lab-eyeHeight').value=fmt(100*car.eye+cfg.height)
  }
  for(const b of section.querySelectorAll('[data-eye]'))b.onclick=()=>{cfg.eyeSide=+b.dataset.eye;read();refresh()}
  for(const [k] of flags)q('#lab-'+k).onchange=e=>{cfg[k]=e.target.checked;read();refresh()}
  q('#useNeck').onclick=()=>{Object.assign(cfg,{neck:true,binocular:true,levelPitch:true});read();refresh()}
  const previous=q('#humanOptics')
  for(const [k,s,lo,hi,unit] of [['ipd','瞳距',50,76,'mm'],['neckDepth','颈轴至眼点 · 前向',6,14,'cm'],['neckDrop','颈轴至眼点 · 向上',0,14,'cm']]){
    const field=document.createElement('div')
    field.innerHTML='<label for="lab-'+k+'">'+s+'<output></output></label><input type="range" id="lab-'+k+'" min="'+lo+'" max="'+hi+'" value="'+cfg[k]+'">'
    const input=field.lastElementChild
    const update=()=>{
      field.querySelector('output').textContent=input.value+' '+unit
      input.style.setProperty('--pct',100*(input.value-lo)/(hi-lo)+'%')
    }
    input.oninput=()=>{cfg[k]=+input.value;update();read();refresh()}
    q('#humanNumbers').append(field);update()
  }
  q('#applyHeight').onclick=()=>{
    const stature=q('#lab-stature').valueAsNumber,raw=q('#lab-eyeHeight').valueAsNumber-car.eye*100
    if(q('#lab-stature').value&&!(stature>=120&&stature<=220))return warning(q('#humanMsg'),'身高可留空，填写范围为 120–220 cm。')
    if(!(raw>=min-1e-6&&raw<=max+1e-6))return warning(q('#humanMsg'),'眼高超出座椅范围。请核对基础眼高。')
    cfg.stature=stature||0
    const slider=parent.querySelector('#height')
    slider.value=Math.round(raw);slider.dispatchEvent(new Event('input'))
    read();warning(q('#humanMsg'),'已按眼高设置座椅。')
  }
  section.addEventListener('toggle',()=>{if(previous.open)read(true)},true)
  read();return read
}
const lensFields=[['height','离地 m'],['offset','右移 m'],['back','尾外伸 m'],['pitch','向下 °'],['yaw','向右 °'],['roll','滚转 °'],['fx','fx 像素'],['fy','fy 像素'],['cx','cx 像素'],['cy','cy 像素'],['k1','k₁'],['k2','k₂'],['k3','k₃'],['k4','k₄']]
const loadFields=[['frontKg','前轴荷 kg'],['rearKg','后轴荷 kg'],['frontK','前轮刚度 kN/m'],['rearK','后轮刚度 kN/m'],['frontCirc','前滚周长 mm'],['rearCirc','后滚周长 mm']]
const checks={
 wheels:['左右轮角','方向盘角 °，左轮角 °，右轮角 °。方向盘左负右正，两轮填绝对值。',['左轮 °','右轮 °']],
 pose:['倒车落点','方向盘角 °，后轴行程 m，终点 X m，终点 Z m，车头偏航 °。每行从后轴中点原点出发并保持打角，倒车行程为负，X 向右、Z 向后，右转航向为正。',['横向 cm','纵向 cm','航向 °']],
 camera:['后摄像素','相对于车身中心的 X、Y、Z（米），水平像素、垂直像素。X 向右、Y 向上、Z 向后。显示图已镜像，以 600 × 330 左上像素中心为原点。',['水平 px','垂直 px']]
}
export function calibrationLab(parent,car,apply,accept,flat){
  const el=document.createElement('div');el.className='lab45'
  const saved=wheelTable(car), measured=measuredWheels(car)
  el.innerHTML=group('labEngineering','实测标定与误差核对',
    '<p>每项单独应用并重新开始练习。先保存车型尺寸，再填写本页。所有数据只在本机处理。</p>'+
    group('labWheels','双轮转角与实际半径'+(measured?' · 已录入':''),
      '<p>每行四列，方向盘角 °（左负右正）、左前轮偏角 °、右前轮偏角 °、后轴中点半径 m。两轮填相对直行的偏角绝对值。轮角决定轮胎方向与接触，半径决定轨迹。</p>'+
      '<p>可增删测点，间距自定。同一角度左右各一行，每侧至少两个角度，含打满 '+car.lock+'°。不填 0°。靠近打满时可加密测点。</p>'+
      '<p>当前'+(measured?'录入':'参考')+'角度　±'+saved.filter(v=>v[0]>0).map(v=>v[0]+'°').join('、±')+'</p>'+
      '<textarea id="wheelData" rows="8" placeholder="方向盘角, 左前轮, 右前轮, 半径" aria-label="双轮转角与半径"></textarea>'+
      button('loadWheelExample',measured?'重新载入已保存的测点':'查看当前模型计算值')+
      group('wheelRaw','用直行读数校正仪器零位',
        '<p>仅适用于带正负号的原始轮轴读数。以车身纵轴为基准，左偏为负，右偏为正。已换算为相对直行的偏角时，请直接填上表。</p>'+
        '<div class="labGrid">'+number('zeroLeft','直行左轮 °')+number('zeroRight','直行右轮 °')+'</div>'+
        '<textarea id="rawWheelData" rows="4" placeholder="方向盘角, 左轮读数, 右轮读数, 半径" aria-label="仪器原始记录"></textarea>'+
        '<p>各轮分别减去直行读数，再填入上表。换算将覆盖上表草稿。保存时仅保留相对偏角，不模拟静态前束。</p>'+
        button('convertWheelRows','校正并填入上表'))+
      button('reviewWheels','对比理想轮角')+'<p id="wheelNote" role="status"></p>'+button('applyWheels','应用独立双轮曲线',true))+
    group('labTires','轴荷与轮胎压缩'+(car.tireLoad?' · 已启用':''),
      '<p>填写整根车轴的称重读数和单条轮胎垂向刚度，左右均分。按轴选填实测滚动周长。留空时用标称半径减去压缩量的三分之一，估算有效滚动半径。</p><div class="labGrid">'+loadFields.map(([k,s])=>number(k,s,car.tireLoad?.[k]||'')).join('')+'</div>'+
      '<output id="loadPreview"></output><p>平地静载会影响轮心高度和低障碍接触。有效滚动半径只影响车轮自转，不修正转弯半径。未模拟侧滑和悬架响应。</p>'+
      button('previewLoad','计算压缩量')+button('applyLoad','应用轮胎参数',true)+button('clearLoad','恢复标称轮胎'))+
    (flat?'':group('labLens','后摄镜头与畸变'+(car.rearLens?' · 已设置':''),
      '<select id="lensType" aria-label="后摄模型"><option value="pinhole">校正针孔 · 默认 116°</option><option value="fisheye">鱼眼 · 示例 150°</option></select>'+
      '<p>切换会填入示例。使用未经镜像的 600 × 330 OpenCV 内参，原点为左上像素中心。角度以度为单位，滚转为相机顺时针旋转。鱼眼使用四阶系数，超过可用范围会有黑边。</p><div class="labGrid" id="lensNumbers"></div>'+
      button('applyLens','应用后摄参数',true)+button('clearLens','恢复默认镜头')))+
    group('labChecks','用留出的数据独立核对',
      '<p>用未参与标定的点。核对只读已保存的模型，数据不会参与拟合。</p><select id="checkKind" aria-label="核对类型">'+Object.entries(checks).map(([k,[name]])=>'<option value="'+k+'">'+name+'</option>').join('')+'</select>'+
      '<p id="checkHead"></p><textarea rows="4" id="checkRows" aria-label="独立验收数据" placeholder="多行数据，每行一次独立试验"></textarea>'+
      button('runCheck','计算误差',true)+'<output id="checkStats" role="status"></output>'))
  parent.append(el)
  const q=id=>el.querySelector('#'+id)
  function action(id,fn){
    const b=q(id)
    b.onclick=()=>{
      const details=b.closest('details')
      let out=details.querySelector(':scope > .labError')
      if(!out){out=document.createElement('output');out.className='labError';out.setAttribute('role','alert');details.append(out)}
      out.textContent=''
      try{fn()}catch(e){warning(out,e.message)}
    }
  }
  function use(candidate){
    candidate={...candidate,custom:true}
    if(!accept(candidate))return
    apply(candidate)
  }
  const showRows=rows=>q('wheelData').value=rows.map(row=>row.join(', ')).join('\n')
  const setWheels=()=>showRows(measured ?
    ['left','right'].flatMap((side,i)=>car.steeringMap[side].map(([a,R,l,r])=>[i?a:-a,l,r,R])) :
    saved.map(([a,...values])=>[a,...values.map(fmt)]))
  if(measured)setWheels()
  function consistency(rows){
    const delta=rows.flatMap(([a,l,r,R])=>[Math.abs(l-Math.atan2(car.wb,R+Math.sign(a)*car.track/2)*180/Math.PI),Math.abs(r-Math.atan2(car.wb,R-Math.sign(a)*car.track/2)*180/Math.PI)])
    return '与所填半径对应的理想无侧滑轮角最大差 '+Math.max(...delta).toFixed(2)+'°。偏差较大时请核对半径口径及单位。'
  }
  const clearWheelError=id=>q(id).querySelector(':scope > .labError')?.replaceChildren()
  q('wheelRaw').oninput=()=>clearWheelError('wheelRaw')
  action('convertWheelRows',()=>{
    const rows=parseTable(q('rawWheelData').value,4)
    const converted=relativeWheelRows(car,rows,q('lab-zeroLeft').valueAsNumber,q('lab-zeroRight').valueAsNumber)
    showRows(converted)
    clearWheelError('labWheels')
    q('wheelRaw').open=false
    q('wheelNote').textContent='已换算 '+rows.length+' 行，尚未应用。'+consistency(converted)
    q('wheelData').scrollIntoView({block:'center'})
  })
  action('reviewWheels',()=>{
    const rows=parseTable(q('wheelData').value,4)
    loadWheelTable(car,rows)
    q('wheelNote').textContent=consistency(rows)
  })
  if(measured)q('wheelNote').textContent=consistency(saved)
  q('wheelData').oninput=()=>{q('wheelNote').textContent='';clearWheelError('labWheels')}
  action('loadWheelExample',()=>{
    setWheels();clearWheelError('labWheels')
    q('wheelNote').textContent=measured?consistency(saved):'这些是已保存模型的计算值，仅供对照。请用外部记录替换后再应用。'
  })
  action('applyWheels',()=>{
    const rows=parseTable(q('wheelData').value,4)
    const model=loadWheelTable(car,rows)
    if(!measured){
      const values=new Map(wheelTable(car,model.steeringMap.left.map(v=>v[0])).map(r=>[r[0],r]))
      if(rows.every(r=>values.get(r[0]).every((v,j)=>fmt(r[j])===fmt(v))))throw Error('请先用实测数据替换示例。')
    }
    use(model)
  })
  function load(){
    const t=Object.fromEntries(loadFields.map(([k])=>[k,q('lab-'+k).valueAsNumber]))
    for(const k of ['frontCirc','rearCirc']){
      if(q('lab-'+k).validity.badInput)throw Error('请核对滚动周长的数值')
      if(q('lab-'+k).value==='')t[k]=0
      else if(!(t[k]>0))throw Error('滚动周长请填正数或留空')
    }
    const c={...car,tireLoad:t}
    checkLoad(c)
    q('loadPreview').textContent=['前','后'].map((s,i)=>{
      const a=wheelLoad(c,!!i)
      const source=(i?t.rearCirc:t.frontCirc)?'实测周长换算':'静载估算'
      return s+'轮压缩 '+(a.deflection*1000).toFixed(1)+' mm，轮心 '+(a.hub*1000).toFixed(1)+' mm\n滚动半径 '+(a.rolling*1000).toFixed(1)+' mm · '+source
    }).join('\n')
    return c
  }
  q('labTires').oninput=()=>{q('loadPreview').textContent=''}
  action('previewLoad',load);action('applyLoad',()=>use(load()))
  action('clearLoad',()=>{const c={...car};delete c.tireLoad;use(c)})
  if(car.tireLoad)load()
  if(!flat){
    function drawLens(lens){
      q('lensType').value=lens.model
      q('lensNumbers').innerHTML=lensFields.filter(([k])=>!k.startsWith('k')||lens.model==='fisheye').map(([k,s])=>number('lens-'+k,s,lens[k])).join('')
    }
    drawLens(car.rearLens||defaultRearLens(car))
    q('lensType').onchange=()=>drawLens(defaultRearLens(car,q('lensType').value))
    action('clearLens',()=>{const c={...car};delete c.rearLens;use(c)})
    action('applyLens',()=>{
      const lens=defaultRearLens(car,q('lensType').value)
      for(const [k] of lensFields)if(q('lab-lens-'+k))lens[k]=q('lab-lens-'+k).valueAsNumber
      const problem=validateRearLens(car,lens)
      if(problem)throw Error(problem)
      use({...car,rearLens:lens})
    })
  }
  q('checkKind').onchange=()=>{
    q('checkHead').textContent=checks[q('checkKind').value][1]
    q('checkRows').value=q('checkStats').textContent=''
  }
  q('checkKind').onchange()
  q('checkRows').oninput=()=>{q('checkStats').textContent=''}
  action('runCheck',()=>{
    const mode=q('checkKind').value, rows=parseTable(q('checkRows').value,mode==='wheels'?3:5)
    const {stats,diffs,knots,atLimit}=runCheck(car,mode,rows)
    const label=checks[mode][2]
    const summary=stats.map((s,j)=>label[j]+'　'+[s.mean,s.p95,s.max].map(v=>v.toFixed(3)).join(' / ')).join('\n')
    warning(q('checkStats'),(rows.length-knots)+(mode==='camera'?' 行 · 绝对像素误差':' 行 · 排除重合角后的绝对误差')+'\n均值 / 第 95 百分位 / 最大值\n'+summary+
     (knots?'\n其中 '+knots+' 行与标定角重合，仅列逐行偏差。'+(knots===rows.length?'请另取未参与拟合的角度。':''):atLimit?'\n含打满角度，可能与默认半径重合。':'')+
     '\n逐行偏差（模型减实测）\n'+diffs.slice(0,10).map((r,i)=>(i+1)+'　'+r.map(n=>Math.abs(n)<.0005?'0.000':n.toFixed(3)).join(' / ')).join('\n')+(rows.length>10?'\n逐行只展示前 10 行。':''))
  })
}
