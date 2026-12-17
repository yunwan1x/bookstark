"""Build a standalone contact sheet from Chromium's unmodified flight captures."""
from pathlib import Path
from base64 import b64encode
from math import tan, radians
import json

folder = Path('qa-auto')
version = json.loads(Path('release/tool.json').read_text())['version']
page = '''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>飞越明珠广场 · 高度对照</title>
<style>
body{background:#122426;color:#f1f3ea;font:16px/1.7 system-ui;margin:4vw auto;padding:0 3vw;max-width:1100px}
header,figcaption{display:flex;align-items:center;justify-content:space-between;gap:1em}
h1{font-size:clamp(21px,4vw,34px);margin:0}p,small,footer{color:#c1d0c9}
a,b{color:#f2ce8e}img{width:100%;display:block;border-radius:8px}
section{display:grid;grid-template-columns:repeat(2,1fr);gap:1.4rem}
figure{margin:0}figcaption{padding:.5em 0}footer{margin:2em 0}
@media(max-width:690px){section{grid-template-columns:1fr}header{display:block}figcaption{font-size:14px}}
</style>
<header><h1>飞越明珠广场</h1><a href="https://cloud.vs2010wy.top/tools/run/295">进入游戏 ↗</a></header>
<p>在同一个位置让机头朝北，固定 65° 纵向视场角，比较四个高度的俯瞰画面。横向可见范围按平地估算，楼顶和起伏地形会改变实际范围。</p>'''
for device, caption, aspect in [('desktop', '桌面键盘 · 1100 × 680', 1100/680), ('mobile', '模拟触屏 · 390 × 800', 390/800)]:
    page += f'<h2>{caption}</h2><section>'
    for h in [100,500,1800,4800]:
        img = b64encode((folder / f'{device}-alt-{h}.jpg').read_bytes()).decode()
        width = round((h+max(96,60/aspect)+3.32)*2*tan(radians(65)/2)*aspect)
        page += f'<figure><img alt="{h} 米俯瞰" src="data:image/jpeg;base64,{img}"><figcaption><b>飞行高度 {h:,} 米</b>横向约 {width:,} 米</figcaption></figure>'
    page += '</section>'
page += f'<footer>明珠散步 · {version}　|　Chromium 浏览器渲染截图，测试脚本设定飞机位置与高度。未建模区域沿用 Sentinel-2 卫星底图，影像分辨率约 10 米。</footer></html>'
(folder / 'altitude.html').write_text(page)
