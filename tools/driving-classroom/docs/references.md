# 样板课取景和尺寸

开模前查看的照片仅作内部对照。参考小样在本地证据目录 references，清单 refs-*.json 保存原页和图片地址。网页与工具包不包含参考照片。下列水平视场估计来自透视，没有原片 EXIF，不能当作相机标定。

| 观察对象与照片 | 水平视场估计与光源 | 对照细节 |
|---|---|---|
| [佛山地库](https://www.booking.com/hotel/cn/vienna-wenhua-north-road.html) garageimg2、[上海地库](https://www.isapartments.com/shanghai-en) garageimg1 | 约 74–84°，低机位，成组白色顶灯 | 混凝土梁有明显厚度，吊架承托风道与红色消防管，柱脚黑黄护角，地面反射从近到远逐渐破碎。 |
| [Sentra SL 实拍](https://www.autoweek.com/drives/a1899286/2014-nissan-sentra-sl-review-notes-1899286/) sedanimg3 | 约 30–40°，室外天光 | 近光灯罩后有分区，侧窗黑边与亮条分开，风挡在掠射角更亮，轮拱内部阴影很深。 |
| [驾驶座](https://www.autoislandinc.com/cars/used/2014-nissan-sentra-79319) driverimg0、[握盘](https://www.drivencarguide.co.nz/advice/what-is-the-correct-way-to-hold-a-steering-wheel/) handsimg5 | 约 48–61°，窗外柔光 | 左舵，筒状仪表，银色辐条，方向盘皮纹与内圈缝线，手指绕轮圈并被轮圈遮挡。 |
| [右镜停车线](https://note.com/ryoma0510/n/nd63b21b25b5e) mirrorimg1、[另一侧外镜](https://minkara.carview.co.jp/userid/746633/blog/36826674/) mirrorimg0 | 镜内水平约 22–30°，室外漫射 | 镜内有窄条车身，近处白线较宽，壳体与玻璃有黑边。参考所在车辆和左右舵不同，仅研究反射和边缘遮挡。 |
| [B17 前轮制动器检修](https://www.paulstravelpictures.com/2013-2015-Nissan-Sentra-Front-Brake-Pads-Replacement-Guide/2013-2015-Nissan-Sentra-Front-Disc-Brake-Pads-Replacement-Guide-001.html) tireimg5 | 约 47°，侧上方散射光 | 胎侧压扁接地，轮圈内凹，制动盘在辐条之后。轮辋样式按车模。 |
| [停车场航拍](https://www.autocarpro.in/opinion-blogs/parking-ka-problem-why-finding-a-spot-feels-like-winning-a-lottery-126764) planimg2 | 高位近似正交，日光 | 车辆前后错落，线宽和车距有明确比例。分析视图用正交投影去掉透视误差。 |

## 可复核数据

- 依据 [DFL7168VAL1 公开车型资料](https://dongfeng.su/en/auto/dfl/dongfeng-nissan-dfl7168val1.html)，长宽高 4610 × 1760 × 1495 mm，轴距 2700 mm，前后轮距均 1540 mm，前后悬 895 / 1015 mm，195/60 R16。轮胎未加载几何半径约 320 mm。外观基于 B17 同世代模型，地区配置存在差别。
- 坐姿、外镜尺寸与安装角、曲率、转向比、轮胎加载形变、照度、虚构车库的柱网与车位为教学设定。地下车位中心距 2.64 m，库深 5.5 m，白线 100 mm。不得把本车的起打位置、方向角、镜内位置或模拟净距当成实车通用值。
- 倒车前的车后观察与确认参见[《中华人民共和国道路交通安全法实施条例》第五十条](https://www.samr.gov.cn/zljds/zcfg/art/2023/art_5c212e15369443b3b2bea4e17a1c565b.html)。辅助设备的视野限制参见[深圳交警](https://szjj.sz.gov.cn/m/YD_JTAQ/YD_AQCS/content/post_4452040.html)。慢速倒车时环顾和留意车头外摆另参见[英国官方驾驶指南第 202 条](https://www.gov.uk/guidance/the-highway-code/using-the-road-159-to-203)，供观察方法参考。

## 轮罩、前下摆臂和后桥

[日产 2014 Sentra 资料](https://usa.nissannews.com/en-US/releases/release-ba0f9c385a104b25ba1b4a8c38123bda-us-2014-nissan-sentra-press-kit)说明了同代车型前支柱和后扭力梁的结构。[2013 B17 后悬架章节](https://www.nicoclub.com/service-manual?fsm_download=Sentra%2F2013%2FRSU.pdf)也列出后悬梁。仅参照构造类型，未随包分发这些资料。新模型各杆件、护板与轮拱的尺寸为制作估算。轮胎绕各自的轴滚动，前轮随转向节偏转。当前平地慢速模型未计算悬架压缩、弹簧和衬套的动态受力。

`tests/liner-clearance.py` 用导出轮胎网格在一整圈内的包围体检查车身固定护板、内衬和下摆臂。除原片转角外，正反各 45° 范围每 0.5° 检查一次。外缘距转向轴至多 0.335 m，半步转动的最大弧长约 1.46 mm，采用 2 mm 数值隔离界。此范围用于图形排错，不能当作实车允许的转角或维修数据。
