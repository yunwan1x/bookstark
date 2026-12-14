"""Assemble a standalone review from the original WebGL captures, without editing images."""
from pathlib import Path
from base64 import b64encode
import json
folder=Path(__file__).resolve().parents[1]/'qa-cover'
locations=[
 ('林地','桃园路附近','grove-0','grove-base','同一机位查看新林地。远处的建筑与道路沿用原场景。'),
 ('农田','龙川路附近','farm-0','farm-base','同一机位查看田垄与作物。田垄由程序沿连通地块排列。'),
 ('林下','林下步行视角','grove-1',None,'枝叶、树干和林下草丛按距离加载。'),
 ('近水林','近水地块','lake-0',None,'近水林组合使用水杉、垂柳、枫杨和杨树。'),
 ('丘陵林','起伏较大的地块','hill-0',None,'这里使用麻栎、马尾松、枫香和乌桕。地形高度沿用原场景。'),
 ('城市绿地','城市绿地','urban-0',None,'这一带生成了香樟、悬铃木、黄山栾树、广玉兰和银杏。'),
 ('田边','科学岛路附近','north-0',None,'低处能看到三维作物。拉远后保留同一行向与田埂。'),
 ('低空','林地上方 126 米','../qa-auto/desktop-flight-cover-trees',None,'与第一张图在同一片林地。这里直接使用飞机的俯视镜头。'),
]
def image(k):return 'data:image/jpeg;base64,'+b64encode((folder/(k+'.jpg')).read_bytes()).decode() if k else ''
data=[[a,b,image(c),image(d),e] for a,b,c,d,e in locations]
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>明珠漫步 · 地表实景对照</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f5ee;color:#183529;font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif}main{max-width:1112px;margin:auto;padding:clamp(16px,3vw,36px)}header{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #cdd8ca;padding-bottom:12px;font-size:13px;letter-spacing:.06em;color:#50715e}
h1{font-size:clamp(25px,4vw,38px);margin:17px 0 14px;line-height:1.3}nav{display:flex;gap:7px;margin-bottom:14px;flex-wrap:wrap}button{font:inherit;font-size:14px;border:1px solid #c5d3c7;background:none;color:inherit;border-radius:40px;padding:6px 13px;cursor:pointer}button[aria-pressed=true]{color:white;background:#19523e;border-color:#19523e}
figure{position:relative;margin:0;aspect-ratio:16/9;overflow:hidden;border-radius:12px;background:#15372e;--x:35%}img{width:100%;height:100%;display:block;object-fit:contain}#prev{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--x)) 0 0)}.split{position:absolute;top:0;bottom:0;left:var(--x);width:2px;background:white;box-shadow:0 0 6px #1b282299}.split:after{content:"‹　›";position:absolute;top:50%;transform:translate(-50%,-50%);border-radius:50%;background:white;color:#183526;line-height:42px;width:42px;text-align:center;font-weight:700}
input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize;touch-action:pan-y}figure:focus-within{outline:3px solid #3f9372}figure b{position:absolute;color:white;top:12px;background:#0c221dd9;padding:4px 9px;border-radius:6px;font-size:13px}#before{left:12px}#after{right:12px}p{margin:10px 0 4px}small{color:#526958}footer{font-size:13px;color:#526958;margin-top:15px;border-top:1px solid #cdd8ca;padding-top:10px} [hidden]{display:none!important}
</style><main><header><strong>明珠漫步　/　合肥</strong><span>3.117.0　游戏实景</span></header><h1></h1><nav></nav>
<figure><img id="next" alt=""><img id="prev" alt="未叠加地表的同一机位"><b id="before">原场景</b><b id="after">加入地表</b><div class="split"></div><input type="range" min="0" max="100" value="35" aria-label="原场景所占比例"></figure>
<p></p><small>拖动图片上的分界线，或聚焦图片后按左右方向键比较。</small><footer>本地游戏包实拍。对照图只切换新增地表的可见性。树种、株数和作物外观由游戏模拟，地面照片和卫星图未用于替换实景截图。</footer></main>
<script>
const shots=SHOTS,el=s=>document.querySelector(s),slider=el('input');
const buttons=shots.map(([name],i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>show(i);el('nav').append(b);return b});
slider.oninput=()=>el('figure').style.setProperty('--x',slider.value+'%');
function show(i){
 const [name,title,image,base,caption]=shots[i];
 el('h1').textContent=title;el('#next').src=image;el('#next').alt=title;
 el('#prev').src=base||image;el('p').textContent=caption;
 for(const k of ['#before','#after','#prev','.split','input','small'])el(k).hidden=!base;
 buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 slider.value=35;slider.oninput();
}
show(0)
</script></html>'''
(folder/'compare.html').write_text(html.replace('SHOTS',json.dumps(data,ensure_ascii=False)))
