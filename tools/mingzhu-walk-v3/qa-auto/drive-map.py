import json,base64,math
from pathlib import Path
d=json.loads(Path('/tmp/mz3103/plans.json').read_text())
for r in d['result']:
 dist=math.hypot(d['x']-r[2],d['z']-r[3])
 if r[4]!=None and dist<=48 and r[4]>max(6,dist*.82):
  r[4:]=[0,round(dist),'近距离接近',[[round(d['x']),round(d['z'])],[round(r[2]),round(r[3])]]]
s="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>明珠散步 · 正大广场自驾查询</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1240px;padding:clamp(12px,3vw,38px);background:#0f1b22;color:#f3f3e9;font:15px/1.55 system-ui}small,footer{color:#aac1c5}h1{font-size:clamp(23px,3.4vw,36px);margin:5px 0 16px}main{display:grid;grid-template-columns:1.45fr 1fr;gap:22px}canvas{width:100%;display:block;border-radius:14px;background:#213c42}button,input,select{font:inherit;color:inherit;border:1px solid #40555c;background:#1c3139;border-radius:9px;padding:9px;cursor:pointer}button:hover,button.active{background:#285054;border-color:#56e3be}input{width:100%;cursor:text}nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}nav button{padding:5px 10px}header{display:flex;gap:8px}#list{overflow:auto;max-height:540px;margin-top:8px}#list button{display:flex;width:100%;justify-content:space-between;text-align:left;gap:8px;margin-bottom:4px}b{color:#72e7c1;font-weight:600;white-space:nowrap}#count{display:block;margin-top:10px}#summary{padding:12px 0;font-size:16px}footer{padding:14px 0;border-top:1px solid #43555a;margin-top:14px;font-size:13px}a{color:#7ee5cd} @media(max-width:760px){main{display:block}canvas{max-height:39vh;object-fit:contain}#list{max-height:42vh}nav button{font-size:13px}#summary{font-size:14px}}
</style>
<small>明珠散步　/　合肥开放街区　/　3.103.0</small>
<h1>从正大广场出发，车能开到哪里？</h1>
<nav id="quick"></nav><main><section><canvas width="1050" height="880" id="map"></canvas><div id="summary"></div><small>绿色为规划车程，黄色为停车点到目标的直线间距。虚线不代表步行路线。</small></section><aside><header><input id="q" placeholder="搜索街道、小区、车站或景点" type="search"><select id="filter"><option value="all">全部</option><option value="near">距目标 30 米内</option><option value="far">超过 30 米</option><option value="none">未规划出车道</option></select></header><small id="count"></small><div id="list"></div></aside></main>
<footer>从正大广场上车点计算，使用发布版汽车路网、单行方向和活动边界。合计 1,787 个游戏标记，包含同一场所的不同入口和互动点。规划结果未逐条实驾，临时车流和障碍可能影响通行。未规划出路线时，可搜索相邻大门或公交站。<br>底图含经处理的 Copernicus Sentinel-2 影像（2025 年 10 月）。路网数据 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap 贡献者</a>，ODbL 1.0。仅供游戏参考。</footer>
<script>
const {x,z,result}=DATA,el=id=>document.getElementById(id),c=el('map').getContext('2d'),im=new Image();
let choice;
function draw(){
 if(!choice||!im.naturalWidth)return;
 const [id,name,X,Z,gap,dist,road,line]=choice,p=line||[],pts=[[x,z],[X,Z],...p],xs=pts.map(t=>t[0]),zs=pts.map(t=>t[1]),a=Math.min(...xs),b=Math.max(...xs),u=Math.min(...zs),v=Math.max(...zs),s=Math.min(790/Math.max(b-a,600),660/Math.max(v-u,500)),px=t=>525+s*(t-(a+b)/2),py=t=>440+s*(t-(v+u)/2);
 c.drawImage(im,px(-14002.63),py(-18837.09),30000*s,30000*s);c.fillStyle='#091b2270';c.fillRect(0,0,1050,880);
 function path(ps,color,w){c.strokeStyle=color;c.lineJoin='round';c.lineWidth=w;c.beginPath();for(const [i,j] of ps)c.lineTo(px(i),py(j));c.stroke()}
 if(line){path(p,'#112731',14);path(p,'#46e9b3',7);c.setLineDash([7,4]);path([p.at(-1),[X,Z]],'#ffd278',6);c.setLineDash([])}
 function dot(i,j,text,color,off){const h=px(i),k=py(j);c.beginPath();c.arc(h,k,10,0,7);c.fillStyle=color;c.fill();c.font='bold 25px system-ui';const w=c.measureText(text).width+32,t=Math.max(12,Math.min(h-w/2,1038-w));c.fillStyle='#0a1d25ed';c.fillRect(t,k+off,w,47);c.fillStyle=color;c.fillText(text,t+16,k+off+33)}
 dot(x,z,'正大广场','#67e7c0',Z>z?-67:20);dot(X,Z,name.slice(0,25),'#ffda86',Z>z?20:-67);
}
function show(){
 const q=el('q').value.trim(),f=el('filter').value,rows=result.filter(r=>r[1].includes(q)&&(f==='all'||(r[4]===null?'none':r[4]<=30?'near':'far')===f));
 const list=el('list');list.replaceChildren();el('count').textContent=rows.length+' 个匹配标记 · '+rows.filter(r=>r[4]!=null).length+' 个可规划至附近';
 for(const r of rows){
  const button=document.createElement('button'),tag=document.createElement('b');
  button.append(r[1],tag);tag.textContent=r[4]==null?'未连通':r[4]===0?'规划到点':'余 '+r[4]+' 米';if(r[4]==null||r[4]>30)tag.style.color='#ffd278';
  button.onclick=()=>{list.querySelector('.active')?.classList.remove('active');button.classList.add('active');choice=r;el('summary').textContent=r[1]+'　'+(r[4]==null?'没有规划到附近的连通车道':('车程约 '+(r[5]/1000).toFixed(2)+' 公里，距目标约 '+r[4]+' 米'));draw()};list.append(button);
 }
 list.scrollTop=0;if(rows.length)list.firstChild.click();else{choice=null;c.clearRect(0,0,1050,880);el('summary').textContent='没有匹配标记，试试更短的地名。'}
}
for(const word of ['望江西路','华地润园','合肥南站','候机大厅','大蜀山','淮河路','全部地点']){const b=document.createElement('button');b.textContent=word;b.onclick=()=>{el('q').value=word==='全部地点'?'':word;el('filter').value='all';show()};el('quick').append(b)}
el('q').oninput=el('filter').onchange=show;im.onload=draw;im.src='data:image/webp;base64,IMAGE';el('quick').firstChild.click()
</script></html>"""
Path('qa-auto/drive-map.html').write_text(s.replace('DATA',json.dumps(d,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')).replace('IMAGE',base64.b64encode(Path('src/assets/hefei-sentinel.webp').read_bytes()).decode()))
