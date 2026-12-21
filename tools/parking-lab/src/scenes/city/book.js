import {list,pairs,stages,byKey,LEN,sector,clamp} from './route.js'
import {roadicon} from './icons.js'
import {trace,colors} from './map.js'
export const mm=v=>String(Math.floor(v)).padStart(2,'0')
export const duration=t=>mm(t/60)+'′'+mm(t%60)+'″'
// A fixed encounter time keeps the exercise stable if the driver
// pauses, replays or spends several minutes studying the route.
export const busTime=q=>q.peak?'17:35':'16:35'
const short=x=>x.toFixed(2)+' km'
const books=['入口限制','临时停靠','支路让行','道路与动作','速度范围','行人活动','路侧加宽','窄桥优先权','路口前的双线','路缘禁停线','分流与防堵','变向与潮汐','减速提醒','虚线在哪边','公交停靠与行驶','车距与横道']
export function routeBook(tab,q,art,mode){
 const isHome=mode==='intro',demo=q.autoM>10.2
 const count=Math.round(q.s/LEN*100)
 if(tab==='trip'){
  const map=trace(700,570),here=map.p(q.s)
  let needle=mode==='intro'?'':'<g transform="translate('+here[0]+' '+here[1]+')"><circle r="20" fill="#ffffff" opacity=".35"/><circle r="12" fill="#ffffff" stroke="#0a2830" stroke-width="2"/><circle r="7" fill="#2481e5"/></g>'
  let image=map.html.replace('</svg>',needle+'</svg>')
  let rows=stages.map((st,i)=>{
   const bits=list.filter(it=>it.stage===i),passed=bits.filter(it=>it.i<q.visited).length
   return '<div class="row" style="--road:'+colors[i]+'"><h4><span style="color:var(--road)">'+mm(i+1)+'</span> '+st.name+'<small>'+short(st.start/1000)+'　'+(isHome?bits.length+' 项':passed+' / '+bits.length)+'</small></h4><p>'+bits.map(it=>it.i<q.visited?'<span style="color:var(--road)">'+it.name+'</span>':it.name).join(' · ')+'</p></div>'
  }).join('')
  return '<div class="meta"><b>'+(isHome?'6.4 公里 · 一路开到底':short(q.s/1000)+' · '+count+'%')+'</b><span>榆林巷　→　滨河街东门</span></div>'+
  '<div class="atlas"><div class="mapPane">'+image+'<p>本趟到达公交专用道的设定时间为 '+busTime(q)+'。'+(isHome?'途经 6 段道路，中途不切关。':'蓝点是你的位置。点图鉴里已经过的项目可以回到前面重练。')+'</p></div><div>'+rows+'</div></div>'
 }
 if(tab==='guide')return '<p class="notice">按易混项成对排列。里程指本次去东门的路线位置，浅绿色表示已经过。</p>'+pairs.map(([x,y],i)=>{
  const entry=k=>{
   const it=byKey[k]
   const picture=it.sign?'<img class="'+k+'" alt="'+it.name+'" src="'+art[k]+'">':roadicon(it.id)
   return '<div class="entry"><figure>'+picture+'</figure><h4>'+it.name+'</h4><small class="'+(q.visited>it.i?'ok':'')+'">'+short(it.s/1000)+'　'+stages[it.stage].road+'</small><p>'+it.note+'</p>'+(q.visited>it.i?'<button class="mini" data-marker="'+it.key+'">回到前方重练</button>':'')+'</div>'
  }
  return '<h3>'+mm(i+1)+'　'+books[i]+'</h3><div class="pair">'+entry(x)+entry(y)+'</div>'
 }).join('')+sources()
 if(tab==='recap'){
  const mistakes=q.events.filter(e=>!e.ok),clear=q.events.filter(e=>e.ok)
  let result='<div class="meta"><b>已遇到 '+q.visited+' / 32 项</b><span>辅助制动 '+q.protect+' 次　·　建议复练 '+q.notices+' 处</span></div>'
  if(demo)result+='<p class="notice">示范驾驶 '+short(q.autoM/1000)+'。标记为示范的记录供观察，不计为个人成绩。</p>'
  else if(!q.events.length)return result+'<p class="notice">开到第一个需要判断的地方，这里就会记录操作和当时的速度。沿途没有弹题。</p>'
  const box=e=>'<div class="row"><h4><span class="'+(e.ok?'ok':'bad')+'">'+(e.ok?'✓':'！')+'</span>'+e.title+'<small>'+(e.auto?'示范 · ':'')+short(e.s/1000)+' · '+Math.round(e.speed)+' km/h</small></h4><p>'+e.reason+'</p><button class="mini" data-replay="'+e.t+'">回到这里之前重练</button></div>'
  return result+(mistakes.length?'<h3>值得重练</h3>'+mistakes.map(box).join(''):'')+(clear.length?'<h3>沿途记录</h3>'+clear.map(box).join(''):'')+'<p class="subway">仅根据车速、车道、时机和辅助介入记录。模拟器无法判断你是否真的看了后视镜或读懂了每一块牌。</p>'
 }
 return '<p class="notice">从榆林巷出发，到滨河街东门临停接人。路线经过六个街区，沿途不弹题。点击上方路名，随时查看进度和复盘。</p>'+
  '<h3>循迹</h3><p><kbd>W / ↑</kbd> 加速，松开滑行。<kbd>S / ↓</kbd> 制动。<kbd>A / D</kbd> 或左右方向键申请变道。观察后方来车，在允许变道处打灯并线。遇到来车，可提前向右驶入错车道。到东门乘客旁停稳约一秒。</p>'+
  '<h3>手动和示范</h3><p><kbd>M</kbd> 切换模式。手动时自己转动方向盘，或按住 <kbd>A / D</kbd> 转向。触屏用左侧方向键和右侧踏板。示范可调倍速，操作方向键或踏板即接管，拖动方向盘进入手动。</p>'+
  '<h3>观察和重练</h3><p><kbd>V</kbd> 切换驾驶位、跟车和俯瞰视角。<kbd>J / K / L</kbd> 看镜，<kbd>0</kbd> 回正。<kbd>R</kbd> 回退八秒，<kbd>空格</kbd> 暂停。<kbd>B</kbd> 打开路书，选择已遇到的标志、标线或判断点重练。</p>'+
  '<h3>辅助范围</h3><p>路线固定，冲突点设有辅助制动。偏离道路或错过必经车道时，系统会介入并记录。虚构道路上部分标牌有放大，速度和反馈仅用于本次训练，不能作为执法依据。</p>'+sources()
}
function sources(){
 return '<h3>图样与参考</h3><div class="sources">'+[
  ['北京交管局 · 标志图例','https://jtgl.beijing.gov.cn/jgj/lszt/659722/10860935/index.html'],
  ['道路交通标线标准','https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A9BE85F3DDD0EC531B98C84B3312E240'],
  ['标线颜色调整','https://www.samr.gov.cn/xw/sj/art/2025/art_4d9cbb4359e547d59122b95352d5fd47.html'],
  ['道路交通安全法实施条例','https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_92d27a3736be4585af2357930349374c.html']
 ].map(([t,u])=>'<a target="_blank" rel="noopener noreferrer" href="'+u+'">'+t+'</a>').join('')+'</div><small>交通标志参考交管部门图例，数字限速牌和路面标线按场景绘制。图例仅作辨识参考，实际道路请以现场指示为准。3D 渲染使用 Three.js。</small>'
}
