# 明珠漫步 3.119.0 · 合肥的站场、港航与游园

工具列表内的名称为「明珠散步 · 合肥开放街区」。这次沿用合肥现有 30 × 30 公里底图。游戏内打开「地点与菜单」，搜索下面的地点，选中地图标记并前往。进入场馆、乘坐和下车用 F 或屏幕上的交互键。上火车后按 V 或点「视角」，依次切换车厢或司机室、车外跟随、线路前视，再按一次回到车里。游船和园区观光车在内部和跟随镜头之间切换。拖动画面可以环顾。

| 推荐从这里开始 | 到达后可以做什么 |
|---|---|
| 骆岗机场 T2 | 在三层值机并托运，安检后去二层 B 区搭廊桥。也可以直接从「航班与楼层」选一个已靠泊航班。想坐摆渡车，去一层 C 区 |
| 合肥西站 | 看银色折板屋面、站前广场。进站后看顶棚、花瓣柱和大屏，直行检票去 1A 站台。停车开门后上车，可走进相邻车厢、坐下、返回 |
| 合肥南站 | 从北进站口通过安检，上二层候车，按发车阶段从 12A 下至站台。返回后可从 B1 到达层换乘地铁 |
| 合肥站、合肥北站 | 前者为普速客车，后者为货场。货场可从司机室看运行速度和区间里程，列车按场景时刻自动往返 |
| 合肥港、派河港 | 从临水的登船处搭港务交通艇，沿河看岸桥、堆场、运输车和作业船，随时可以返回码头 |
| 巢湖、方兴湖、潭冲湖 | 选择带有「游船码头」的结果，分别体验双层客轮、观光艇、画舫。湖上为闭合游线 |
| 合肥融创乐园 | 环园观光车、摩天轮、旋转木马和过山车分别有乘坐点。可中途退出 |

## 五轮改造

### 1　以跑道为基准布置机场

保留旧航站楼、机库与园区。按玩家设定在老机场西侧增设虚构 T2。多机位运行组织参考[虹桥机场](https://www.shairport.com/xwg/info_itemid_19118.html)，中庭、屋面与指廊参考[大兴机场介绍](https://zdzqgw.beijing.gov.cn/zqfw/bjdxgjjc/bjdxgjjcjs/202410/t20241012_3917907.html)与[航站楼结构](https://m.thepaper.cn/newsDetail_forward_4529792)。层高、指廊朝向、登机桥和步行边界共用 `src/terminal-plan.js` 的局部坐标。`terminal-shell.js`、`terminal-fitout.js` 和 `terminal-two.js` 分别生成外壳、室内和乘机流程。

- 中央六边形天窗、八组曲面柱和五条放射指廊。1F 为行李提取和远机位，2F 为登机层，3F 为出发大厅，标高分别为 0、6.8、14.2 米。
- 15 个廊桥位 B01 至 B15，两个摆渡客位 C01、C02，一个货位 C03。17 个客位可在航班面板查看。13 家运营方、9 个机型，包含 C919 和货机。`airport-fleet.js` 将航司和机型配套分组，在兼容的宽体与窄体机位内换序。涂装、注册号、目的地和人数由种子决定。
- `airport-plan.js` 与 `airfield.js` 共用靠泊、登机、推出、滑行、起飞、进近、落地和回位阶段。4 架飞机轮转，间隔 146 秒，一个周期 584 秒。其余飞机补足机坪和候机体验。勤务车、牵引、旅客摆渡与转运共配置 43 个服务单元，按阶段和距离显示。航班号和时间为游戏配置。
- 原跑道长约 2,816 米。西北端延伸 100 米，东南端保留道路空间。新跑道约 2,916 × 60 米。停机时可切换 14 或 32，按 W 加速，到提示速度按 ↓ 抬头，G 收放起落架，H 改襟翼，V 切视角，R 重置。触屏有对应操作。飞行时继续渲染全区底图和分级近景。
- 两向试飞时从端部内约 67 米起步，默认襟翼一档、抬轮速度 65 米/秒。按 0.05 秒步长手动模式滑跑约 834.82 米，离地余 2,014.26 米。自动乘机模式约 838.52 米，余 2,010.56 米。各机型共用游戏飞行模型，数据仅供游戏调校。

### 2　把车站放回实际轨道，再按站房定制

沿用合肥南站的独立地图和出入口。`hefei-south.js` 查找并行轨道之间能连续放下站台的空隙，补充雨棚、盲道、站台和错峰车次。`south-concourse.js` 负责站厅、安检、12A、到达层及换乘。`rail-landmarks.js` 将两座车站分开处理。

| 专项地点 | 实景依据 | 游戏表达 |
|---|---|---|
| 合肥西站 | [站房外观](https://www.thepaper.cn/newsDetail_forward_32288285)、[柱帽设计](https://www.ahnews.com.cn/hefei/pad/con/2025-12/22/565_1635053.html)、[候车厅](https://orientalhefei.zainanjing365.com/siteapp/gdmm/jsp?appscheme=gdmm-heyi&id=103555&method_name=shareJsp&service_name=gdmmArticle) | 银色起伏屋面、倾斜玻璃分格、红站名、站前铺地和绿岛。室内用交织的水滴形采光带、连续曲面柱帽、蓝色导向牌和成排座椅 |
| 合肥南站 | [广场与站房](https://k.sina.com.cn/article_3072036264_pb71b8da802700rfes.html)、[候车厅图集](https://www.gaotieguanggao.com/airport.php?id=24) | 宽檐、开卷形屋面、竖向玻璃格、中轴采光带、吊顶梁格、双面柱牌、候车岛及高架站厅动线 |

`infill/hubs.py` 另生成 11 处站场和 26 处站台或作业面。3 处动车、3 处普速、5 处货运。按有向序号拼接既有轨道，在同一路径上分别计算每节车厢的位置、朝向和坡度。997 段轨道分为高速 223、普铁 368、货运 397、城市轨道 9。段数只统计本底图的运输图层，地铁站与专用南站图另计。车站内采用代表性检票口和往返区间，实际铁路的长途售票、完整跨站时刻和自由驾驶暂未模拟。

#### 站台与站线的实拍对照

- [南站站名牌和桁架近景](https://ameblo.jp/h916-kibiexp31/entry-12957589534.html)、[南站站台与动车](https://www.chinaairlinetravel.com/railway-station/hefei-south/)和[站台黄线](https://www.amap.com/place/B0FFF3K7UZ)用于确定白色圆柱、三角桁架、纵向采光缝、蓝底双语站名和宽黄带的相对位置。12A 下到站台后，两个登车位置按车门中心间距 23.5 米对齐，可沿站台走到站端看邻线和道岔。
- [西站站台实拍](https://www.thepaper.cn/newsDetail_forward_32281337)、[开通当日列车](https://finance.sina.com.cn/jjxw/2025-12-31/doc-inherrsz5410235.shtml)和[站场航拍](https://ah.ifeng.com/c/8pK5QhQ1ZbO)用于区分站房下方和伸出站房的雨棚。中央做成灰色方柱、深梁、条形灯带和绿色导向，外段能看到天空、成排站台和接触网。
- [车头前视](https://news.sina.cn/gn/2026-06-01/detail-inhzwpyp8520055.d.html?vt=4)、[列车出站视线](https://zj.ifeng.com/c/8tXcfox2UEl)和[多股线路](https://www.cq.gov.cn/zwgk/zfxxgkzl/fdzdgknr/zdxm/dtxx/202111/t20211103_9921660.html)用来比较钢轨、轨枕、分岔、跨线架、悬挂和接触线的层次。此处为其他城市的通用构造参考，合肥的行车线路沿项目内测绘底图。
- 站房内由 `rail-yard.js` 在第一次下站台时生成代表性站台、相邻列车和站端。站内的渡线、信号灯用于呈现场景。车外跟随、线路前视和窗外均调用真实游戏世界。列车朝向沿线路切线，原路返回时镜头仍朝向列车原车头。站内布局、站台号、车次和线路调度为游戏编排。
- 南站采用底图 `666132433:0` 到发线，经 `666132432:0` 的共用节点接回东端，单程约 851 米。西站使用 `1282885208` 所在的相邻到发通道。外景按连续的股道间距放站台，西站与合肥站将各站台沿长度切 16 个横断面，根据两侧轨道留出车体空间，再布置站端横跨。`qa-auto/transport-forms.mjs` 检查可用净宽、线路连续性、站端横架及往返里程。

### 3　水域、岸线和港航

定制[合肥港南淝河港区](https://finance.sina.com.cn/jjxw/2023-09-07/doc-imzkwuqy7923505.shtml)的橙色岸桥和[派河港作业区](https://ah.ifeng.com/c/8SNIsq949VF)的红色岸桥。两港各配置 4 台岸桥和 9 辆工作车，堆场、库房、龙门吊、靠泊船和沿河作业船按岸线朝向排列。其余湖泊泊位借鉴[巢湖客运设施](https://k.sina.com.cn/article_5228072440_1379e0df800100y7ob.html)的浮桥、雨棚与登船口。

- `harbour.js` 从 521 个补充水面和 170 处岛屿轮廓生成场景，保留内孔。与已有河段相交处使用 `riverMask` 排除重复水面。外围近景水面与地面使用相同网格折线，船首尾取样计算姿态。
- 2 条港区游线、2 条货运航道及 11 条湖泊游线均以打包岸线检查。游线中心离岸最低约 9.05 米，货运约 24 米，湖泊约 28.46 米。另有 10 处环境栈桥。岸线和游览路径为游戏简化数据，不能用作通航资料。

### 4　按地块组合公园和游乐园

`regional-park.js` 按城市公园 362、花园 54、湿地 35、儿童场地 9、主题园 3 分组。扣除已保护场地、建筑、道路、轨道和水面后，按可用净空组合步道、座椅、亭廊、灌木及区域树种。463 处中有 175 处具名且空间充足的体验入口，其中 150 处支持观光车、25 处设休息区。融创乐园、祥源花世界和瓜牛童心田园使用游乐组合，尺寸和配色随场地变化。参考[融创乐园设施](https://www.klook.com/zh-CN/activity/43476-he-fei-sunac-land-admission-ticket-he-fei/)，项目配置由游戏生成。

### 5　共用车船、材质和视角

[动车实物](https://www.ap-jinlong.com/gaoduanbolianli/)、[电力机车](https://www.loco-info.com/view.aspx?id=13313)、[内河货船](https://jasi.just.edu.cn/2022/0304/c6693a302501/page.htm)、[港作拖轮](https://www.marinelink.com/news/new-tug-built-port-shanghai-484743)和[双层游船](https://zcccool.cn/2023/11/19/%E5%B7%A2%E6%B9%96%E5%A7%A5%E5%B1%B1%E5%B2%9B/)提供形体和配色参考。照片只用于观察。游戏内由立体模型、程序纹理和共享材质绘制，无需下载这些照片。

- `transport-profiles.js` 限制尺寸、车门及泊位，在适配范围内变化车头横截面、窗带、机车格栅、风扇、货车编组、驾驶楼位置、遮篷、雷达和色彩。位置与载具编号构成固定种子，重访一致。
- `vehicle-shell.js`、`rolling-stock.js`、`south-rail.js` 和 `ship-model.js` 让风挡、灯带、涂装跟随曲面。流线蓝、银红、金翼使用不同头型。普速客车配电力机车，货车有集装箱、棚车、敞车和罐车。船型包含集装箱船、散货船、港作拖轮、双层客轮、观光艇和画舫。
- `interior-finishes.js` 和 `hub-kit.js` 共享金属板、搪瓷漆、玻璃、石材、胶地板和座椅织物等材质。客舱、站台、轮廓与门动画分层。`ride-window.js` 可在甲板、列车车厢、司机室与外部跟随之间切换，行程、座位和时间不重置。
- `regional-system.js` 在地面和飞行分别按距离分帧挂载场地，离开释放独占资源。地图可选地点、飞行可见区域与道路连通范围分别计算。外围站点可直接从地图前往，未打通全域自驾。建筑结构、室内尺寸、泊位数量、航班和运营参数均按玩法拟合。

## 复算与检查

数据依赖和顺序见 [infill/README.md](infill/README.md)。更新轨道或岸线后先重跑生成器。只调整模型时从构建开始。

```sh
python3 infill/hub_map.py
python3 infill/hubs.py
python3 infill/verify-hubs.py
python3 build_v3.py
node infill/verify.mjs
node qa-auto/runway-rules.mjs
node qa-auto/flight-physics.mjs
node qa-auto/transport-forms.mjs
node qa_auto.mjs air-hub,hub-ride,flyover
node qa_auto.mjs rail-hub,port-hub,park-hub,hub-places
node qa_auto.mjs hub-fleet
node qa_auto.mjs air-hub,flyover,rail-hub,port-hub,park-hub mobile
node qa_auto.mjs altitude,cover-flight
node qa_auto.mjs rail-doors mobile
node qa-auto/hub-gallery.mjs
node qa-auto/hub-gallery-check.mjs
```

合肥南站 12A 专项复测中，桌面用 F 从 01 车上车。手机模拟在 02 车黄线内推摇杆走到门前，出现「登上 02 车」后上车。运行时切换三种视角，再触发下车，车门保持关闭。折返到站后，玩家回到同一扇门外，横向与登车点相差约 10 厘米。西站等地到达站台时列车可能已经开门，复测按实际开门阶段等候，避免固定延时错过登车。

自动检查通过测试接口定位到入口、检票区等关键点，使用键盘或浏览器触屏事件触发交互，推进游戏时钟并截图。航拍与车型近景使用测试镜头，其他图为实际游戏画面。结果只覆盖抽查地点，不能据此推定每条路都能开车、每个入口均从城里连续步行到达或实体手机性能达标。
