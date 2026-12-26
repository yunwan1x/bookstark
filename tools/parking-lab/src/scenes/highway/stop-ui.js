import {nextStop} from './highway-stops.js'

export const stopPanel=`
  <section id="hwFacilities" class="hwPanel" aria-label="沿途设施练习" hidden>
    <div class="hwStopTitle">沿途设施<small>选择练习起点</small></div>
    <div class="hwDestination"><b>云栖服务区</b><small>停入检查位，步行绕车</small>
      <button id="hwToService">从入口驶入</button><button id="hwAtService">已停好车</button>
    </div>
    <div class="hwDestination"><b>青岚收费站</b><small>减速过杆或停车缴费</small>
      <button id="hwToEtc">ETC 专用</button><button id="hwToToll">人工车道</button>
    </div>
    <div class="hwDestination"><b>应急停车带</b><small>故障演练 · 放置三角警示牌</small>
      <button id="hwToEmergency">从入口驶入</button><button id="hwAtEmergency">已靠边停车</button>
    </div>
    <p>选择后从该路段重新开始。按方向键或踩踏板可接管车辆。</p>
  </section>
  <div id="hwStopCard" class="hwPod" hidden>
    <div><span><strong></strong><button id="hwOverview" title="切换设施全景，拖动环视 (O)" hidden>全景</button></span><small></small></div>
    <button id="hwStopAction" title="执行提示操作 (T)"></button>
    <button id="hwLeave" title="自动驶出并汇入主线">驶出</button>
  </div>`

const m=value=>Math.ceil(Math.max(0,value)/10)*10+' m'
// Everything in the card is derived from the same physical pose as the
// road, including manual approaches. Never show the kiosk button from ETC.
export function directions(sim,state){
  const {ego:e,stops:t}=sim,p=t.place,d=t.distance
  const next=t.selected||nextStop(e.s),left=next.s-e.s
  if(t.warning&&!t.atBarrier)return [p.name,t.warning,'重练','reset']
  if(p&&(t.active||t.inSpur||p===t.selected)){
    if(d>100)return [p.name,'出口 · 注意左侧来车']
    if(p.toll){
      if(t.finished)return ['已通过收费站','直行驶出，准备汇入主线']
      if(t.channel>0&&d>=-10&&d<=1){
        if(t.paid)return ['模拟缴费成功',t.gates[t.channel]<.91?'正在抬杆':'绿灯放行']
        if(e.v<.036)return ['人工车道','已停稳 · 练习不扣费','模拟缴费','pay']
        return ['人工车道','在收费窗旁停稳']
      }
      if(t.channel===0&&d>=-26){
        if(t.read)return ['ETC 识别成功',t.gates[0]<.91?'正在抬杆':'绿灯放行']
        return ['ETC 专用','减速至 20 km/h 以内']
      }
      const label=t.ticket?'0'+(5+t.lane)+' 人工 · 停车缴费':'05 ETC · 减速通行'
      if(sim.mode!=='auto'&&t.channel<0)return [p.name,'05 ETC · 06 / 07 人工']
      return [p.name,label+'  '+m(-d)]
    }
    if(t.canWalk()){
      if(p.refuge&&!state.hazards)return [p.name,'故障演练 · 先开双闪','开启双闪','flash']
      return [p.name,p.refuge?'双闪已开 · 从右侧撤离':'已停稳 · 可绕车查看',p.refuge?'下车演练':'下车检查','walk',true]
    }
    if(d< -5)return [p.name,(p.refuge?'紧急停靠':'前方检查车位')+'  '+m(-d)]
    if(!t.departing&&e.v<.1)return [p.name,'请对正黄色停车框','重新停靠','park']
    return [p.name,t.departing?'驶离停车区':'减速对正停车框']
  }
  if(left>976||left<280)return
  if(t.selected)return [next.name,'正在驶向右侧入口  '+m(left-304)]
  if(sim.mode!=='auto')return [next.name,'右侧入口  '+m(left-304)]
  if(!t.available(next))return [next.name,'已过变道点，可从入口重练','重练','retry']
  return [next.name,'右侧入口  '+m(left-304),next.refuge?'故障演练':'驶入','select']
}
export function bindStops({$,read,state,restart,beginWalk,control,choose,close,refresh,notify}){
  const card=$('#hwStopCard'),primary=$('#hwStopAction'),leave=$('#hwLeave')
  for(const [label,id] of [['Service','service'],['Toll','toll'],['Etc','etc'],['Emergency','emergency']]){
    $('#hwTo'+label).onclick=()=>restart(id,false)
    if(label==='Service'||label==='Emergency')$('#hwAt'+label).onclick=()=>restart(id,true)
  }
  leave.onclick=()=>{
    const t=read().stops
    if(!t.canWalk())return
    if(t.place.refuge&&state.hazards)control('signal',3)
    t.depart()
    choose('auto')
    refresh()
  }
  function perform(){
    const sim=read(),t=sim.stops,action=directions(sim,state)?.[3]
    if(!action)return
    close()
    if(action==='walk')return beginWalk(primary)
    if(action==='select'){
      const next=nextStop(sim.ego.s)
      if(!t.request(next))notify('距离过近，请从「沿途」选择练习起点')
      else if(next.refuge&&!state.hazards)control('signal',3)
    }else if(action==='retry')restart(nextStop(sim.ego.s).kind,false)
    else if(action==='flash')control('signal',3)
    else if(action==='pay')t.pay()
    else restart(t.place.toll&&!t.ticket?'etc':t.place.kind,action==='park')
    refresh()
  }
  primary.onclick=perform
  const text=(el,s)=>{if(el.textContent!==s)el.textContent=s}
  return {draw(){
    const msg=directions(read(),state)
    card.hidden=!msg
    if(!msg)return
    const [name,hint,label,action,canLeave]=msg
    text(card.querySelector('strong'),name);text(card.querySelector('small'),hint)
    primary.hidden=!action;leave.hidden=!canLeave
    if(label)text(primary,label)
  },perform}
}
