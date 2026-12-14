// Build a self-contained contact sheet from the actual Chromium captures.
import {readFileSync,writeFileSync} from 'node:fs';
const file=name=>new URL(name,import.meta.url);
const version=JSON.parse(readFileSync(file('../release/tool.json'))).version;
const groups=[
 ['合肥西站','从 1A 站台看向灰色方柱、绿色导向牌和站房两端的采光缝。乘车时按两次 V 或点两次「视角」看前方线路。',[
  ['west-trainfront','合肥西站 · 从站台看车头','站台'],
  ['west-platform','1A 站台 · 车门与导向','站台'],
  ['west-canopy','从高架站房走向雨棚外段','站台'],
  ['west-lead','站端横跨与道岔','站线'],
  ['west-fan','从股道上空回看西站','俯瞰'],
  ['railWest-forward','动车通过站场','线路前视'],
  ['west-wing','站前广场与入口','外景'],
  ['west-vault','中轴天窗与花瓣柱','站内'],
  ['west-entry','站厅大屏与导向','站内'],
  ['railWest-stock','站场里的流线蓝动车','近景']]],
 ['合肥南站','从北进站口安检上二层，在 12A 检票下站台。站台上方是白色桁架，从列车前方能看见驶出站场的线路。',[
  ['south-trainfront','合肥南站 · 从站台看车头','站台'],
  ['south-island','12A · 站名牌和乘车队列','站台'],
  ['south-canopy','连续桁架、天光带与出站牌','站台'],
  ['south-lead','雨棚末端与相邻股道','站线'],
  ['south-nose','离站前 · 站房下方','线路前视'],
  ['south-forward','出站后 · 东侧股道','线路前视'],
  ['south-front','站房、宽檐与前广场','外景'],
  ['south-gate','进站安检与上行通道','站内'],
  ['south-lounge','二层候车座席和柱牌','站内'],
  ['south-exterior','乘车驶出站场','跟随视角']]],
 ['港口与湖泊','合肥港靠南淝河，派河港配红色岸桥。地图上选择港口或游船码头，按 F 登船。',[
  ['portHefei-yard','合肥港 · 橙色岸桥和箱区','外景'],
  ['portPaihe-yard','派河港 · 红色岸桥和作业通道','外景'],
  ['portPaihe-cargo','集装箱船与伴行拖轮','近景'],
  ['portHefei-tug','港作拖轮与轮胎护舷','近景'],
  ['lakePier2-boat','巢湖 · 双层客轮','近景'],
  ['lakePier7-boat','潭冲湖 · 画舫','近景']]],
 ['列车与机车','列车自动往返。可在客车内走到相邻车厢，也能从货运机车司机室看里程和速度。',[
  ['railHub8080534351-stock','蜀山东站 · 银红动车','近景'],
  ['railHub10120263982-stock','肥西站 · 金翼动车','近景'],
  ['railHefei-platform','合肥站 · 普速客车开门','站台'],
  ['railWest-train','动车客室','车内'],
  ['railHub8503068163-stock','合肥北站 · 电力机车','近景'],
  ['railHub8503068163-train','货运机车仪表台','司机室']]],
 ['骆岗机场','保留老楼，在西侧增设虚构的三层 T2。三层出发，二层通往廊桥，一层可坐摆渡车。',[
  ['t2-aerial','新航站楼与五条指廊','俯瞰'],
  ['t2-atrium','六边形天窗与放射形中庭','站内'],
  ['t2-apron','廊桥停机区','外景'],
  ['t2-schedule','查看航班和各层功能','操作'],
  ['t2-shuttle','远机位摆渡','乘车'],
  ['t2-stairs','从客梯车登机','近景']]],
 ['融创乐园','在地图上选具体的游乐设施，或从园区入口乘坐环园观光车。',[
  ['sunacLand-door','入口与摩天轮','外景'],
  ['sunacLand-ride','环园观光车','乘车'],
  ['sunacLand-wheel-ride','从吊舱看湖面','乘坐'],
  ['sunacLand-coaster-ride','过山车前排过弯','乘坐']]],
 ['竖屏体验','浏览器模拟触屏。乘坐中点「视角」切换，拖动画面环顾，切回时行程继续。',[
  ['mobile-railHefei-departure','合肥站 · 站台边缘','竖屏'],
  ['mobile-railWest-exterior','合肥西站 · 动车出站','竖屏'],
  ['mobile-portPaihe-exterior','派河港 · 客轮','竖屏'],
  ['mobile-sunacLand-tram','环园观光车','竖屏']]]
];
const references=[
 [['西站站台','https://www.thepaper.cn/newsDetail_forward_32281337'],['西站列车','https://finance.sina.com.cn/jjxw/2025-12-31/doc-inherrsz5410235.shtml'],['站场航拍','https://ah.ifeng.com/c/8pK5QhQ1ZbO']],
 [['南站站台','https://ameblo.jp/h916-kibiexp31/entry-12957589534.html'],['站台与动车','https://www.chinaairlinetravel.com/railway-station/hefei-south/'],['其他车站的车头前视','https://news.sina.cn/gn/2026-06-01/detail-inhzwpyp8520055.d.html?vt=4']]
];
const photos=i=>references[i]?'<p class="sources">实拍参考　'+references[i].map(([name,url])=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+name+' ↗</a>').join('　')+'</p>':'';
let count=0;
const sections=groups.map(([title,lead,images],i)=>`<section id="s`+i+`"><h2>`+title+`</h2><p>`+lead+`</p>`+photos(i)+`<div class="grid`+(i===6?' phone':'')+`">`+images.map(([key,name,type])=>{
 const data=readFileSync(file((key.startsWith('mobile-')?'':'desktop-')+key+'.jpg'));
 if(data.length<12000)throw Error(key+' 画面异常');
 count++;
 return `<button class="card"><img loading="lazy" alt="`+name+`" src="data:image/jpeg;base64,`+data.toString('base64')+`"><span><b>`+name+`</b>`+type+`</span></button>`;
}).join('')+'</div></section>').join('');
const nav=groups.map(([title],i)=>'<a href="#s'+i+'">'+title+'</a>').join('');
const template=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>明珠漫步 · 合肥实机图册</title>
<style>
*{box-sizing:border-box}html{background:#f5f4ed;color:#142e30;font-family:system-ui,"PingFang SC","Microsoft Yahei",sans-serif}
body{margin:0}header{background:#103936;color:white;padding:46px 0 32px}main,header div,nav div,footer{width:min(1140px,92%);margin:auto}
small{font-size:14px;letter-spacing:.06em;font-weight:600;color:#ffce82}h1{font-size:clamp(29px,4vw,44px);line-height:1.35;margin:14px 0 12px}
p{line-height:1.8;color:#506665;margin:0 0 18px}header p{color:#d5e5e1;margin:0;max-width:50em}
nav{position:sticky;top:0;background:#fff;box-shadow:0 1px 8px #18403915;z-index:1}
nav div{white-space:nowrap;overflow-x:auto;display:flex;gap:24px;scrollbar-width:thin}
nav a,footer a{color:#126058;font-weight:600;text-decoration:none;padding:17px 0;font-size:15px}
nav a:hover,nav a:focus-visible{color:#933c14;text-decoration:underline}
.sources{line-height:1.9;font-size:14px}.sources a{color:#006150;white-space:nowrap;text-underline-offset:3px}
section{padding-top:32px;scroll-margin-top:51px}h2{font-size:25px;margin:0 0 6px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.phone{grid-template-columns:repeat(4,minmax(0,1fr))}
button{font:inherit;cursor:pointer;color:inherit;background:#fff;border:0}
.card{padding:0;box-shadow:0 1px 5px #18393318;overflow:hidden;border-radius:10px;cursor:zoom-in}
.card:hover,.card:focus-visible{outline:3px solid #288278}
.card img{width:100%;display:block;aspect-ratio:1.664;object-fit:contain;background:#132729}.phone img{aspect-ratio:.4875}
.card span{display:flex;padding:13px 16px;justify-content:space-between;align-items:center;text-align:left;font-size:13px;color:#54716b}.card b{font-size:15px;color:#1c3535;font-weight:600}
footer{padding:36px 0 48px}dialog{max-width:100vw;width:100vw;max-height:100dvh;height:100dvh;border:0;padding:0;background:#081615;color:#fff}
dialog img{display:block;margin:auto;object-fit:contain;width:100%;height:calc(100dvh - 115px)}dialog p{text-align:center;color:white;margin:8px 0}
.controls{display:flex;justify-content:center;gap:18px}.controls button{padding:9px 18px;background:#224441;border-radius:6px}#close{color:#182e2e;background:#f4cc8d}
@media(max-width:720px){.grid{grid-template-columns:1fr;gap:14px}.phone{grid-template-columns:1fr 1fr}.phone .card span{font-size:0;padding:9px}.phone .card b{font-size:13px}
header{padding:30px 0 24px}p{font-size:15px}.controls{gap:9px}.controls button{padding:10px 14px}}
</style><header><div><small>明珠漫步　/　`+version+`　·　`+count+` 张画面</small>
<h1>合肥的车站、码头与机场</h1><p>均为游戏三维场景截图。站房外景和部分车型特写使用测试镜头，室内和乘坐画面保留游戏界面。点击看大图，可用左右方向键翻页。</p></div></header>
<nav><div>`+nav+`</div></nav><main>`+sections+`</main>
<footer><p>交通班次、建筑内动线和部分设施为游戏设定。游戏截图可离线查看。打开实拍参考链接需要联网。</p><a href="#top">回到顶部 ↑</a></footer>
<dialog aria-label="实机大图"><img id="full" alt=""><p id="subtitle"></p><div class="controls"><button id="prev">上一张</button><button id="close">关闭</button><button id="next">下一张</button></div></dialog>
<script>
const cards=Array.from(document.querySelectorAll('.card img')),box=document.querySelector('dialog'),get=id=>document.getElementById(id);
let pos=0;
function show(i){
 pos=(i+cards.length)%cards.length;
 const pic=cards[pos];
 get('full').src=pic.src;get('full').alt=pic.alt;
 get('subtitle').textContent=(pos+1)+' / '+cards.length+'　'+pic.alt;
 if(!box.open){box.showModal();document.body.style.overflow='hidden';get('close').focus();}
}
cards.forEach((img,i)=>img.parentElement.onclick=()=>show(i));
get('prev').onclick=()=>show(pos-1);get('next').onclick=()=>show(pos+1);
get('close').onclick=()=>box.close();box.onclose=()=>document.body.style.overflow='';
box.onkeydown=e=>{if(e.key==='ArrowRight')show(pos+1);if(e.key==='ArrowLeft')show(pos-1);};
</script></html>`;
writeFileSync(file('hub-gallery-'+version+'.html'),template);
console.log(count,'screenshots');
