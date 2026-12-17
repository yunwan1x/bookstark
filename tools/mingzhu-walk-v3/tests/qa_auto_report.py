"""Summarize the in-game route checks and the road sampling pass."""
import base64, hashlib, json
from pathlib import Path

root=Path(__file__).resolve().parents[1]
qa=root/'qa-auto'
v=json.loads((root/'release/tool.json').read_bytes())['version']
results=json.loads((qa/'test-results.json').read_bytes())
before,after=[json.loads((qa/(s+'-roads.json')).read_bytes()) for s in ['3.93.0',v]]
count=sum(after['count'].values())
assert count==sum(before['count'].values()) and after['falseWalls']==0
assert len(results)==7 and all(r['key']==r['end'] and not r['active'] and not r['speed'] for r in results)
names=['置地汇金中心 A 座步行入口','置地汇金中心南区 A 座','中州家具市场金寨路东侧通道','上海城市公寓翠微路入口','正大广场地下车库取票口','华地润园南门起跑线','华地润园南门起跑线']
methods=['步行','驾车','驾车','驾车','驾车','单车','电动车']
rows=''.join(f'<tr><td>{m}</td><td>{n}</td><td>{r["start"].split(" · ")[1]}</td><td>已停稳</td></tr>' for r,m,n in zip(results,methods,names))
def image(name):
    data=base64.b64encode((qa/(name+'.jpg')).read_bytes()).decode()
    return f'<img src="data:image/jpeg;base64,{data}" alt="{name}">'
digest=hashlib.sha256((root/f'bookstark-mingzhu-walk-{v}.zip').read_bytes()).hexdigest()
html=f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>明珠散步 · {v} 出行验证</title>
<style>body{{background:#102125;color:#e4efeb;margin:auto;max-width:820px;padding:16px;font:16px/1.7 system-ui,sans-serif}}h1,h2{{line-height:1.35;color:#b9e9ce}}h2{{margin-top:1.6em}}p,small{{color:#c7d8d7}}code{{overflow-wrap:anywhere}}table{{border-collapse:collapse;width:100%}}td,th{{padding:8px 4px;text-align:left;border-bottom:1px solid #405652}}td:last-child{{color:#97f5d6}}img{{width:100%;border-radius:12px}}section{{display:grid;grid-template-columns:1fr 1fr;gap:12px}}@media(max-width:600px){{table{{font-size:13px}}td:not(:nth-child(2)){{white-space:nowrap}}h1{{font-size:24px}}}}</style>
<h1>明珠散步 · {v} 出行验证</h1>
<p>选择地点后点「自动前往」，或点搜索结果旁的「自动」。键盘按 / 搜索，按 Shift + 回车自动前往。直接回车会传送。需要接管时可以按方向键、推摇杆、刹车或点「停止」。</p>
<section>{image('mobile-search')}{image('mobile-follow')}</section>
<h2>到达测试</h2>
<table><tr><th>方式</th><th>目的地</th><th>初始距离</th><th>结果</th></tr>{rows}</table>
<p>距离为出发时的游戏路线估算值。驾车连续经过中州家具市场、上海城市公寓和正大广场车库。每帧检查位移，确认没有瞬移。到站核对地点编号、自动模式关闭和速度归零。</p>
<h2>路口与地图边缘</h2>
<p>在使用整片路口占用判断的 {after['junctions']} 个路口，模拟另一辆车处于对面、两车车身没有接触的情况。旧版误拦 {before['falseWalls']} 处，新版误拦 {after['falseWalls']} 处。另测车身实际重叠，碰撞仍生效。</p>
<p>沿机动车路网分段采样，间隔不超过 5 米，共 {count:,} 个点。受边界限制的点由 {before['count']['edge']:,} 减至 {after['count']['edge']:,}。仅在靠近原边界且有道路的区域延伸通行范围。统计包括路网外沿和真实障碍，不能据此判断所有道路都能双向贯通。</p>
<h2>测试范围</h2>
<p>Chromium 软件渲染，键盘和模拟触屏。测试脚本逐帧推进游戏，省略大部分中间帧的绘图，使用游戏内的移动与碰撞判断。验证了键盘移动键、摇杆、刹车和「停止」接管，还检查了摇杆松开后再次点开菜单。没有在实体手机上测试。另用构造路段检查单行线、障碍绕行和目的地不可达时的提示。</p>
<p>自动前往适用于室外步行、普通汽车、单车及电动车。车辆有时会停在附近道路，最后一段需要下车步行。遇到不连通的道路、连续阻挡或区域限制，角色会停下并提示接管。</p>
<small>安装包 SHA-256　<code>{digest}</code></small></html>"""
(qa/'report.html').write_text(html)
