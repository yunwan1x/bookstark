"""Make the offline satellite comparison from the same quantized geometry as the release."""
import json,base64,struct,gzip
from pathlib import Path
from collections import defaultdict
root=Path(__file__).resolve().parent
def read(name):return json.loads((root/name).read_text())
out=root.parent/'qa-auto'
template=(root.parent/'qa-map-gaps/view.html.in').read_text()
old=json.loads((root.parent/'qa-map-gaps/audit.html').read_text().split('const data=',1)[1].split(',el=id=>')[0])
tr=read('transport.json')
g=read('ground.json')
data=(root/'flight.bin').read_bytes()
_,n,m=struct.unpack_from('<4sII',data)
pos=12
def points(count):
 global pos
 row=[]
 for i in range(count):
  x,z=struct.unpack_from('<HH',data,pos);pos+=4;row.append([x*.5-14003,z*.5-18838])
 return row
roads=[];buildings=[]
for i in range(n):
 w,count=struct.unpack_from('<BH',data,pos);pos+=3;roads.append(points(count))
for i in range(m):
 h,f,count=struct.unpack_from('<HBB',data,pos);pos+=4;p=points(count);buildings.append(p+[p[0]])
layers=[
 ('原有道路与建筑','#63eada',old['roads']+old['buildings']),
 ('新增地面道路','#ffd36c',[r[-1] for r in g['roads']]),
 ('新增地面建筑','#ff9080',[r[-1] for r in g['houses']]),
 ('飞行补图 · 道路和楼宇','#d4dbac',roads+buildings),
 ('高架和道路桥梁','#d2a1ff',[r[-1] for r in tr['decks']]),
 ('铁路与地上轨道','#f559a4',[r[-1] for r in tr['rail']]),
 ('水系与航运','#51b6ff',[r[-1] for r in tr['rivers']]),
 ('新增路名牌','#ffffff',[[[x-1,z-1],[x+1,z-1],[x+1,z+1],[x-1,z+1],[x-1,z-1]] for x,z,*_ in g['signs']])]
vec=defaultdict(list);labels=''
for i,(label,color,rows) in enumerate(layers):
 labels+=f'<label style="--c:{color}"><input type="checkbox" checked id="l{i}"> <span>{label}</span></label>'
 for row in rows:
  if len(row)<2:continue
  x,z=row[0][:2];vec[i,int(x//1200),int(z//1200)].append([[round(p[0]),round(p[1])] for p in row])
packed=[[i,min(p[0] for a in arr for p in a),min(p[1] for a in arr for p in a),max(p[0] for a in arr for p in a),max(p[1] for a in arr for p in a),arr] for (i,*_),arr in vec.items()]
enc=lambda b:base64.b64encode(b).decode()
t=template.replace('3.102.0','3.103.0').replace('补图预览','地图核对').replace('从空中看，哪些街区还缺路和楼？','合肥 · 新旧路网、建筑与立体交通')
t=t.replace('<button id="compare">','<button id="fly">高架</button><button id="river">南淝河</button><button id="train">沪蓉线</button><button id="compare">')
t=t[:t.index('<label')]+labels+'''</section>
<section><h2>望江西路样区</h2><p>白色虚线框内约 0.98 平方公里。新增完整落在框内的建筑轮廓 247 个，框内道路和步道中心线合计约 8.51 公里。</p></section>
<section><h2>地面街区</h2><p>新增 <strong>18,882</strong> 个建筑轮廓和 3,646 条道路及步道记录，按中心线合计约 740 公里。双向分隔的道路分开统计。</p><p>搜索“望江西路”可到新增街区。新增 605 处路名牌点位，位置按道路及周边空地推算。</p></section>
<section><h2>30 × 30 公里飞行范围</h2><p>外围另补 50,933 个楼体和 11,934 条道路记录。共纳入 1,419 段高架与道路桥梁、997 段铁路与地上轨道、74 段水系。每条线路可由许多段组成。</p><small>原有手工场景只显示基础轮廓。影像分辨率为 10 米，图中坐标取整至米。数据年代不同，楼高、桥高和水道宽度含估计值。车辆、列车、货船与飞机均按游戏逻辑模拟。</small></section>
''' +t[t.index('</aside>'):]
t=t.replace('候选数据仅供预览，未更改线上地图。','建筑数据含 <a href="https://huggingface.co/datasets/DannHiroaki/China-Building-Footprints-CMAB-Mirror">CMAB · Zhang、Zhao 与 Long</a>（CC BY 4.0），已做投影、对齐、筛选和简化。')
t=t.replace('const data=MAP_DATA,','const ').replace('RASTER_DATA',enc((root.parent/'src/assets/hefei-sentinel.webp').read_bytes()))
t=t[:t.index('const currentRoads')]+'''let tiles=[];
const colors='''+json.dumps([r[1] for r in layers])+''';
async function start(){
 const stream=new Blob([Uint8Array.from(atob("'''+enc(gzip.compress(json.dumps(packed,separators=(',',':')).encode(),4))+'''"),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"));
 tiles=await new Response(stream).json();render();
}
start();
'''+t[t.index('function render'):]
t=t[:t.index(" if(el('existing")]+''' if(span<4000&&x>0&&x<3000&&z< -4000&&z> -8000){
  c.setLineDash([12/s,10/s]);c.strokeStyle='#ffffffcc';c.lineWidth=2/s;
  c.strokeRect(949.1,-6519.47,986.27,999.71);c.setLineDash([]);
 }
 const flags=colors.map((_,i)=>el('l'+i).checked),d=span/2;
 for(const t of tiles){
  const [i,a,b,u,v]=t;
  if(!flags[i]||a>x+d||u<x-d||b>z+d||v<z-d||i===7&&span>5000)continue;
  const geo=t[6]??=path(t[5]);
  if(i===2&&span<5500){c.fillStyle='#ff706969';c.fill(geo)}
  stroke(geo,colors[i],i===7?5:i>=4?4:span>6500?.9:i===1?4:2);
 }
''' +t[t.index(' const label='):]
t=t.replace("el('ways')","el('l1')").replace("label('样区',2050,-5780)","label('望江西路',2050,-5780)").replace("function zoom(all){","function zoom(all){only=false;el('compare').textContent='仅看影像';")
t=t.replace('</script>','''for(const [key,a,b] of [['fly',2410,-8170],['river',10429,-6786],['train',12645,-3252]]){
 el(key).onclick=()=>{x=a;z=b;span=1750;only=false;el('compare').textContent='仅看影像';for(const id of ['zoomSample','zoomAll'])el(id).setAttribute('aria-pressed',false);render()}
}
</script>''')
t=t.replace('function scale(f)','function scale(f)').replace('id="zoomSample"', 'id="zoomSample"')
files=[('infill','望江西路 · 地面街景'),('area-city','望江西路 · 俯视'),('area-rail','沪蓉线沿线'),('area-water','南淝河河道')]
photos=''.join('<figure style="margin:0"><img style="width:100%" alt="'+label+'" src="data:image/jpeg;base64,'+enc((out/('desktop-'+name+'.jpg')).read_bytes())+'"><figcaption>'+label+'</figcaption></figure>' for name,label in files if (out/('desktop-'+name+'.jpg')).exists())
t=t.replace('<footer>','<h2>游戏实测</h2><section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:18px">'+photos+'</section><footer>')
(out/'map-3.103.html').write_text(t)
