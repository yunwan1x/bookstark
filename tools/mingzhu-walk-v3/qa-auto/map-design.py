from pathlib import Path
import json,gzip,base64,re
read=lambda name:Path(name).read_text()
load=lambda f:json.loads(read(f))
encoded=lambda data:base64.b64encode(data).decode()
city=load('/tmp/mz3103/district.json');ground=load('infill/ground.json');tr=load('infill/transport.json')
zones=city['features']+ground['roads']
for name in ['swan','feicui','nanyan']:
 zones.append(['water',name,'','',0,city[name+'Map']['outer']])
for ring in list(city['luogangMap']['water'].values())+ground['water']:zones.append(['water','','','',0,ring])
for ring in city['luogangMap']['park']:zones.append(['park','','','',0,ring])
payload={'zones':zones,'extra':ground['houses'],'transport':{k:tr[k] for k in ['decks','rivers','rail']},'plans':load('/tmp/mz3103/plans.json')}
metro=load('/tmp/mz3105/metro.json')
payload.update(routes=metro['lines'],portals=metro['portals'])
html=read('src/ui/interface.html').split('<dialog id="drive-map"')[1]
js='\n'.join(re.sub(r'^import .*?;','',read(k),flags=re.M).replace('export function','function').replace('export const','const') for k in ['src/rendering/texture-image.js', 'src/metro/drive-metro.js', 'src/ui/drive-map-canvas.js', 'src/ui/drive-map.js'])
js=js.replace("new URL('./assets/hefei-sentinel.webp',import.meta.url).href","'data:image/webp;base64,"+encoded(Path('src/assets/hefei-sentinel.webp').read_bytes())+"'")
page='''<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>明珠散步 · 地图选点交互预览</title>
<style>*{box-sizing:border-box}body{margin:0;color:white;background:#15282a;font:14px/1.42 "Noto Sans CJK SC","Microsoft YaHei",sans-serif}[hidden]{display:none!important}button,input,select{padding:6px 8px}'''+read('src/ui/interface.css').split('#drive-menu,#drive-open')[-1].split('#drive-menu .key-tip')[1].split('#drive-map{',1)[1].join(['#drive-map{',''])+'''
#drive-map{width:100vw;max-width:none;border:none;height:100dvh;border-radius:0}#demo{position:absolute;z-index:10;top:12%;left:50%;transform:translateX(-50%);padding:12px 18px;background:#132c31;border:1px solid #ffffff42;border-radius:11px;min-width:260px;text-align:center}#drive-close{display:none}#drive-title:after{content:"预览";font-size:12px;color:#a3dbc5;margin-left:8px}
</style><dialog id="drive-map"'''+html.replace('</dialog>','<div id="demo" hidden></div></dialog>')+'<script type="module">'+js+'''
const bytes=Uint8Array.from(atob("'''+encoded(gzip.compress(json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode(),4))+'''"),c=>c.charCodeAt(0));
const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
const {x,z,result}=data.plans;
const all=result.map(([key,text,X,Z,away,distance,name,line])=>({key,text,coords:[X,Z],plan:line?{distance,away,points:line.map(([x,z])=>({x,z}))}:{error:'未找到连通的路线'}}));
for(const [key,text] of Object.entries({
 greenHome:'华地润园 · 3 栋 201 家中',greenParty:'正大广场 1F · 绿光派对玩具店',airportHall:'骆岗机场 · 候机大厅 · 乘机与驾驶飞机',
 olympicHallInside:'奥体中心体育馆 · 篮球训练场',mingzhuPrimaryHallPreview:'明珠小学 · 室内运动场预览',
 mallInterior:'一楼中庭',mallBasement:'B1 永辉超市',mallSecond:'二楼玻璃栈道',mallThird:'三楼亲子零售',
 mallFourth:'四楼游乐与美食',mallFifth:'五楼餐饮',mallSixth:'六楼餐饮',mallCinema:'七楼影城'
}))all.push({key,text:key.startsWith('mall')?'正大广场 · '+text:text,plan:all.find(i=>i.key===entrances.get(key))?.plan});
const saved=new Set(),note=document.getElementById('demo');let timer;
function message(text){note.hidden=false;note.textContent=text+' · 预览不改变游戏进度';clearTimeout(timer);timer=setTimeout(()=>note.hidden=true,2400)}
const dialog=document.getElementById('drive-map');
dialog.addEventListener('cancel',e=>e.preventDefault());
dialog.addEventListener('click',e=>{if(['drive-guide','drive-go','drive-start'].includes(e.target.id)){e.stopPropagation();message('已选择「'+e.target.textContent+'」')}},true);
const demoNetwork=metroNetwork(data.routes,data.portals);
for(const s of demoNetwork.stations.values())for(const key of s.keys){
 const p=all.find(i=>i.key===key);if(p)p.alias='地铁 '+s.title+' '+s.description;
}
const map=driveMap({routes:data.routes,portals:data.portals,city:{...data,streets:()=>data},nav:{*carIndex(){return {}}},places:{items:()=>all,saved:k=>saved.has(k),match:q=>all.filter(p=>q.trim().split(/\\s+/).every(t=>(p.text+' '+(p.alias??'')).includes(t)))},auto:{preview:(_,p)=>p.plan},select:p=>saved.has(p.key)?saved.delete(p.key):saved.add(p.key),prepare:()=>({x,z,mode:'car'})});
map.show();
</script></html>'''
Path('qa-auto/map-design.html').write_text(page)
