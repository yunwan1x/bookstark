"""Bundle road designer and test captures into one offline page."""
from pathlib import Path
from base64 import b64encode
from json import dumps

root = Path(__file__).parent
shots = [
    ('junction-directional','方向灯','路牌、地面箭头和方向灯共用同一组出口。亮起的方向箭头与本方向车辆灯同步。'),
    ('junction-horizontal','横排灯','车辆信号和倒计时放在横臂上，部分路口另配自行车灯。'),
    ('junction-vertical','竖排灯','竖排信号灯上方悬挂指路牌，停车线与人行横道留出距离。'),
    ('avenue-taxiFeicui','沿街铺装','道路两侧按空间选择花带、骑行涂装和步行铺装。'),
    ('avenue-mall','蓝色骑行道','同一条街保持连续涂装，既有车位和通道会影响两侧铺装宽度。'),
    ('ramp','高架入口','桥面路网按高度衔接，入口标志、边线、虚线和护栏跟随匝道坡度。'),
    ('ry-stop','华地润园','三个车行入口接入内部路网。到 3 栋北面停车后，下车可以继续步行入楼。'),
    ('venue-cinema','场馆示例','从地点地图的场馆分类选择目标。标注“模拟”的场馆属于游戏内生成的地点。'),
]
rows = [[title,desc,'data:image/jpeg;base64,'+b64encode((root/f'desktop-{name}.jpg').read_bytes()).decode()] for name,title,desc in shots]
part = '''<section style="margin-top:40px"><header><b>游戏实机画面</b><span>Chromium · 桌面端</span></header>
<div id="tabs" style="display:flex;gap:6px;flex-wrap:wrap;margin:16px 0"></div>
<img id="photo" style="width:100%;border-radius:10px;display:block"><p id="story" style="margin:10px 0"></p>
<h2>街道怎么变化</h2><p>灯头、灯杆和铺装按道路选取，树种和灌木再按街区搭配。路口根据可通方向选择牌面。红灯时自动驾驶保留路线，手动驾驶由玩家控制。</p>
<h2>实景参考</h2><p>本版参考了<a href="https://finance.sina.com.cn/jjxw/2026-04-29/doc-inhwczph6725703.shtml">明珠广场附近金寨路高架岔口的标牌</a>和<a href="https://www.ahcaw.gov.cn/ahcaw/content/2026-04/14/content_9373332.htm">合肥非机动车信号灯</a>，使用程序绘制灯面和标牌。</p>
</section><script>
const shots=IMAGES, tabs=document.querySelector('#tabs');
function pick(i){
 const [title,desc,src]=shots[i],img=document.querySelector('#photo');
 img.src=src;img.alt=title;
 document.querySelector('#story').textContent=desc;
 [...tabs.children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
}
shots.forEach(([title],i)=>{const b=document.createElement('button');b.textContent=title;b.onclick=()=>pick(i);tabs.append(b)});pick(0);
</script>'''.replace('IMAGES',dumps(rows,ensure_ascii=False))
page = (root/'street-design.html').read_text().replace("document.querySelectorAll('button')","document.querySelectorAll('nav button')").replace('</main>',part+'</main>')
(root/'street-report.html').write_text(page)
