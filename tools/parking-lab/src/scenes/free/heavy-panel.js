import {phases,consignments,faults,workLabel,workHint,nextBay,stationHint} from './heavy-work.js'

export function heavyPanel({freeze,coachButton,coachChange,coachDoor,dismount}){
  const panel=document.createElement('dialog')
  panel.id='heavyDispatch'
  panel.setAttribute('aria-label','车辆调度台')
  document.body.append(panel)
  let layout
  const button=(cmd,label,on=false,disabled=false)=>'<button data-job="'+cmd+'"'+(on?' class="selected"':'')+(disabled?' disabled':'')+'>'+label+'</button>'
  const readout=(title,text)=>'<div><small>'+title+'</small><b>'+text+'</b></div>'
  function show(){
    const d=layout.session.bus,c=d.heavy==='coach',s=d.state,task=d.phase!=='free',lock=task||!!d.operation
    const status=d.fault?faults[d.fault]:d.brakeTemp>250?'制动过热':d.air<480?'气压过低':'正常'
    const shift=(d.manual?'M':'A')+d.transmission
    const bay=nextBay(d)
    const job=d.stations[bay].label
    const last=d.lastTrip
    const trip=task?'本次 '+((d.metres-d.billStart)/1000).toFixed(1)+' km　'+(c?'舒适度':'平稳度')+' '+Math.round(d.score)+' 分':
      last?'上次 '+last.km.toFixed(1)+' km · '+last.score+' 分 · 已送达 '+last.delivered+(c?' 人':' 吨'):'不接任务也可以自由驾驶'
    const trim=(key,title,range)=>'<label>'+title+'<input type="range" min="-'+range+'" max="'+range+'" step="0.005" value="'+d[key]+'" data-trim="'+key+'"></label>'
    panel.innerHTML='<header><div><small>车辆调度　/　'+phases[d.phase]+'</small><h2>'+d.spec.name+'　'+(d.metres/1000).toFixed(1)+' km</h2></div>'+button('close','继续驾驶　U')+'</header>'+
      '<div class="rigStats">'+readout('车况',status)+readout('柴油',Math.round(d.fuel*d.spec.tank)+' L')+
       readout('储气压力',Math.round(d.air)+' kPa')+readout('制动温度',Math.round(d.brakeTemp)+' °C')+
       readout('总质量',(d.massKg/1000).toFixed(2)+' t')+readout(c?'旅客 / 行李':'载重 / 过磅',c?d.passengers+' 人 / '+d.baggage+' 件':d.load+' t / '+(d.weighed?(d.weighed/1000).toFixed(1)+' t':'—'))+'</div>'+
      '<section><b>'+d.stations[0].label+'　→　'+d.stations[1].label+'</b><p>'+trip+'</p><div>'+
       (c?[6,12,24,45].map(n=>button(n,n+' 位旅客',d.booked===n,lock)).join(''):
        Object.entries(consignments).map(([key,o])=>button(key,o.label+' '+o.tonnes+' t',d.cargo===key,lock)).join(''))+
       button('via',d.viaService?'途经云栖服务区':'直达终点',d.viaService,lock)+'</div>'+
       '<p>'+job+' · '+(stationHint(d,bay)||'已对位')+'　'+(d.rested?'已休息':'')+'</p><div>'+
       button('work',workLabel(d)+'　T',true,!!d.operation)+button('navigate','导航至'+job)+button('rest','服务区休息 20 分钟')+'</div></section>'+
      '<section><b>驾驶控制</b><div>'+button('engine',(d.engine?'熄火':'启动')+'　5',d.engine)+button('belt',(d.belt?'已系安全带':'系安全带')+'　8',d.belt)+button('manual',(d.manual?'手动 ':'自动 ')+shift+'　7',d.manual)+
       button('down','降挡　[',false,!d.manual)+button('up','升挡　]',false,!d.manual)+button('retarder','缓速器 '+d.retarder+'　6',d.retarder>0)+
       button('front',(c?'前门':'左门')+'　K',d.frontOpen)+button('middle',(c?'中门':'右门')+'　L',d.middleOpen)+'</div>'+
       '<p>踩住刹车 S 再按 F 挂 D，R 倒车，P 驻车。M 打开地图，V 切换视角。</p>'+
       '<div class="rigTrim">'+trim('eyeHeight','座高',.1)+trim('mirrorX','镜面横向',.21)+trim('mirrorY','镜面俯仰',.18)+button('reset','复位')+'</div></section>'+
      '<section><b>检修与故障演练</b><p>已检查 '+d.checks+' / '+(c?6:10)+' 处 · 停稳并熄火后可选择故障，在站场检修或呼叫道路救援。</p><div>'+
       button('walk','下车检查　Y')+button('tyre','轮胎失压')+button('air','气路漏气')+button('engineFault','启动故障')+button('repair','维修 / 救援',!!d.fault)+'</div></section>'+
       '<footer><span>'+workHint(d)+'</span>'+button('handback','交车回原车　J')+'</footer>'
    panel.dataset.type=d.heavy
  }
  function close(){
    if(!panel.open)return
    panel.close()
    layout.persist()
    freeze(false)
  }
  panel.oninput=e=>{
    if(e.target.dataset.trim)layout.session.bus[e.target.dataset.trim]=+e.target.value
  }
  panel.onclick=e=>{
    const cmd=e.target.closest('[data-job]')?.dataset.job
    if(!cmd)return
    if(cmd==='reset'){
      Object.assign(layout.session.bus,{eyeHeight:0,mirrorX:0,mirrorY:0})
      show();return
    }
    if(['6','12','24','45','produce','steel','cases','via'].includes(cmd)){
      coachButton(cmd);show();return
    }
    close()
    if(cmd==='walk')dismount()
    else if(cmd==='handback')coachChange()
    else if(cmd==='front'||cmd==='middle')coachDoor(cmd)
    else if(cmd!=='close')coachButton(cmd)
  }
  panel.oncancel=e=>{e.preventDefault();close()}
  panel.onkeydown=e=>{
    e.stopPropagation()
    if(e.key.toLowerCase()==='u'){e.preventDefault();close()}
  }
  return {get active(){return panel.open},close,open(l){
    if(!l?.session.bus?.heavy||panel.open)return
    layout=l
    freeze(true);show();panel.showModal();panel.scrollTop=0
  }}
}
