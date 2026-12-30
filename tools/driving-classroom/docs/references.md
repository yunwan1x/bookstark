# 样板课取景和尺寸

开模前查看的照片仅作内部对照。参考小样在本地证据目录 references，清单 refs-*.json 保存原页和图片地址。网页与工具包不包含参考照片。下列水平视场估计来自透视，没有原片 EXIF，不能当作相机标定。

| 观察对象与照片 | 水平视场估计与光源 | 对照细节 |
|---|---|---|
| [佛山地库](https://www.booking.com/hotel/cn/vienna-wenhua-north-road.html) garageimg2、[上海地库](https://www.isapartments.com/shanghai-en) garageimg1 | 约 74–84°，低机位，成组白色顶灯 | 混凝土梁有明显厚度，吊架承托风道与红色消防管，柱脚黑黄护角，地面反射从近到远逐渐破碎。 |
| [Sentra SL 实拍](https://www.autoweek.com/drives/a1899286/2014-nissan-sentra-sl-review-notes-1899286/) sedanimg3 | 约 30–40°，室外天光 | 近光灯罩后有分区，侧窗黑边与亮条分开，风挡在掠射角更亮，轮拱内部阴影很深。 |
| [装车近照](https://www.yoojia.com/wenda/878273.html) plate1、plate2 | 近景约 40–58°，散射光，照片只用来观察，不取样做贴图 | 边线比字细，冲压字拐角有圆度，安装件压在边缘。课堂以“示”开头的自绘虚构号牌为识别标记，不复刻照片号码。 |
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

## 侧方停车的视角与动作

- 以[路边平行车位实拍](https://k.sina.com.cn/article_6386131951_17ca4a3ef001003r3h.html)和[上海街道停车案例](https://h5.ifeng.com/c/vivoArticle/v002mehWOrHY0WfGLTz--bnBD-_9rUFgFZVkEDJeR7cQSvX4w__?vivoBusiness=hiboardnews)作环境参考。对照车位分隔线与路缘石的偏距、树冠投影、路面深浅、沿街建筑比例。初版近景井盖边界为方形，反射中的排水口看不出中间栅条，近景镀铬件大面积过亮。重做井盖裁边、栅格与接触阴影，调整天光与亮部。场景按教学需要布置，街区和道具尺寸均为估算。实拍图片不随包分发。
- 观察顺序参考[深圳交警的侧方停车提示](https://www.szpsq.gov.cn/gzcy/ywzsk/jjyw/content/post_8579757.html)及[英国 Highway Code 第 202 条](https://www.gov.uk/guidance/the-highway-code/using-the-road-159-to-203)。用后视镜和直接观察结合，注意行人及车头横摆。在允许停车且周围安全的情况下演示，不能照搬画面中的转向时刻。
- 本课把前后两车外接框布置在相距 7.475 米的位置。教学车后轴按相反的两段曲线及一段斜直线行进，方向盘逐渐转到对应半径 4.02 米的位置，再逐渐回正。起始全景、右前角和收尾机位的垂直视场分别为 52°、38° 和 47°。机位、路宽、曲线半径、0.145 米高的路沿及排水口均为本课假设。对照路线只改变两段弧线之间的直线长度，差值各 0.60 米。
- 测量前后车辆使用外接框，放大图的虚线表示框线。路沿检查四轮在路沿顶高处的保守矩形截面。示意未考虑胎肩圆角、挤压或上路沿行为。左右镜壳只在相邻侧面有重合风险时另计。借助 `tests/lesson_oracle.py parallel` 独立按 360 Hz 控制样本积分，检查前后车、轮胎、镜面光线和各分支实际最近点。该检查验证程序是否按指定几何运行，无法度量实车误差。

## 狭窄车位向右驶出

实拍参照包括[靠柱车位](https://chejiahao.m.autohome.com.cn/partner/yidian/article/4681765?pvareaid=6832061)与[两辆车门之间的空间](https://tw.stock.yahoo.com/news/%E3%80%8C%E6%98%8E%E6%98%8E%E7%AE%A1%E5%A7%94%E6%9C%83%E7%A6%81%E6%AD%A2-%E5%8D%BB%E8%B6%8A%E4%BE%86%E8%B6%8A%E5%A4%9A%E7%A4%BE%E5%8D%80%E8%BB%8A%E4%BD%8D%E5%A4%96%E7%A7%9F%EF%BC%9F%E3%80%8D3%E7%A8%AE%E5%A4%A7%E6%A8%93%E5%81%9C%E8%BB%8A%E4%BD%8D%EF%BC%9A%E5%8F%AA%E6%9C%89%E5%AE%83%E8%83%BD%E7%A7%9F%E5%94%AE%E4%BB%BB%E4%BD%95%E4%BA%BA-010302827.html)。留意灯带、邻车后视镜的外伸、车窗暗部与车顶高光。使用与首课相同的地库，左右邻车偏向内侧，车位中心间隔 2.64 米。第一镜垂直视角 44°，左前角和驶出检查均为 49°。所有间距、曲线半径和机位均服务于这次模拟，不能用于推定实车打方向的时刻。起步前留意行人和左右来车，转弯与出库盲区参考[深圳交警](https://szjj.sz.gov.cn/m/YD_JTAQ/YD_AQCS/content/post_4452036.html)及[重庆交巡警](https://pacq.gov.cn/archives/141781.html)。

车体按外接框测量。另对比右后轮投影外接矩形和白车框线，轮心到灯罩的水平距离与这两种净距分别标示。三条路线只改变开始右转前的直行长度，各差 0.95 米。右镜内的白车前轮被保险杠遮挡，改用可直接看到的灯罩作为观察点。以 `tests/lamp-aim.mjs` 对 GLB 的 Golf_Lens 首次相交点复核，`tests/lesson_oracle.py exit` 独立积分计算姿态和各轮滚动，再复核镜面射线与前后车外接框。

### 小区内直角弯

- 入口车外机位参照[苏州中茵星墅湾](https://suzhou.anjuke.com/community/view/371246/jiedu-649/) 和 [上海余姚路小区道路](https://www.ciac.cn/pd.jsp?fromColId=2&id=251)。实拍约 55–72° 水平视角，阴影边缘柔和，石材接缝短且不重复，路侧交通柱有金属底座和反光带。对应本地研究副本 reviews/32/reference/1.pic、3.pic。
- 低机位及驾驶员视角观察[大湖山莊街 148 號路口铺装](https://dot.gov.taipei/pedestriansafety/News_Content.aspx?n=297FC90BA5CC0FE0&s=5FC63A4B64F47CE9&sms=8690AFBED239589C) 和 [上海普陀小区道路](https://news.xinmin.cn/2024/09/27/32744371.html)。估计水平视场 64–79°，漫射天光叠加受树影切割的日光，墙脚积灰、栅栏竖杆、沥青色斑、石材路沿和绿化退让。来源 5.pic、8.pic，均只作观察，包内不使用照片。
- [道路交通安全教学大纲](https://www.gov.cn/zhengce/zhengceku/2022-03/25/5681411/files/8487d1d0751a4bbd950916cabd7f4827.pdf#page=27)用于核对转向、内轮差和观察要点。本案是人为构建的空场教学几何，内侧边线离两段车道参考线各 1.98 m，围墙内沿距参考线 2.43 m，路沿高 145 mm。无路面坡度。车轮取路沿高度的轮胎截面，墙面取车身外接框；不计算爬上路沿或悬架压缩。绝不能把转向位置或反光带当作通用安全条件。

### 窄路掉头

- 园区入口用[东莞裕同厂区道路实景](https://www.job5156.com/comp/vOViIESuyJ4A-hmGoUcpTg)作沿街参考。实拍估计水平视场约 68°，左侧连续开窗预制墙板，另一侧是绿网、乔木和有路缘的绿化退界。道路有轮印与局部修补。未复制其车道线和路权。
- 靠近装卸台的机位参考[卷帘门及立面金属板](https://www.crockercladding.co.uk/services/double-skin-cladding)和[West Park 工业园装卸台](https://www.realcommercial.com.au/leased/property-west-park-industrial-estate-18-foxley-court-derrimut-vic-3026-502406846)。前者约 58°，后者约 78°，阴影里有冷色天空补光，金属包边、雨棚支柱、护栏与墙基处都有纵深。仅查看，原图在 reviews/33/{reference,dock/reference}，无图片入包。
- 演示用封闭空地，两实体边界 x = −4.52 与 4.17 m，以车身外接框作保守预判。减小或增加倒车弧长 1 m，保持转弯半径和转向输入过渡的路程，算出最后左转补足朝向所需的弧长。先停稳、观察周围、确认后再倒车，实路还需看禁令、路权和风险位置，见[《道路交通安全法实施条例》第四十九、五十条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_92d27a3736be4585af2357930349374c.html)。不将示范当成考试路宽或固定动作。

### 地库坡道与坡顶视线

- 驶入阳光的纵向机位研究[基辅地下停车场出口](https://setam.net.ua/auction/581385)和[上海地库入口](https://static.zhoudaosh.com/1BB8547FE7A4F0A018694F43A2E1E7542DB23A8ADE777B91F08CA9F7B3653AA4)。室内混合天光，室外侧墙漫反射，估计水平视角分别 50–65°、70–82°。保留低矮导墙、金属护栏、连续铣槽和立面色带。研究图在 reviews/34/ramp/reference/0.pic 与 reviews/34/reference/10.pic。
- 墙脚和路面材质研究[仙台本町地库](https://officee.jp/detail/4089/232687)及[东京驹场地库](https://cowcamo.jp/%E6%9D%B1%E4%BA%AC%E9%83%BD/%E7%9B%AE%E9%BB%92%E5%8C%BA/%E3%81%93%E3%81%93%E3%81%8C%E7%A7%81%E3%81%AE%E6%9C%80%E9%81%A9%E8%A7%A3pt2/report)。估计水平视角 68–80°，混凝土板缝和泄水痕、入口树影、深部亮度衰减。照片不随包分发。参考[上海虹口坡道改造记录](https://www.shhk.gov.cn/xwzx/002008/002008040/20230618/082d96b9-09a8-438a-9840-58e3ce382630.html)核对墙体、排水沟、表面磨耗和灯具的空间关系。
- 场景取坡度 13.5%，半径 29 m 竖曲线过渡至平地，车道两面墙相隔约 4.2 m。坡道上端至白线近沿 9.98 m，闸杆投影近沿 11.36 m。全是教学设定，未按某个真实车库测绘。以[沈阳市住宅设计指导资料第 60 页](https://jw.shenyang.gov.cn/zwgk/fdzdgknr/zcjdd/zcjd/202508/P020260119853861621620.pdf#page=60)的出口通视、缓冲和排水概念检查布置。观察路口、确认能够安全通过再行驶的原则对照[英国 Highway Code 第 170 条](https://www.gov.uk/guidance/the-highway-code/using-the-road-159-to-203)，不引用其路权规定作为中国交通规则。
- 给定上坡减速计划、最后一段 0.64 m/s 和 2.2 s 匀减速时间，只改变最后一段制动开始时刻。算的是几何运动和水平停车余量，未推断轮胎附着力、制动系统响应或特定车辆坡起能力。前后轮中心在路面法向偏置圆弧上，轴距刚性约束。眼点高度和前后位置参与计算，scripts/cowl.mjs 提取真实三角网格每隔 1 cm 的横向截面，求眼点正前方到白线的视线与车头上缘及坡面的关系。盲区色块在中轴线外按简化的风挡边界外推，未建模驾驶者侧身或光照对辨识的影响。

### 单侧停放车辆前的会车

- 接近遮挡处时的驾驶位采用[长沙雨花区居民街巷](https://www.sohu.com/a/747172432_120914498)、[兴国居民区支路](https://jx.ifeng.com/c/8aiv3aflVK7)的天光、单侧停车、两边绿篱与起伏不齐的树荫。参考原照片分别约为 53–61°、68–78° 水平视场。车外低机位参考[南平四鹤街道小区实拍](https://www.npypnews.com/2025-04/21/content_2201041.htm)，估计约 70°，深色沥青、挡墙、树干下方白漆、浅石材路沿和路肩黄线。只用于造型研究，原图编号 reviews/35/reference/{1,3,6}.pic。
- 学习条件按照[《中华人民共和国道路交通安全法实施条例》第四十八条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_92d27a3736be4585af2357930349374c.html)设为无中心隔离设施、无中心线的道路。本车还没有进入障碍路段，白车一侧无障碍并已靠近。不能把这里的等待顺序套到已进入障碍路段的车辆或有信号指挥的路口。道路为教学设定，净宽 5.516 m。

### 左侧盲区与变更车道

- 外镜和中镜的相对位置参考[同一辆车在三个镜片中的实拍](https://baonghean.vn/en/cach-chinh-guong-de-thoat-diem-mu-khi-lai-xe-o-to-10141536.html)，红色镜壳与后方车辆的光照参考 [RAC 实拍](https://www.rac.co.uk/drive/advice/road-safety/15-simple-things-you-can-do-as-a-driver-that-could-save-a-life/)，镜框边缘车影与街景尺度参考[车家号行车截图](https://chejiahao.autohome.com.cn/info/9944820)。估计原片水平视角约 48–73°，采用漫射日光、略偏冷的前挡反光、窄缘留出车身。可见扇区的对照参考[教练示意图](https://drivinginstructorblog.com/q-when-do-i-have-to-shoulder-check/)，不照搬扇区宽度。照片和图解只在本地评审，不包含在网页中。
- 安全讲解依据[深圳交警的变道观察提醒](https://szjj.sz.gov.cn/m/YD_ZWGK/YD_QT/YD_YJGL/content/post_11114278.html)与[变更车道不影响相关车道正常行驶的要求](https://szjj.sz.gov.cn/m/YD_GZCY/YD_YWZSK/YD_JTWF/content/post_11166556.html)，回头补看参考[安大略省驾驶手册](https://www.ontario.ca/document/official-mto-drivers-handbook/changing-positions)。只在封闭的同向车道演示。镜片曲率、调镜、坐姿、遮挡和相对速度都影响画面，切勿从镜内面积或示范时间推断实车可以变道。

### 高速入口汇入

- 境内主线航拍参考[江门开平市政府](https://www.kaiping.gov.cn/kpszfw/xwdt/tpxw/content/post_2827413.html)、[大广高速龙南段](https://app.lnrmt.cn/webDetails/news?id=13914283&tenantId=311)，水平视场估计 48–70°。留意铺装色差、中央隔离带、路肩连续波形护栏、路外树丛明暗与远山空气透视。另参考接近驾驶位高度的[路上实景](https://hk.aboluowang.com/2021/0918/1648328.html)及高机位的[匝道照片](https://www.newton.com.tw/wiki/%E9%AB%98%E9%80%9F%E5%85%AC%E8%B7%AF%E5%8C%9D%E9%81%93)，约 61–85°，车顶高光、虚线开始处和视野边缘的消失点。只作视觉参考，无图片入包。本地编号 reviews/37/reference/{3,5,8,9}.pic。宽 3.75 m 的直线平坡教学车道和加速段系设定，未复刻实际路段、测速记录或道路线形标准。
- 交通条件限于中国大陆高速入口、天气良好、标志允许、无临时管制。依据[《道路交通安全法实施条例》第七十八至八十条](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_92d27a3736be4585af2357930349374c.html)，从匝道进入需打开左转向灯并避免妨碍主路上正常行驶的车辆。本例车速低于 100 km/h，前后已处于同车道时，与前车距离不得少于 50 m。该数字是此条件下的下限，无法单独判定汇入安全。示例时距为车身间净距除以后车速度，不作为统一变道门槛。
- 模型参考 [Beal，Stanford，车辆横向状态与线性化轮胎力](https://ddl.stanford.edu/sites/g/files/sbiybj25996/files/media/file/2011_thesis_beal_applications_of_model_predictive_control_to_vehicle_dynamics_for_active_safety_and_stability_0.pdf#page=41)。本例仅模拟平顺转向、小侧偏，无紧急操纵、低附着或极限制动。纵向速度预先给定。质量 1340 kg、横摆转动惯量 2270 kg·m²、质心至前轴 1.10 m、前后轴侧偏刚度 80 和 88 kN/rad 都是演示估算。与车型尺寸依据分开，不能据此评估实车性能。

### 楼顶车场的两种后悬

- 车尾侧面取景参考 [MotorTrend 同代 Sentra](https://www.motortrend.com/news/nissan-senior-vice-president-2016-sentra-will-be-almost-all-new) 及[汽车之家 2021 Golf 280TSI Pro](https://www.autohome.com.cn/cars/imgs-871-46898-1-8392/6244228.html)的实拍。摄影估计水平视场 30–52°。核对后轴相对尾灯和保险杠的纵向位置、后柱、车顶、后备厢轮廓。分析使用正交侧投影与俯视，尺寸以数据表为准。外观模型的地区版本和轮圈配置不同。
- 三厢采用上文 B17 数据，后悬 1015 mm。两厢采用[大众牌 FV7144MBDCG 车型公告](https://www.17vin.com/gonggao/138615/FV7144MBDCG.html)，按[工信部第 349 批车型公告转载](https://zc.cn-truck.com/gonggao/246338_FV7144MBDCG)及[中国版第八代高尔夫产品手册](https://autocatalogarchive.com/wp-content/uploads/2023/05/VW-Golf-2021-CN.pdf#page=10)交叉核对。长、宽、高 4296、1788、1471 mm，轴距 2631 mm，前后悬 884、781 mm，前后轮距 1535、1510 mm。两车后悬相差 234 mm。车轮载荷半径和转向比按课堂估计，三厢车驾驶位不用于两厢车的镜面判断。
- 室外车场参考 [Hamilton Centreplace North](https://nzl.sika.com/en/projects/local-references/Centreplace-North-Hamilton.html) 和[尼崎 Q’s Mall](https://qs-mall.jp/amagasaki/faq/detail/16)，原片水平视场估计 60–80°。参考浅灰耐磨地坪层、日光下的橙黄标线、楼顶设备和女儿墙，停车场尺寸与排布为虚构。实拍研究件仅留在本地 reviews/38/reference，网页不包含参考图片。
- 以平行于车身纵向的后轴中心到车身最后端投影量后悬。车身与壁面平行摆正且处于同一后轴位置时，车尾至垂直墙的净距相差一个后悬差。车尾带外挂、斜停、墙面突起和真实车体轮廓都会改变结果。不以压线、碰墙或照抄邻车轮位作为泊车方法。倒车观察要求见本页样板课安全资料。

### 窄路会车的高位观察

- [深圳宝珠花园](https://zhuhai.leyoujia.com/xq/detail/1632.html)、[南贸市场综合楼](https://shenzhen.leyoujia.com/xq/detail/9674.html)与[馨荔苑](https://shenzhen.leyoujia.com/xq/detail/5622.html)的楼群实拍用于核对高机位所见的天台边墙、梯间、通风设备、树冠和庭院步道。斜俯照片水平视场估计 50–78°，漫射日光，教学画面用正交投影保留两车间距。屋面设备位置、尺寸及种植为场景估算。地面高差、路缘线和车辆尺寸另按会车课程数据。研究件仅留在本地 reviews/40/reference，素材不随包分发。

### 三厢车后部近景与组合灯

- 取景对照 [Times Union 的 2014 Sentra SL 后侧实拍](https://www.timesunion.com/news/article/Seasoned-Sophomore-2014-Nissan-Sentra-SL-5718490.php)。日光下的斜后方，估计水平视场 32–50°。对照行李厢盖斜面、镀铬饰条、牌照支架与左右两段灯体的接缝。车型地区与配置有差异，课堂用虚构教学号牌。
- [外侧灯体背面和固定点](https://www.ebay.com/p/1222240428)、[替换件反射碗和配光纹路](https://www.ebay.com/itm/376778429868)为商品图，柔光箱，局部视场估计 16–38°。用于分析红色上下分区、中部透明灯带、反光腔和横向棱纹。几何尺寸取自课堂车辆网格，灯腔布局、色温和亮度为视觉估计，并未根据实车光度曲线标定。参考图仅留作本地对照，未用作纹理，不随包分发。

后窗高位灯按课堂模型的 242 × 15 mm 灯面和上沿遮光罩估计。实时画面用相机光线与灯面求交，保留后窗反射。验收对照为楼顶车场 F170 与 F203、会车 F595 与 F1056，同车同机位分别检查制动和松开。像素对照只衡量画面可读性，不能用于推算实车亮度。
