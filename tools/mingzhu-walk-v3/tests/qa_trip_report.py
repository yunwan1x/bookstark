"""Offline gallery of in-game captures. Run after the seats, flyover and apartment checks."""
from base64 import b64encode
from html import escape
from pathlib import Path
import json
base=Path(__file__).parents[1]
v=json.loads((base/'release/tool.json').read_text())['version']
groups=[
 ('seat','拦车坐后座','路边按 G 拦车，V 切换视角，F 下车。触屏使用「拦车」「视角」和「下车」。',[
 ('bike','自行车 · 从肩侧看前方'),('scooter','电动车 · 低后座'),('sedan','轿车 · 副驾木饰条'),('hatch','两厢车 · 双圆风口'),
 ('suv','SUV · 扶手和升高中控'),('truck','厢式货车 · 高位驾驶室和上层储物格'),('bus','公交 · 乘客座位')]),
 ('','从骆岗飞过合肥','搜索「骆岗机场候机大厅」，按 3 进入驾驶位。按住 W 加速，默认 126 节按 ↓ 抬头。A / D 倾斜转弯，↑ 低头，V 切换视角，R 重置。',[
 ('deck','驾驶舱 · 起飞爬升'),('chase','机外跟随 · 拖动环视'),('top','俯瞰合肥 · 影像覆盖约 30 × 30 公里')]),
 ('201','回到 3 栋 201','搜索「201」回家。入户左侧是鞋柜和小卧室，直走到底进卫生间，左边次卧的移门可以开关。',[
 ('shoes','玄关 · 鞋柜和穿衣镜'),('bath','卫生间 · 淋浴和洗手台'),('desk','次卧 · 床、书桌和学习椅'),('wardrobe','次卧 · 蓝白两色衣柜与猫爪拉手')])]
output=['''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>明珠散步 · 走访合肥</title>
<style>*{box-sizing:border-box}body{margin:auto;max-width:1230px;padding:4vw;background:#faf7ef;color:#183e3d;font:16px/1.7 system-ui,sans-serif}h1{margin:.3em 0;font-size:clamp(2em,5vw,3.6em)}a{color:#93602f}section{border-top:1px solid #c9c6ba;padding:1em 0;margin-top:1.7em}h2{margin-bottom:0}p{margin:.4em 0 1.3em}div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(400px,100%),1fr));gap:1.3em}figure{margin:0}figcaption{padding:.4em 0}img{width:100%;border-radius:10px;display:block}footer{font-size:14px;color:#40544d}</style>''',
 f'明珠散步　/　{v}<h1>走访合肥</h1><a href="https://cloud.vs2010wy.top/tools/run/295">打开游戏 ↗</a>']
for i,(prefix,title,note,shots) in enumerate(groups,1):
 output.append(f'<section><h2>0{i}　{title}</h2><p>{note}</p><div>')
 for key,label in shots:
  path=base/'qa-auto'/('-'.join(filter(None,['desktop',prefix,key]))+'.jpg')
  data=b64encode(path.read_bytes()).decode()
  output.append(f'<figure><img alt="{escape(label)}" src="data:image/jpeg;base64,{data}"><figcaption>{label}</figcaption></figure>')
 output.append('</div></section>')
output.append('''<footer>画面来自 Chromium 游戏实测。室内尺寸参考照片估算，镜面使用静态反光。飞行使用简化物理和离线地表。<br>Contains modified Copernicus Sentinel data 2025 · <a href="https://registry.opendata.aws/sentinel-2-l2a-cogs/">Sentinel-2 L2A</a>　© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></footer></html>''')
(base/f'mingzhu-trip-{v}.html').write_text(''.join(output))
