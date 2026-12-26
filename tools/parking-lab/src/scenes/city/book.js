import {walkGuide} from '../../walk/guide.js'
import {graphic} from './coach-card.js'
import {points,groups,scoreTrip} from './coach.js'
import {list,pairs,stages,byKey,LEN} from './route.js'
import {signCount,plates} from './signs.js'
import {roadicon} from './icons.js'
import {trace,colors} from './map.js'
export const mm=v=>String(Math.floor(v)).padStart(2,'0')
export const duration=t=>mm(t/60)+'′'+mm(t%60)+'″'
// A fixed encounter time keeps the exercise stable if the driver
// pauses, replays or spends several minutes studying the route.
export const busTime=q=>q.peak?'17:35':'16:35'
const short=x=>x.toFixed(2)+' km'
const books=['入口限制','临时停靠','支路让行','道路与动作','速度范围','行人活动','路侧加宽','窄桥优先权','路口前的双线','路缘禁停线','分流与防堵','变向与潮汐','减速提醒','虚线在哪边','公交停靠与行驶','车距与横道']
export const categories=['全部类型','易混对照','禁令','指示','警告','指路与提示','地面标线','已经过']
const summary=signCount+' 种标志 · '+(list.length-signCount)+' 项标线'
const normal=t=>t.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const aliases={
 S31:'禁停 禁止停车',S32:'禁止长时间停车',S48:'只准直行',S62:'单行道',S38:'最高限制速度',S60:'最低限制速度',
 M2:'禁停 禁止停车',M3:'禁止长时间停车',M5:'黄网格 黄色网格线',M13:'公交专用道',M15:'斑马线',M29:'左转待转区',
 M6:'锯齿线',M7:'双黄虚线',M22:'菱形标记',S64:'斑马线',S187:'轨道交通',S186:'充电桩'
}
const keywords=list.map(it=>normal([it.name,aliases[it.key]||'',it.note,stages[it.stage].road,it.s+'m'].join('|')))
export function guideSections(q,{type=categories[0],road=-1,term=''}={}){
 const query=normal(term)
 const matches=it=>(road<0||it.stage===road)&&keywords[it.i].includes(query)
 if(type==='易混对照')return pairs.map((keys,i)=>({title:mm(i+1)+'　'+books[i],items:keys.map(k=>byKey[k])}))
  .filter(group=>group.items.some(matches))
 return stages.map(st=>{
  const items=list.filter(it=>it.stage===st.i&&matches(it)&&(
   type===categories[0]||(type==='已经过'?it.i<q.visited:type===(it.sign?plates[it.key].type:'地面标线'))
  ))
  return {title:mm(st.i+1)+'　'+st.road,items}
 }).filter(group=>group.items.length)
}
function entry(it,q,art){
 const seen=q.visited>it.i
 const note=it.key==='M29'&&!q.leftOnly?'本趟可变车道放行直行，待转区不启用。可在左转模式下对照观察。':it.note
 const picture=it.sign?'<img class="'+it.key+'" alt="'+it.name+'" src="'+art[it.key]+'">':roadicon(it.id)
 return '<div class="entry" data-entry="'+it.key+'"><figure>'+picture+'</figure><h4>'+it.name+'</h4>'+
  '<small class="'+(seen?'ok':'')+'">'+(seen?'✓ ':'')+it.s+' m · '+stages[it.stage].road+'</small><p>'+note+'</p>'+
  (seen&&(!q.exam||q.finish)?'<button class="mini" data-marker="'+it.key+'">回到前方重练</button>':'')+'</div>'
}
export function guideResults(q,art,options={}){
 const groups=guideSections(q,options)
 if(!groups.length)return '<p class="notice">没有符合条件的项目。</p><button data-page="guide">查看全部</button>'
 const total=groups.reduce((sum,g)=>sum+g.items.length,0)
 return '<p class="notice">'+(options.type==='易混对照'?groups.length+' 组 · 保留成对图例':total===list.length?summary:'找到 '+total+' 项')+
  (q.visited?(q.exam&&!q.finish?'　考核结束后可重练':'　✓ 已经过，可回到前方重练'):'　里程从起点算起')+'</p>'+
  groups.map(({title,items})=>'<h3>'+title+'<small>'+items.length+' 项</small></h3><div class="pair">'+items.map(it=>entry(it,q,art)).join('')+'</div>').join('')
}
function guide(q,art,road){
 const option=(name,value,selected)=>'<option value="'+value+'"'+(selected?' selected':'')+'>'+name+'</option>'
 return '<div class="cityIndex"><input id="citySearch" aria-label="搜索图鉴" placeholder="搜标志、标线或路名" type="search" autocomplete="off">'+
  '<select id="cityType" aria-label="图鉴类型">'+categories.map(t=>option(t,t)).join('')+'</select>'+
  '<select id="cityRoad" aria-label="所在路段">'+option('全部路段',-1)+stages.map(st=>option(st.road,st.i,road===st.i)).join('')+'</select></div>'+
  '<div id="cityResults">'+guideResults(q,art,{road})+'</div>'+sources()
}
export function routeBook(tab,q,art,mode,road=-1){
 const isHome=mode==='intro'
 const count=Math.round(q.s/LEN*100)
 if(tab==='trip'){
  const map=trace(700,570),here=map.p(q.s)
  let needle=mode==='intro'?'':'<g transform="translate('+here[0]+' '+here[1]+')"><circle r="20" fill="#ffffff" opacity=".35"/><circle r="12" fill="#ffffff" stroke="#0a2830" stroke-width="2"/><circle r="7" fill="#2481e5"/></g>'
  let image=map.html.replace('</svg>',needle+'</svg>')
  let rows=stages.map((st,i)=>{
   const bits=list.filter(it=>it.stage===i),passed=bits.filter(it=>it.i<q.visited).length
   return '<div class="row" style="--road:'+colors[i]+'"><h4><span style="color:var(--road)">'+mm(i+1)+'</span> '+st.name+'<small>'+short(st.start/1000)+'　'+(isHome?bits.length+' 项':passed+' / '+bits.length)+'</small></h4><p>'+st.hint+'</p><button class="mini" data-road="'+i+'">'+st.road+' · 查看图鉴 ›</button></div>'
  }).join('')
  return '<div class="meta"><b>'+(isHome?'6.4 公里 · 一路开到底':short(q.s/1000)+' · '+count+'%')+'</b><span>榆林巷　→　滨河街东门</span></div>'+
  '<div class="atlas"><div class="mapPane">'+image+'<p><b>'+summary+'</b></p><p>到达公交专用道的设定时间为 '+busTime(q)+'。'+(isHome?'途经 6 段道路，中途不切关。':q.exam&&!q.finish?'蓝点是你的位置。考核结束后可复盘、重练。':'蓝点是你的位置。点图鉴里已经过的项目可以回到前面重练。')+'</p></div><div>'+rows+'</div></div>'
 }
 if(tab==='guide')return guide(q,art,road)
 if(tab==='recap')return recap(q)
 return '<p class="notice">从榆林巷出发，到滨河街东门临停接人。路线经过六个街区，沿途不弹题。点击上方路名，随时查看进度和复盘。</p>'+
  '<h3>训练与考核</h3><p>训练会提前提醒，在关键位置反馈操作。考核只提示失误，全程自己控制油门和刹车，结束后可以回退重练。在「更多」或路书顶部可单独开关教练语音。</p>'+
  '<p>'+scoreRule+' 这是游戏训练分，仅评价能从驾驶操作中判断的项目。示范与中途接管示范的行程不计总分。</p>'+
  '<h3>循迹</h3><p><kbd>W / ↑</kbd> 加速，松开滑行。<kbd>S / ↓</kbd> 制动。<kbd>A / D</kbd> 或左右方向键申请变道。观察后方来车，在允许变道处打灯并线。遇到来车，可提前向右驶入错车道。到东门乘客旁停稳约一秒。</p>'+
  '<h3>手动和示范</h3><p><kbd>M</kbd> 切换模式。手动时自己转动方向盘，或按住 <kbd>A / D</kbd> 转向。触屏用左侧方向键和右侧踏板。按住 <kbd>Z</kbd> 鸣笛，海豹 DM-i 也可按住方向盘中央。示范可调倍速，操作方向键或踏板即接管，拖动方向盘进入手动。</p>'+
  '<h3>观察和重练</h3><p><kbd>V</kbd> 切换驾驶位、跟车和俯瞰视角。<kbd>J / K / L</kbd> 看镜，<kbd>0</kbd> 回正。<kbd>R</kbd> 回退八秒，<kbd>空格</kbd> 暂停。<kbd>B</kbd> 打开路书，选择已遇到的标志、标线或判断点重练。</p>'+
  walkGuide(true)+
  '<h3>辅助范围</h3><p>路线固定，冲突点设有辅助制动。偏离道路或错过必经车道时，系统会介入并记录。虚构道路上部分标牌有放大，速度和反馈仅用于本次训练，不能作为执法依据。</p>'+sources()
}
const scoreRule='从 100 分起算，辅助制动每次减 '+points.brake+' 分，违反标志标线减 '+points.rule+' 分，预判与操控失误减 '+points.skill+' 分，最低 0 分。连续触发同一处错误只扣一次。'
function recap(q){
 const mistakes=q.events.filter(e=>!e.ok&&!e.auto)
 const clear=q.events.filter(e=>e.ok||e.auto)
 const {losses,score,demo}=scoreTrip(q)
 const meta='<div class="meta"><b>已遇到 '+q.visited+' / '+list.length+' 项</b><span>辅助制动 '+q.protect+' 次　·　建议复练 '+q.notices+' 处</span></div>'
 if(q.exam&&!q.finish)return meta+'<p class="notice">考核进行中。到东门接人后查看成绩、失误原因和复练位置。</p>'
 let result=''
 if(demo)result+='<p class="notice">示范驾驶 '+short(q.autoM/1000)+'。本趟包含示范，不计个人总分。</p>'
 else if(q.finish){
   const title=q.exam?'考核成绩':q.rehearsal?'复练成绩':'训练成绩'
   const costs=Object.entries(groups).map(([key,name])=>'<div><span>'+name+'</span><b>'+(losses[key]?'−'+losses[key]:'0')+'</b></div>').join('')
   result+='<section class="cityScore" aria-label="'+title+'"><div class="scoreTotal"><span>'+title+'</span><strong>'+score+'</strong> / 100</div>'+costs+'</section>'
 }
 result+=meta
 if(!q.events.length)return result+'<p class="notice">开到第一个需要判断的地方，这里会记录操作和当时的速度。沿途不弹题。</p>'
 if(!demo&&q.finish)result+='<details><summary>查看计分规则</summary><p>'+scoreRule+' 本次分数只用于模拟练习。</p></details>'
 function entry(e){
   const action=e.action==='brake'?'辅助制动':e.action==='block'?'操作已阻止':e.action==='steer'?'循迹介入':''
   const label=e.auto?'示范 · ':action?action+' · ':''
   const points=e.cost&&!demo?'<b class="deduction">−'+e.cost+' 分</b>':''
   const learn=e.sign?'<details class="cityLearn"><summary>查看图例</summary><div>'+graphic(e.sign,e.limit)+
     '<p>'+(e.limit?'事发路段限速 '+e.limit+' km/h。请在限速变化前平稳调整车速。':byKey[e.sign].name+' · '+byKey[e.sign].note)+'</p></div></details>':''
   return '<div class="row"><h4><span class="'+(e.ok?'ok':'bad')+'">'+(e.ok?'✓':'！')+'</span>'+e.title+points+'<small>'+label+short(e.s/1000)+' · '+Math.round(e.speed)+' km/h</small></h4><p>'+e.reason+'</p><button class="mini" data-replay="'+e.t+'">回到这里之前重练</button>'+learn+'</div>'
 }
 return result+(mistakes.length?'<h3>值得重练</h3>'+mistakes.map(entry).join(''):'')+(clear.length?'<h3>沿途记录</h3>'+clear.map(entry).join(''):'')+'<p class="subway">遇到的条目按沿途位置统计。复盘仅依据车速、车道、时机和辅助介入记录，无法判断是否读懂每块牌或查看后视镜。</p>'
}
function sources(){
 return '<h3>图样与参考</h3><div class="sources">'+[
  ['北京交管局 · 标志图例','https://jtgl.beijing.gov.cn/jgj/lszt/659722/10860935/index.html'],
  ['道路交通标志标准','https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=15B1FC09EE1AE92F1A9EC97BA3C9E451'],
  ['合肥 · 路口分向信号','https://www.thepaper.cn/newsDetail_forward_34328268'],
  ['合肥 · 可变车道','https://m.thepaper.cn/newsDetail_forward_9266700'],
  ['道路交通标线标准','https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A9BE85F3DDD0EC531B98C84B3312E240'],
  ['标线颜色调整','https://www.samr.gov.cn/xw/sj/art/2025/art_4d9cbb4359e547d59122b95352d5fd47.html'],
  ['道路交通安全法实施条例','https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_92d27a3736be4585af2357930349374c.html']
 ].map(([t,u])=>'<a target="_blank" rel="noopener noreferrer" href="'+u+'">'+t+'</a>').join('')+'</div><small>交通标志参考交管部门图例，数字限速牌和路面标线按场景绘制。图例仅作辨识参考，实际道路请以现场指示为准。3D 渲染使用 Three.js。</small>'
}
