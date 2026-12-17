"""Offline captures of the home, without the source photographs."""
import base64
from pathlib import Path
import json
from html import escape
base=Path(__file__).parents[1]
version=json.loads((base/'release/tool.json').read_text())['version']
groups=[
 ('01','进门左转是小卧室','木门向内打开。靠窗的横床铺了暗红色床单和黄白被子，右侧放收纳凳、书包和纸盒。',[
 ('desktop-201-door','玄关左侧的门'),('desktop-201-bed','卧室内看向窗帘与床铺')]),
 ('02','从客厅看餐区','三盏吊灯下是白色餐桌和四把橙色弧背椅。餐桌右边留有过道，从冰箱旁绕过玻璃移门可以进厨房。',[
 ('desktop-201-dining','客厅左侧的餐区'),('live399-home','进门正向视野 · 从线上下载的版本')]),
 ('03','走到底，左侧是次卧','进门直走到过道，左侧木移门默认打开。保留了原有的低床和榻榻米，门口正对书架。靠近门按 F 或点击交互键可以开关门。',[
 ('desktop-201-far','走廊左侧的次卧入口'),('desktop-201-second','进入次卧后')]),
 ('04','在家玩玩具、看动画','走到沙发旁就可以放下或收回玩具，客厅的电视和平板都可以看动画。',[
 ('desktop-sofa','沙发上的三件玩具'),('desktop-tv-room','客厅电视播放动画')]),
 ('05','触屏走访','在 Chromium 中模拟手机，用摇杆进入小卧室，用交互键操作次卧移门。',[
 ('mobile-201-dining','手机竖屏 · 餐区'),('mobile-201-bed','手机竖屏 · 小卧室')])]
page=['''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>明珠散步 · 3 栋 201</title>
<style>body{background:#f6f2e9;color:#332917;font:16px/1.7 system-ui,sans-serif;margin:auto;padding:4vw;max-width:1150px}
h1{font-size:clamp(30px,5vw,58px);margin:0}h2{font-size:24px;margin:18px 0 0}a,b{color:#97502b}b{margin-right:1em}section{border-top:1px solid #cec2ac;margin-top:2em}div{display:flex;flex-wrap:wrap;gap:14px}figure{flex:1 1 42%;min-width:min(315px,100%);margin:0}img{width:100%;display:block;border-radius:10px;max-height:650px;object-fit:contain;object-position:left}figcaption{font-size:14px;color:#775f4e;margin-top:5px}</style>''',
 f'<b>明珠散步　/　{version}</b><h1>华地润园 · 3 栋 201</h1><a href="https://cloud.vs2010wy.top/tools/run/295">打开游戏 ↗</a><p>在地点搜索中输入「201」即可回家。以下均为游戏画面，房间尺寸根据现有户型和照片估算。</p>']
for n,title,desc,frames in groups:
 page.append(f'<section><h2><b>{n}</b>{title}</h2><p>{desc}</p><div>')
 for key,label in frames:
  data=base64.b64encode((base/'qa-auto'/(key+'.jpg')).read_bytes()).decode()
  page.append(f'<figure><img src="data:image/jpeg;base64,{data}" alt="{escape(label)}"><figcaption>{escape(label)}</figcaption></figure>')
 page.append('</div></section>')
page.append('</html>')
(base/f'mingzhu-home-{version}.html').write_text(''.join(page))
