"""Assemble a small, offline gallery from the keyboard and touch regression runs."""
import base64
from pathlib import Path
import json
from html import escape

root = Path(__file__).parents[1]
version = json.loads((root / "release/tool.json").read_text())["version"]
photos = root / "qa-auto"
sections = [
    ("01", "公交和货车重新建模", "公交换上圆角车头、分段车窗和带轮拱的侧裙。接驳车保留原有的乘客、车门和驾驶舱。厢货使用带导流罩的前置驾驶室，厢体加上铝板、锁杆和红白防护栏。近处能看到轮毂和轮圈孔位，远处切换简化模型。",
     "对照实拍重新绘制三维轮廓，游戏内没有嵌入网上的照片。参考了<a href='https://www.jac.com.cn/news/20251022/6612.html'>江淮集团的安凯公交照片</a>、<a href='https://www.chinatruck.org/pic/202103/23743.html'>骏铃厢货实拍</a>和<a href='https://www.chinatruck.org/product/truck/23247.html'>康铃轻卡照片</a>。",
     [("old-truck","3.97 · 旧货车"),("desktop-body-truck","3.98 · 导流罩和斜风挡"),("old-bus","3.97 · 旧公交"),("desktop-body-bus","3.98 · 城市公交"),("desktop-body-truck-rear","货厢背面与两侧防护栏"),("desktop-body-bus-rear","公交车尾与散热格栅"),("desktop-body-shuttle","社区接驳车"),("desktop-bus-hitch","乘客视角")]),
    ("02", "人物与室内贴图修复", "旧版内嵌在工具页时，浏览器拒绝把含跨域图片的画布交给 WebGL，人物变成黑色剪影，树冠也随之消失。新版在请求图片前声明跨域读取，并沿用工具页原有的隔离设置。",
     "在 Chromium 中复现工具页内嵌环境，分别加载从线上下载的 3.96.0 和 3.98.0 游戏文件。旧版记录到 12 条画布上传错误。新版检查了街面和 201，未出现同类报错。",
     [("before-street","3.96.0 · 旧版街景"),("live398-street","3.98.0 · 人物、树冠和车身贴图"),("before-home","3.96.0 · 201 玄关"),("live398-home","3.98.0 · 201 玄关")]),
    ("03", "一张图集，多种车身涂装", "晴橙、湖畔茶、星野咖啡、绿光派对、麦香坊、云速达、花屿和清泉共用一张图集。每辆车按车牌或线路分配涂装，车身两侧的文字都能正向阅读。",
     "每个品牌有 6 款底纹、4 种配色、3 个位置、2 种大小和 2 个底纹方向。用 52,000 个测试车牌覆盖了 2,304 种参数组合。部分差别在远处不明显，同款也可能重复。",
     [("desktop-print-truck-left","货车 · 车厢左侧"),("desktop-print-truck","同一辆货车 · 车厢右侧"),("desktop-print-sedan","小汽车 · 车门"),("desktop-print-utility","SUV")]),
    ("04", "沿街绿化与隔离带", "黄杨、金叶女贞、红叶石楠和杜鹃用透明贴图分层展示。芙蓉路正大广场旁有白色隔离栏。游戏根据地面道路的宽度、方向和间距布置绿化，路口和出入口留空。新增绿化和栏杆只做视觉分隔。",
     "抽查了 9 个片区。对比更新前后的 330,816 个道路中心线采样点，通行检测结果一致。高架、隧道和狭窄巷道不铺设这套绿化。",
     [("desktop-hedge-close","步行 · 绿篱近景"),("mobile-garden-metro","莲花路 · 中央绿化带"),("mobile-garden-mall","芙蓉路 · 隔离栏"),("mobile-garden-taxiSwan","祁门路 · 行道树与绿篱")]),
    ("05", "上车跟随司机", "路边按 G 或点“拦车”，行驶中按 F 或点“下车”。拦车后自动进入这辆车的乘客视角。按 V 或点“视角”切换车内和车外。",
     "车辆沿当前方向驶入连通的城市路网，在路口选路时避开无出口支路并降低重复经过同一路段的概率。信号灯和其他车辆仍可能让司机停车。公交保留线路，预约出租车按订单行驶。",
     [("desktop-riding-inside","拦车后 · 乘客视角"),("desktop-riding","切换车外视角")]),
]
page = ['''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>明珠散步 · 体验与验证记录</title><style>
body{background:#f4f2eb;color:#173732;font:16px/1.7 system-ui,sans-serif;margin:auto;padding:5vw;max-width:1100px}h1{font-size:clamp(32px,5vw,54px);line-height:1.17;margin:.3em 0}h2{margin-bottom:0;font-size:26px}b,a{color:#08745e}b{margin-right:18px;font-variant-numeric:tabular-nums}p{max-width:50em}aside{color:#45615d;max-width:56em}section{border-top:1px solid #becac3;margin-top:2em}div{display:flex;gap:14px;flex-wrap:wrap;margin:26px 0}figure{flex:1 1 42%;min-width:min(320px,100%);margin:0}img{width:100%;height:auto;border-radius:12px;display:block}figcaption{font-size:14px;color:#45615d;padding:.55em 0}a{font-weight:650}</style>''',
    f'<b>BOOKSTARK　/　{escape(version)}</b><h1>明珠散步 · 体验与验证记录</h1>',
    '<a href="https://cloud.vs2010wy.top/tools/run/295">进入游戏 ↗</a><p>本轮使用 Chromium 的桌面键盘与触屏模拟。为查看车身细节，测试脚本临时将相机移到车辆侧面。自动化脚本可定位场景、逐帧推进游戏时间，未在实体手机上测量性能。</p>']
for number, title, intro, checks, shots in sections:
    page.append(f'<section><h2><b>{number}</b>{title}</h2><p>{intro}</p><aside>{checks}</aside><div>')
    for name, label in shots:
        data = base64.b64encode((photos / (name + '.jpg')).read_bytes()).decode()
        page.append(f'<figure><img alt="{label}" src="data:image/jpeg;base64,{data}"><figcaption>{label}</figcaption></figure>')
    page.append('</div></section>')
page.append('''<section><h2>验证范围</h2>
<p>桌面键盘测试覆盖了公交接班、切换视角、开关车门、停靠两站及结算。最后一轮行驶约 767 米。触屏模拟检查了拦车、乘客视角、跟随和下车。车辆近景由游戏引擎绘制，远景切换为简化车体。驾驶和乘车截图来自同一轮迭代中的测试包，车辆广告随本地存档变化。</p>
<p>3.98.0 游戏包共 5,738,216 字节，比 3.97.0 增加 5,215 字节。旧测试套件要求压缩包不超过 2.0.1 的 94%，本版超出该预算。公交驾驶单独以 3.97.0 为体积比较基准，原测试文件未修改。</p>
</section></html>''')
(root / f'mingzhu-walk-{version}-report.html').write_text(''.join(page))
