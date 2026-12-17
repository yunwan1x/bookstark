"""Compile screenshots and measured timings from the browser checks."""
import base64
import hashlib
import json
from pathlib import Path
from statistics import median

qa = Path(__file__).parents[1] / 'qa-stroll'
version = json.loads((qa.parent/'release/tool.json').read_bytes())['version']
archive = qa.parent / f'bookstark-mingzhu-walk-{version}.zip'
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
metrics = [json.loads((qa/f'{v}-perf.json').read_bytes()) for v in ('3.92.0',version)]
desktop, phone = [json.loads((qa/f'{device}.json').read_bytes()) for device in ('desktop','mobile')]
for result in (desktop,phone):
    assert result['version']==version and result['errors']==[]
    assert result['changed']!=result['original'] and sum(result['taken'])==1
    assert result['left']['mode']==result['resumed']['mode']
    assert result['left']['saved']['pose'][:2]==[result['resumed']['x'],result['resumed']['z']]

def image(name, caption):
    data = base64.b64encode((qa/(name+'.jpg')).read_bytes()).decode()
    return f'<figure><img alt="{caption}" src="data:image/jpeg;base64,{data}"><figcaption>{caption}</figcaption></figure>'

def row(title,read):
    return '<tr><th>'+title+'</th>'+''.join(f'<td>{read(d)}</td>' for d in metrics)+'</tr>'

rows = row('冷启动到载入页收起',lambda d: f"{d['ready']/1000:.1f} 秒")
rows += row('首进资源请求',lambda d: d['requests'])
for i,scene in enumerate(('起点商圈','逍遥阁')):
    rows += row(scene+'帧间隔中位数',lambda d: f"{median(d['runs'][i]['times']):g} 毫秒")
    rows += row(scene+'最长帧间隔',lambda d: f"{max(d['runs'][i]['times']):g} 毫秒")
html = f'''<!doctype html><html lang="zh-CN"><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>明珠散步 {version} 游玩验证</title>
<style>
body{{background:#142225;color:#f0f4eb;margin:auto;padding:16px;max-width:890px;font:16px/1.7 system-ui,sans-serif}}
h1,h2{{margin:1em 0 .4em;line-height:1.35}} h2{{color:#aee4ca}}
small,figcaption,p{{color:#cbd9d5}}table{{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}}
td,th{{border-bottom:1px solid #405652;text-align:right;padding:.5em .25em}}
th:first-child{{text-align:left}}td:last-child{{color:#f7d29a}}figure{{margin:12px 0}}img{{width:100%;display:block;border-radius:8px}}
section{{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}}code{{overflow-wrap:anywhere}}
@media(max-width:600px){{section{{display:flex;overflow:auto;scroll-snap-type:x mandatory}}section figure{{flex:0 0 72%;scroll-snap-align:start}}table{{font-size:13px}}}}
</style>
<h1>明珠散步 {version} 游玩验证</h1>
<p>用 Chromium 打开本地安装包。功能测试通过脚本控制游戏帧步进，并将角色放到并排车辆旁复现选错目标的问题。性能测试使用未修改的游戏。触屏测试使用浏览器模拟，未使用实体手机。</p>
<h2>加载与跑图</h2>
<table><thead><tr><th>测试项</th><th>3.92.0</th><th>{version}</th></tr></thead><tbody>{rows}</tbody></table>
<p>本机 HTTP 服务，Chromium SwiftShader 软件渲染，640 × 420。每版用全新浏览器上下文冷启动一次，依次在两处按住 W，各记录 28 个连续帧间隔。数值越低越好。样本较短，首次渲染和换区仍有长帧，无法据此推算手机或独立显卡的帧率。</p>
<h2>操作验证</h2>
<table><thead><tr><th>通过项目</th><th>键盘</th><th>模拟触屏</th></tr></thead><tbody>
<tr><th>移动</th><td>W 前进、松开停步</td><td>轻推、斜跑、取消手势</td></tr>
<tr><th>视角</th><td>V 切换</td><td>跑动时滑动转向</td></tr>
<tr><th>搜索</th><td>/、方向键、回车</td><td>菜单搜索、点选结果</td></tr>
<tr><th>骑车</th><td>Tab 选择、F 骑行</td><td>换目标、点按骑行</td></tr>
<tr><th>刷新续玩</th><td>菜单入口</td><td>首页快捷入口</td></tr>
</tbody></table>
<h2>地点与导航</h2>
<p>按 / 打开搜索，输入“逍遥津”，上下键选择，回车前往。点“导航”可保留当前位置。两端都验证了空结果、输入时快捷键隔离、前往逍遥阁、收藏、最近访问和导航。</p>
{image('desktop-search','键盘搜索，结果右侧可单独开启导航')}
<h2>移动与目标切换</h2>
<p>键盘与触屏都在三辆相邻的车中，从第一辆切到第二辆，验证实际骑走的车辆与选择一致。触屏还测试了轻推、斜向跑动、同时转视角、松手和手势取消。</p>
<section>{image('mobile-joystick','左手移动，右侧跑动和转向')}{image('mobile-targets','换目标和当前可执行动作')}{image('mobile-search','触屏搜索与收藏')}</section>
<h2>续玩与异常恢复</h2>
<p>进度保存在当前浏览器，记录上一次可安全恢复的室外位置。刷新后分别通过菜单和快捷入口返回逍遥阁，核对位置和视角，检查收藏仍在。另测试了无效坐标、回到安全地点，以及地图数据请求失败后的重试。</p>
<section>{image('mobile-loading','分阶段载入街区')}{image('mobile-return','继续上次散步')}{image('mobile-retry','地图数据请求失败时可重试')}</section>
{image('mobile-landscape','横屏 800 × 390 下的摇杆与操作区')}
<h2>后续建议</h2>
<p>本次从开始绘制首帧到加载页收起耗时约 {(metrics[1]['ready']-metrics[1]['marks'][-2][0])/1000:.1f} 秒。建议先在中低端真机上分别测量材质编译、几何数据上传和首帧绘制耗时，再确定哪些资源需要提前准备。</p>
<p>竖屏 390 × 800 的搜索界面下方仍有键盘快捷键提示，可在纯触屏模式隐藏字母提示，给搜索结果留出更多高度。建议再增加左手操作布局，允许对调摇杆和动作键。</p>
<small>安装包 SHA-256　<code>{digest}</code></small></html>'''
(qa/'stroll-report.html').write_text(html,encoding='utf8')
