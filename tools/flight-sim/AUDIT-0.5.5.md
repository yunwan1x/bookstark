# 模拟飞行 0.5.5 视觉复核和驾驶舱实测

本次以 0.5.4 为基线，针对 100 个具体视觉问题分别取景。每一项都记录了实景参考、原问题、修改方法及 GPT-6.3 Astra 子代理独立复核意见。修改按部件分批进行，同一份几何或材质修改可能同时改善多个角度。前后画面采用各版本的渲染代码和素材，固定模拟状态、天气、机位、视场角和 1088 × 612 的截图尺寸。保存画面时隐藏游戏界面。图像来自 Chromium 的 WebGL 软件渲染。

这 100 项均通过了针对原问题的改善复核。驾驶舱操作、常规测试以及返修后的复拍均未额外计入。复核范围只覆盖指定取景。远景建筑密度、光照、纹理精度和动画仍有偏差，静帧也不能验证飞行物理或帧率。

## 驾驶舱专项

参照 [747-8I 驾驶舱](https://commons.wikimedia.org/wiki/File%3ABoeing_747-8I_flight_deck_Beltyukov.jpg) 和 [法航 A380 驾驶舱](https://commons.wikimedia.org/wiki/File%3ACockpit_of_Air_France_A380_F-HPJC_%284942537307%29.jpg)，分别调整了驾驶盘与侧杆、顶板拨杆与按钮、面板配色、工作台、脚蹬与反推手柄。两种飞机仍共用部分布局和仪表逻辑，固定内衬中一部分紧固件和细节来自贴图。保留了简化的本场飞管、离线通信和训练场景。不能用于真实飞行或训练认证。

- 屏幕可切换至近景，支持按区域查看中文读数。旋钮可滚动或拖动。两侧局部照明、通风、加热和雨刷独立调节。主警告灯可测试和确认。
- 747 的四个反推手柄及面板按钮共用一个反推指令。A380 仅两台内侧发动机配反推。两型的油门支持联动和分开调节，左右脚刹及方向舵输入独立。
- 初审发现左座留有原贴图的轮廓、灯罩近似常亮、通信面板下方露出跑道。复核又发现 A380 侧杆挡住配平旋钮、桌板标牌被盖。已修正安装位置和遮挡，并复拍。
- 下面的“指令”按控制代码去重，包含 8 种屏幕近景。前视与全舱、左右席的同名开关和手柄重复实例按“入口”分别计数。驾驶盘、侧杆、脚蹬和油门用拖动，其他入口用指针点击。测试逐项初始化到允许执行的模拟状态，检查对应字段、输入轴或机位实际变化。

| 机型 | 指令数 | 1366 × 768 入口 | 844 × 390 入口 | 390 × 844 入口 |
| --- | ---: | ---: | ---: | ---: |
| 747-8 | 128 | 195 | 193 | 178 |
| A380-800 | 130 | 196 | 196 | 177 |

共验证 1135 次。桌面分辨率下逐一操作了每个已注册入口。小屏前视中部分重复入口被裁切或被界面遮挡，切换全舱或近景后，三种尺寸均可操作全部指令。初审发现竖屏断开键过小，已扩大可点击区域，复测短边至少 24 个 CSS 像素。该轮采用真实摄像机投影、样式与浏览器鼠标事件，跳过绘图着色，未模拟真实手指的尺寸或不同手机硬件。

完整 WebGL 场景另行回放。用鼠标检查机长侧配平、导航、标准气压、双通道通信、内话、计时、分屏亮度、仪表近景、主警告、只读锁、脚蹬、A380 折叠桌和雨夜风挡。每款机型另取 13 张截图，含各自的模拟读数和近景。安装包不含验收截图或网络参考照片。

## 复测

进入 `tools/flight-sim`，安装依赖并将 `CHROMIUM` 指向 Chromium 的可执行文件。下列命令依次运行数值与系统测试、离线成品、逐项操作和机位回放。用 `SIM_ROOT` 指定另行解压的 0.5.4 源码目录。复拍前后对照时用相同 Chromium 和视口尺寸。

```sh
npm ci
npm test
npm run smoke
PANEL_RESULTS=../../artifacts/flight-sim/access.json node tests/panel-access.mjs
REVIEW_WIDTH=1366 npm run review -- panel-audit panel-rain
SIM_ROOT=/path/to/0.5.4/tools/flight-sim node tests/visual-audit.mjs before 201-300
node tests/visual-audit.mjs after 201-300
```

## 逐项记录

点击每行第二列查看对应实景参考。部分照片用于比对同类设备或建筑的外观，机场布局和取景未必与模拟器相同。

### 201–225　航站楼、塔台与机库

| 轮次 | 实景参考 | 原问题 | 修改 | 独立复核 |
| ---: | --- | --- | --- | --- |
| 201 | [默认塔台](https://www.ecns.cn/hd/2018-09-11/detail-ifyxtvir0549059.shtml) | 塔台与后方拱顶混在一起，塔颈只有细钢条 | 重塑青绿色圆筒控制层与混凝土托臂，拉开主厅和指廊轮廓 | 复拍塔头为暗青圆筒，斜托臂和下方筒身轮廓已接近赤鱲角近照，较首拍收敛。塔台和主厅仍在同一视线 |
| 202 | [港站拱顶全景](https://arquitecturaviva.com/articulos/el-coloso-flotante-chek-lap-kok-bovedas-sobre-una-isla) | 整组楼顶几乎同宽同高，谷底像平面接缝 | 分区调整拱高，增加天沟、压边和顺坡金属立缝 | 前后两排屋脊已有高低差，浅色包边让拱间凹槽更易辨认。实景屋面沿跨度的分缝更密 |
| 203 | [主厅天窗](https://arquitecturaviva.com/articulos/el-coloso-flotante-chek-lap-kok-bovedas-sobre-una-isla) | 固定阴影范围在屋面留下三角暗区，天窗没有厚度 | 屋面只投射阴影，天窗分段架高，补入基座、中心脊与跨窗压条 | 斜切屋面的三角暗斑消失，天窗分段抬高，银色窄框和中缝从顶面凸出，像真实采光带 |
| 204 | [拱缘桁架](https://www.e-architect.com/hong-kong/chep-lap-kok-airport) | 檐口像贴在墙上的薄片，斜杆只排成单面 | 增加檐边包板、连接节点和朝室内收进的第二道斜撑 | 近看拱缘已有双层收边、分段节点和后排暗色支杆，主斜撑仍比实景平整 |
| 205 | [玻璃候机层](https://www.cathaypacific.com/cx/en_CA/inspiration/hong-kong/travel-guangzhou-hong-kong-international-airport.html) | 近看每扇大窗都映出相同水平暗纹，缺少候机厅纵深 | 玻璃后分两层投影座席、栏杆、柱网和灯槽，随观察角改变相对位置 | 透过山影反射能辨出明暗柱网与横向灯槽，玻璃有内外之分。静帧不能确认座椅视差 |
| 206 | [夜间候机厅](https://fpf.ccidahk.gov.hk/sc/location/detail.php?id=241) | 夜间长条白块浮在窗前，候机照明过于平均 | 灯条移入层板下缘，错开各区亮度和色温，保留透视内灯 | 旧图悬在窗前的粗白块消失，各层灯带亮度、冷暖有差别。比夜间实拍缺少旅客剪影 |
| 207 | [主厅端墙](https://www.re-thinkingthefuture.com/rtf-design-inspiration/a2058-hong-kong-international-airport-by-fosterpartners-most-ambitious-construction-of-the-modern-times/) | 端墙只有重复斜撑和玻璃格，首拍标牌上缘被檐口挡住 | 增设楼层腰线和首层雨棚，将机场识别带下移 1.63 m 避开檐口 | 复拍檐下蓝色识别带完整露出，英文机场名可读，玻璃与下层白色雨棚分离。参照中端墙撑杆层次更多 |
| 208 | [下层服务入口](https://gino8886.pixnet.net/blog/post/287472568) | 廊桥之间的地面服务门挤在一张楼面纹理里 | 设置实体卷帘门、警示门柱、检视窗、服务标牌和门顶挑板 | 服务卷门有警示条、观察窗和小黄牌，入口比平纹门容易找到。真实机坪服务道旁还有立柱保护和路面字样 |
| 209 | [侧廊纵深](https://www.e-architect.com/hong-kong/chep-lap-kok-airport) | 登机指廊与主楼拱高相似，楼层边缘只有两条细线 | 降低次级指廊起拱高度，层间加深阴缝和外挑板，增设幕墙次龙骨 | 同一排登机桥上方拱顶明显压低，玻璃间白边和阴影带串起楼层，侧廊与主楼已有主次 |
| 210 | [卫星厅屋面](https://www.f-pov.com/portfolios/north-satellite-concourse-hkia-hong-kong/) | 远端候机厅重复主楼拱顶和整条蓝色屋顶贴片 | 改用低拱和纵向设备带，成组间隔布置顶窗与外檐遮阳 | 连片深蓝天窗改成断开的窄条，远厅轮廓降低。顶视能看出屋面分区，无法核实设备细部 |
| 211 | [羽田航站楼](https://www.tokyo-airport-bldg.co.jp/recruit/group/project/index.html) | 羽田照搬香港拱顶轮廓，缺本地航站楼识别 | 采用低坡屋盖、白色水平遮阳和双面 Terminal 2 标识 | 羽田屋盖由连拱变为近乎水平，横向白带接近当地航站楼。这个角度未看清 Terminal 2 字样 |
| 212 | [羽田指廊](https://travelweekly.com.au/ana-moves-sydney-services-to-tokyo-haneda-airport-terminal-2/) | 黄昏玻璃与深色屋盖连成一片，缺乏层次 | 羽田长廊按楼层设置外挑白色窗带和深色下沿，减少拱形重复 | 日落下层间白檐把长廊玻璃分成两层，靠机坪一侧立面更接近羽田实拍，窗内亮度仍低 |
| 213 | [夜间航站群](https://s.response.jp/article/2017/01/16/288520.html) | 夜间上空只见黑色连续天窗，楼内光与屋面脱节 | 选择性点亮分段采光窗，分成冷暖两种区域并保留熄灯段 | 近处天窗能看出一暖一冷和熄灯段，屋盖不再全黑。实景灯光通过玻璃外溢更柔和 |
| 214 | [塔楼管制席](https://www.hkiaacademy.com/en/our-programmes/air-traffic-management/professional-courses/atcs1905_search_and_rescue_coordination.html) | 塔窗偏黑，首版青绿过饱和且设备屏幕像装在外墙 | 玻璃改为低饱和蓝绿反射，嵌入双压条和遮檐，屏幕微光置于玻璃着色层 | 管制层窗框增设上下压条，复拍透过青灰玻璃能看到桌面和屏幕后缘。真实塔头窗格的色差更丰富 |
| 215 | [管制室夜景](https://www.ecns.cn/hd/2018-09-11/detail-ifyxtvir0549059.shtml) | 夜景窗外细白光条无承托，控制层与设备层同色 | 区分上层操作席微光和下层设备暖光，降低玻璃整体自发光 | 夜景复拍上层是暗青玻璃和一排带边框的白屏，下层透出褐色室光，控制区分层明显。小屏布置仍过于等距 |
| 216 | [塔顶通信设备](https://www.ecns.cn/hd/2018-09-11/detail-ifyxtvir0549059.shtml) | 塔顶仅有中央球罩、箱体和直杆，边缘天线在近景被裁切 | 补多方位碟形天线、俯仰支架、馈源，将一副天线置于内圈屋面 | 复拍正面完整露出一支碟形天线、馈源和双脚支架，外缘还能辨认其他方向的天线。细杆和线缆密度仍低于塔楼近照 |
| 217 | [塔身检修带](https://structurae.net/en/structures/chek-lap-kok-airport-control-tower) | 塔身过度收尖，纵向接缝和环缝悬空 | 按缓收分段重建筒壁，检修梯带和水平接缝随实际半径贴合 | 锥形塔身变为缓收直筒，横缝和检修带沿壁衔接，塔顶斜托与实景同向。未能确认梯级 |
| 218 | [塔台裙房](https://structurae.net/en/structures/chek-lap-kok-airport-control-tower) | 塔楼裙房与机务区墙面相同，没有办公入口 | 设置管制楼门厅、三樘玻璃门、连续遮雨棚和双侧压顶 | 裙房有连续深色雨棚、管制楼招牌和分格玻璃门，像独立办公入口。参考照片未展示同角度门厅 |
| 219 | [羽田塔楼](https://commons.wikimedia.org/wiki/File%3AControl_Tower_of_Haneda_Airport_%E7%BE%BD%E7%94%B0%E7%A9%BA%E6%B8%AF%E7%AE%A1%E5%88%B6%E5%A1%94_-_panoramio.jpg) | 羽田与香港原来共用塔楼造型和天线 | 独立圆柱塔身、上下设备环廊、窄顶外倾玻璃和低矮避雷针 | 细直筒、双环设备层和小型外倾管制席与羽田塔实拍吻合，塔高相对周边建筑仍偏低 |
| 220 | [维修机库正面](https://www.haeco.com/en/about/history) | 机库沿用两层写字楼纹理，首拍新开口内侧太暗 | 设置蓝色门楣、双侧滑移门和真实开口，补齐内部桁架与漫反射墙面 | 正面已换成蓝门楣和宽幅滑门。复拍可从开口看到横梁、后墙及侧墙窗格，库内仍较空，缺少实景检修架 |
| 221 | [机库屋顶](https://craft-group.com/project/haeco-hangar-2/) | 机库屋顶是平整条带，缺少屋脊受力及排水细部 | 沿屋面增设压边、成组横肋、双排窗框与两侧排水槽 | 近处机库双列顶窗已有细框，屋面横肋与侧檐显形。相比维修区航拍仍少风管设备 |
| 222 | [机务区办公楼](https://www.stattimes.com/air-cargo/cargo-operations-at-hkg-will-be-disrupted-by-super-typhoon-ragasa-1356564) | 办公楼是重复蓝灰盒体，缺入口与框架 | 按开间加层间水平遮阳、角柱、入口玻璃门厅、蓝色挑棚和识别牌 | 蓝色入口挑棚、角柱与横向遮阳打断原来连续的玻璃盒子，实景同类楼的幕墙变化更丰富 |
| 223 | [维修区夜班](https://www.haeco.com/en/about/history) | 夜间小库房类似办公楼，首拍门内全黑 | 露出内跨梁和高位灯，补内墙回光、后窗及门口警戒条 | 复拍能透过窄库门辨出顶灯、横梁和后墙的明暗格，黄黑警示柱把两侧门框分开。比真实夜班缺少工具与检修设备 |
| 224 | [货运仓库](https://www.aviationbusinessnews.com/cargo/sustainability-a-much-wider-issue/) | 长条货运库没有装卸分区和车辆停靠界面 | 加入成排货台、护栏、缓冲台、连续蓝色卸货雨棚和侧檐 | 长墙短边已有四组货门、黄黑防撞区和整条蓝篷，分区可读。与真实货站相比缺泊位车辆 |
| 225 | [羽田维修区](https://4travel.jp/travelogue/12031442) | 羽田远端库区屋顶平铺，四周缺少檐口与设备轮廓 | 平屋面增加四边女儿墙，坡屋面增加纵横分缝，区分库房和办公体量 | 前景机库坡顶出现成排分缝，右侧办公体与远库有亮色围边。羽田实拍有更多双坡编组、彩色屋面和附属建筑 |

### 226–250　停机坪与地勤设备

| 轮次 | 实景参考 | 原问题 | 修改 | 独立复核 |
| ---: | --- | --- | --- | --- |
| 226 | [早班摆渡车](https://commons.wikimedia.org/wiki/File%3AAir_China_Cobus_3000-144_%2820180628095032%29.jpg) | 摆渡车正面直立，前窗和车灯都是纯色方块 | 车身转角收边，风挡后倾，画出雨刷、反光、路线牌和灯组分格。 | 车头有独立路线牌、反光和灯罩，前脸仍偏平，暗玻璃下雨刷对比度较弱。 |
| 227 | [车门与乘客窗](https://commons.wikimedia.org/wiki/File%3AMM_e.Cobus_3000_01e_Milan_Malpensa_2024_%2801%29.jpg) | 左右车轮压住乘客门下缘，缺少踏步和轮拱 | 重排两根车轴避开三处门位，增加轮拱和防滑踏板，内壳收窄避免遮挡门皮。 | 两根车轴移至三道门之间，门下踏板和弧形轮拱互不遮挡。 |
| 228 | [夜班接驳车](https://commons.wikimedia.org/wiki/File%3ASAS_Cobus_3000_Sharjah_2025_%2802%29.jpg) | 夜间车尾仿照车头，后窗及车门照明难辨 | 用后舱通风栅和反光带区分车尾，分出红黄尾灯、门顶照明和外侧示廓灯。 | 正式夜景车尾换通风栅与分色尾灯，三个门顶灯可见，预拍白板挡门已消除。 |
| 229 | [保障货车驾驶室](https://commons.wikimedia.org/wiki/File%3AGoldair_Handling_airport_catering_truck_at_Chania_Airport.jpg) | 保障货车前脸和侧窗连成黑色方块，缺少驾驶室分界 | 按前倾车头分设斜风挡、侧窗立柱、雨刷、后视镜架、进气格栅和车门踏步。 | 后倾前窗、立柱、后视镜和双格栅均能辨认，驾驶室内部较暗。 |
| 230 | [货厢尾门](https://commons.wikimedia.org/wiki/File%3ATransAsia_Catering_Services_Truck_in_Songshan_Airport_20111124.jpg) | 货厢成光滑立方体，尾部没有装卸入口 | 为厢体补横向板纹和服务标识，尾部加入对开门、独立锁杆、把手和反光警示带。 | 双开门锁杆、把手与板纹清楚，复拍车尾黑黄带已呈等距斜纹。 |
| 231 | [行李拖斗列](https://commons.wikimedia.org/wiki/File%3ADelta_baggage_carts_on_tarmac_LAX.jpg) | 拖斗侧面是整块黑色平板，拖杆未接近下一节 | 添加带褶皱的遮雨篷布、纵向系带、两端格栅和加长的低位牵引杆。 | 三节拖斗有竖带、篷布暗褶和端部横栅，连杆位置可见，角度未展示全部连接点。 |
| 232 | [低身行李牵引车](https://commons.wikimedia.org/wiki/File%3ACharlatte_America_CFB2000_electric_baggage_tractor_United_ramp_SFO_L1180256.jpg) | 低身牵引车与货车共用平头，配重舱和前保险杠缺少辨识特征 | 驾驶室侧面分出门缝与扶手，后部收成有散热格栅的配重舱。保险杠和车侧按实际长宽比铺设黄黑斜纹。 | 低身配重舱、扶手和散热栅可见，前杠及车侧斜纹已恢复角度，车尾牵引销受视角限制。 |
| 233 | [轮胎接地点](https://commons.wikimedia.org/wiki/File%3ABaggage_Tractors_%28London_Stansted_Airport%29_in_2025.01.jpg) | 牵引车轮廓有明显折角，车轮像两层无细节的圆片 | 轮胎改用 24 段并收圆胎肩，轮面绘制通风孔、轮毂圈和紧固件，增加胎底局部阴影。 | 轮毂孔、螺帽、圆胎肩与贴地底影可辨，车侧警示条复拍消除了水平拉伸。 |
| 234 | [机务待命区](https://commons.wikimedia.org/wiki/File%3AJet_bridge_Airport_Cologne_Bonn%2C_Terminal_2-7171.jpg) | 待命区虽有停车线，各车位没有编号或缓冲区标记 | 在设备位端部加入泊位编号、车道一侧斜纹隔离带，给车顶增加空调栅和配重舱散热板。 | 设备位编号与黄线斜纹在俯视图清晰分区，车顶散热格栅辨识度提升。 |
| 235 | [油罐车泵箱](https://commons.wikimedia.org/wiki/File%3AFuel_truck_at_Zurich_International_Airport.jpg) | 油罐下方黑箱没有泵阀和读数表，罐体缺少油品识别 | 在低位服务箱增加仪表面板、阀门和踏杆，加上燃油品名和警告标牌。 | 燃油标示、三个表盘和阀柄已替代黑箱，车体粗略程度仍高于实景。 |
| 236 | [燃油车尾部](https://commons.wikimedia.org/wiki/File%3AFuel_tanker_refuelling_at_Seville_Airport.jpg) | 罐体截面折线明显，尾部只剩一架孤立爬梯 | 将罐体圆周提高到 32 段，重建步道护栏、支撑、尾梯、挡泥板和后部警示条。 | 拉远复拍后尾梯、步道护栏和尾杠警示条均在画面内，罐身高光过渡自然。 |
| 237 | [廊桥回转塔](https://commons.wikimedia.org/wiki/File%3AJet_Bridge_at_Terminal_2A_at_CDG_2.jpg) | 登机桥旋转接头像一块方形白盒，塔脚与桥身未区分 | 采用分层圆柱式回转筒，配外壁立肋、底座、轴承圈、斜向过渡和警示柱。 | 回转筒分层、外壁肋、轴承圈与黄黑防撞柱清楚，桥塔不再是方形墙体。 |
| 238 | [登机桥固定段](https://commons.wikimedia.org/wiki/File%3AJetwayAtVancouverBC.jpg) | 固定桥把整排窗、桁架和墙板画在同一平面 | 在玻璃外增加实体窗框、檐口和腰线，地板下沿配置平行管路。 | 窗竖框和凹进玻璃已有纵深，桥下管线受视角限制不明显。 |
| 239 | [伸缩通道](https://commons.wikimedia.org/wiki/File%3AAirport_Passenger_Boarding_Bridge.jpg) | 活动廊桥三段只用单一灰线分界，伸缩层次不清 | 给每段外框添加凸起滚轨、伸缩搭接条、顶部纵轨和压板。 | 三段桥身搭接错台、竖向压条及顶轨可辨，前后玻璃色差较小。 |
| 240 | [廊桥行走支架](https://commons.wikimedia.org/wiki/File%3ATerminal_F_Jet_Bridge_at_PHL.jpg) | 行走支架由两根方柱接入黄色方块，未表现升降关系 | 分出滑柱和外筒、限位套、油管、联梁和带斜纹的驱动箱，调整两轮间距。 | 升降套筒、联梁和双轮驱动箱与地面站位明确，背景前起落架未穿插。 |
| 241 | [接机口密封罩](https://commons.wikimedia.org/wiki/File%3AJet_Bridge_at_Gate_E15_Boston_April_2025.jpg) | 接机头只贴平面蓝色带，机身连接处像一块硬橡胶 | 加入操作窗、面板、警示灯和包边。加宽折棚，深色软罩间加入浅色凸肋，保持贴合机身。 | 复拍中机身与接机口之间有明显灰色伸缩折棚，操作窗、面板与警示灯可辨。 |
| 242 | [桥位泊车标线](https://commons.wikimedia.org/wiki/File%3AJet_bridge_marking.jpg) | 黄色机位引导线只有无名短横条，廊桥下无作业界线 | 停车横线按前轮范围排列并加入机型字模，廊桥活动范围铺红色斜线与边框。 | 机型标签、黄线和廊桥红色活动区可辨，俯视角下字模偏小。 |
| 243 | [远机雷达罩与风挡](https://commons.wikimedia.org/wiki/File%3ACockpit_windows_of_an_AA_B773.jpg) | 鼻部折线突出，机身穿出前风挡与最后一块侧窗 | 加密雷达罩截面，六片玻璃逐格按机鼻截面定位，补出压条、雨刷、接缝和探头。 | 前风挡边缘已顺应弧面，机鼻罩接缝完整，深色玻璃上雨刷不显眼。 |
| 244 | [宽体机前轮](https://commons.wikimedia.org/wiki/File%3ABoeing_777_Undercarriage.jpg) | 前轮支柱像两根直棒，机腹没有舱门和轮挡 | 用单根转向支柱连接双轮和贯穿轴，补活塞、斜撑、扭力臂、轮舱门及黄色轮挡。 | 独立转向支柱、前轮门、斜撑与黄色轮挡可见，轮胎接地。 |
| 245 | [机翼下的进气口](https://commons.wikimedia.org/wiki/File%3AA_closeup_view_of_a_Rolls_Royce_Engine_on_a_Boeing_777_airplane.jpg) | 发动机进气口像空黑筒，吊架从进气口上缘穿出 | 按进气道构建圆唇、扭转扇叶和带标记的锥毂，抬升吊架前肩避开风扇。 | 进气口唇缘平滑，扇叶旋向和锥毂标记清楚，吊架未穿入风扇。 |
| 246 | [主起落架与刹车](https://commons.wikimedia.org/wiki/File%3AB777_Landinggear_%2851127441259%29.jpg) | 宽体机主轮排成单列，外侧没有刹车毂，减震支撑单薄 | 重建双胎轴组、制动轮毂、减震筒与侧撑，收窄大块底影并分别压暗三根轴下方。 | 双胎与三根轴可分辨，轮毂和减震支撑有层次，底影仍略重。 |
| 247 | [货机上层驾驶舱](https://commons.wikimedia.org/wiki/File%3A747-400F_ERF_Original_Freighter.JPG) | 货机前机身耸肩和驾驶舱隆起交界突兀，货舱无门 | 降低货机前机身高度，重排上层隆起截面与前风挡上下沿，补出抬鼻舱缝与后部侧货门。 | 复拍前窗已回到驾驶舱正面，与两片侧窗对齐。抬鼻门缝和尾部货门轮廓可见，驼峰接合处仍有浅折痕。 |
| 248 | [后掠机翼与翼梢](https://commons.wikimedia.org/wiki/File%3AAirbus_A-350_XWB_F-WWYB_winglet.jpg) | 主翼大面积平板且下表面缺面，翼梢急折 | 按翼根、转折点和尖端厚度建上下翼面，划分前缘、翼盒、襟翼铰链和整流罩，翼尖逐渐上弯。 | 后掠主翼由厚至薄，翼盒、前缘分界与上翘翼梢清晰，机翼下表面不在视野内。 |
| 249 | [远机尾翼与尾锥](https://commons.wikimedia.org/wiki/File%3ABoeing_747_Tail_end_-_323517.jpg) | 远机尾锥像实心灰色按钮，平尾垂尾没有舵面分界 | 增加后机身接缝和内凹排气口，明确升降舵与分段方向舵边界、铰链和前缘护带。 | 尾锥排气口、方向舵铰链与平尾舵缝可辨，近端平尾受透视压缩。 |
| 250 | [航站楼远望机群](https://commons.wikimedia.org/wiki/File:Apron_of_Hong_Kong_International_Airport.JPG) | 经典登机口远景只见孤立油罐车，客机周边缺少装卸准备及引擎投影 | 在部分宽体机位的侧界布置牵引车和三节行李拖斗，增加机旁警示锥、吊舱投影和轴下接触阴影。 | 航站楼远景新增牵引车和行李拖斗列，机旁作业感增强，细部阴影受距离限制。 |

### 251–275　低空地景与海岸

| 轮次 | 实景参考 | 原问题 | 修改 | 独立复核 |
| ---: | --- | --- | --- | --- |
| 251 | [海湾外景](https://splitdyboat.com/products/tai-long-wan-southwest-lantau-marine-park) | 海湾右下整片裸土直接贴海，岬角像一块深色厚板 | 沿三角地形与海平面的真实交线生成有宽窄变化的浅滩，低岸改用林地与露岩相间 | 右下岬角的整片灰土已换成林地、石面和细浅边，接近实景的海岬。沙湾起伏和岩岸阴影仍偏少。 |
| 252 | [西岸水线](https://www.oasistrek.com/sam_chi_heung.php) | 西岸人工地块和自然岸共用暗边，隔水看不出坡脚 | 水线按人工岸和天然岸区别着色，降低市区地块对近岸绿地的覆盖 | 桥下岛岸可见城区纹理逐渐退入绿色坡脚，陆地同水面有浅色分界。码头密度低，人工岸和自然岸的色差较轻。 |
| 253 | [岛礁浅滩](https://splitdyboat.com/products/tai-long-wan-southwest-lantau-marine-park) | 近看岸边只有模糊深线，没有礁石和回浪 | 在临水坡脚分簇布置冷暖色礁石，水线叠加间断的白色碎浪 | 岸线出现零散石块及局部白色浪缘，取代旧版模糊棕边。局部浪线较直，没有实景中的大片泡沫。 |
| 254 | [岬角林缘](https://splitdyboat.com/products/tai-long-wan-southwest-lantau-marine-park) | 低洼鞍部像被整片剃去植被，林线随等高线截断 | 加入靠水灌木及多尺度林冠变化，让树丛沿凹地延伸 | 低地灰褐色空带缩小，林地从坡面延展到湾内凹地。近侧山脊仍能看出重复岩纹。 |
| 255 | [褶皱山脊](https://www.gohk.gov.hk/tc/spots/spot_detail.php?spot=Lantau+Island) | 连片山坡发黑，难分山脊、沟谷与坡向 | 按相邻高程区分谷地及凸脊受光，调亮山脊的黄绿色和岩脉 | 前坡有更亮的黄绿色凸脊和较暗的沟谷，左右山头可辨。起伏和植被种类仍比实照简单。 |
| 256 | [山脚裸地](https://www.gohk.gov.hk/tc/spots/spot_detail.php?spot=Lantau+Island) | 山脚出现大面积灰黄泥面，前后坡过渡突兀 | 坡度和斑驳纹理共同控制碎岩露出范围，缩小连片土面 | 近水坡下的灰泥面明显缩小，改为草木夹杂露岩，坡脚与山腰相连。城市边缘的地表纹理仍偏平。 |
| 257 | [岛间远山](https://www.abearandapig.com/hiking-to-lantau-peak/) | 黄昏远海上方云层被水平直线切断 | 调整天空穹顶的低仰角混合，让云底在地平线前逐渐融入海雾 | 黄昏云底不再被水平线截断，远海到天空有宽雾带。云海的远近遮挡较实照少。 |
| 258 | [海面风带](https://www.about.hsbc.com.hk/zh-cn) | 船间水面像同一块颗粒纹，缺少港湾风区 | 将大尺度水色和偏转的风带叠在短浪上，扰乱过于平行的明暗条带 | 船间近处细浪与远处较宽的明暗水区有别，复拍后大范围平行亮带减弱。左上仍能看到几道浅条纹。 |
| 259 | [落日波光](https://www.about.hsbc.com.hk/zh-cn) | 迎着落日看海时近水发灰粉，缺少暖光的方向 | 按视线与波面反射方向计算暖色长光斑，再由短波打碎高光 | 灰粉近水换成偏左的一片碎金光，越远越淡。远处船身尚无明显暗部倒影。 |
| 260 | [航道船迹](https://www.about.hsbc.com.hk/zh-cn) | 船后出现三条笔直白线，尾端像裁切过 | 按船长拖出渐宽尾流，以十段网格校正两侧斜波的拉伸，泡沫向尾端逐渐减弱 | 最终补拍中，两侧斜浪都有宽度并随距离逐渐消失，中心搅流稍有摆动。与实船照片相比，尾浪边缘仍偏平滑。 |
| 261 | [大桥索塔](https://twistyroutes.com/blog/tsing-yi-nature-trails) | 主塔和索鞍像整根白色方柱，桥面下缘无细部 | 分开塔顶鞍座与塔身，加入纵向凹线和下层桥梁开孔 | 索塔顶部有深色鞍座和立面凹槽，桥面下形成连续孔列。近楼遮住塔脚，未能展示全部横梁。 |
| 262 | [大桥引线](https://fpf.ccidahk.gov.hk/en/location/detail.php?id=1272) | 高架桥路面是无标线的灰板，跨水段缺少投影 | 铺设中分带、车道、车流和路灯，在水面投下桥体暗影并处理引桥入山口 | 引桥新车道和车流延续到山腰双孔洞口，桥影沿桥墩落在水面。洞口仍是简单的矩形。 |
| 263 | [沿岸堤墙](https://www.dsw-photo.com/Travel/Four-Days-In-Hong-Kong) | 滨海路与水面之间只有深灰直墙 | 沿堤墙高程分出潮痕、护舷、浅色压顶和连续防护栏 | 滨海堤岸增加浅色压顶和间断暗色护舷。实景码头之间有多层岸线，这里仍较单薄。 |
| 264 | [轮渡栈桥](https://www.dsw-photo.com/Travel/Four-Days-In-Hong-Kong) | 渡口末端是一整块空白水泥板，看不出靠泊边缘 | 缩小码头前端裸露范围，增加防撞靠垫、角柱与黄色安全标线 | 端面和两侧出现黑色防撞垫、黄色警示区及角柱，前方留白缩小。栈桥端部仍比参考图方正。 |
| 265 | [滨海公路](https://www.dsw-photo.com/Travel/Four-Days-In-Hong-Kong) | 林带像单排等距圆点，滨海路只有几种方块车 | 分层布置行道树和支路绿荫，增加车道线、公交车窗和路口两侧建筑 | 路口和沿海道路多出车道分隔线，树群高低错落，改善了等距圆点的外观。树冠仍见折角，支路尽头两栋楼像白盒。 |
| 266 | [渡口棚顶](https://www.dsw-photo.com/Travel/Four-Days-In-Hong-Kong) | 垂直俯看渡口只有一片灰屋顶 | 把平顶改为带透光中脊与分段压条的弧形雨篷 | 俯视可见弧形顶棚、浅蓝中脊与横向分缝，轮廓比灰色平顶明确。分格重复且顶面较干净。 |
| 267 | [临水住宅](https://www.scmp.com/news/hong-kong/hong-kong-economy/article/3074134/coronavirus-crisis-hit-economies-worldwide-hong) | 临水楼房像浅蓝纸盒反复复制，山脚楼色也一样 | 按街区分配主色，区分玻璃幕墙和住宅窗框，加入竖向分隔 | 码头后能分出较深的蓝灰玻璃楼、暖灰住宅与白色竖框，减少了重复的浅蓝外墙。山坡前的楼群仍较实景疏朗。 |
| 268 | [山脚楼群](https://www.oasistrek.com/sam_chi_heung.php) | 一排随机高度楼房直接立在山坡，淹没坡底轮廓 | 按地面高程收低坡地住宅，邻近楼栋共享基准层高，保留地标主次 | 山脚的住宅明显低于主塔，坡地轮廓从楼顶后露出。除主塔之外，远处高楼变化还少。 |
| 269 | [塔楼屋顶](https://www.scmp.com/news/hong-kong/hong-kong-economy/article/3074134/coronavirus-crisis-hit-economies-worldwide-hong) | 从斜上方看住宅屋顶是裸露色块 | 高层屋顶增加围边、机房和冷却设备，按楼体朝向定位 | 俯视多处住宅可见浅色围边与凸起机房，屋顶能与四周立面区分。机房形状仍有重复。 |
| 270 | [海港天际线](https://www.about.hsbc.com.hk/zh-cn) | 落日下的港湾天际线边界生硬，水色从近到远一致 | 按视距和掠射角混合暖色天光，保留背光楼体明暗和远岸薄雾 | 右岸楼体有朝阳与背光面，远楼层次减弱，近水碎光向远岸灰暖水面过渡。实照中的船迹更密集。 |
| 271 | [夜色窗灯](https://www.thechinajourney.com/hong-kong-travel-guide/) | 夜里整层窗户连成白色粗线，楼体像亮板 | 分住户生成冷暖错落的窗灯与熄灯区，保留暗部轮廓 | 写字楼和住宅都有错层熄灯区，原有整层亮条减少。颜色仍偏暖，水面缺少城灯映色。 |
| 272 | [住宅街区](https://www.scmp.com/news/hong-kong/hong-kong-economy/article/3074134/coronavirus-crisis-hit-economies-worldwide-hong) | 俯视街区满是相同朝向的单栋长方体，裙房之间像灰色贴图 | 同街区统一建筑朝向，加入错层侧翼、低层临街填充和楼间小片树冠 | 可见多栋侧翼贴合裙房，屋顶和小片树冠打断灰色底纹。街巷仍有大面积平面照片感。 |
| 273 | [羽田进场海面](https://www.aomi.co.jp/works/work1003.html) | 进近灯架旁水纹像模糊圆斑，栈桥似乎漂离海面 | 细化低视角横向波峰，沿灯架补窄背光带，在海堤脚下加入潮水色差 | 近海圆斑变成细长碎波，进近灯架下出现斜向的窄暗带，堤角水色变浅。实拍海湾的深浅色区更明显。 |
| 274 | [羽田暮色堤岸](https://trico.jal.com/instantarticle/jaltalk/168263/) | 夕阳下堤角直接切入粉色水面，远空有硬接缝 | 在填海岛角设置绕射碎浪和暖色水光，软化云底的水平截线 | 堤角外围出现浅色碎浪，近水左下有零散金色亮斑，远空硬线淡化。参考照片摄于夜间，不能校准暮色色温。 |
| 275 | [羽田夜航反光](https://www.doboku-watching.com/index.php?kijiId=200) | 夜航时岸灯的倒影像整齐明亮的长条 | 按波峰方向分割灯光，在暖光和冷光下形成断续的横向反光 | 橙白三列倒影被波峰切成断续的横向碎光，亮斑之间能看到暗水。三束主反光的间距仍较均匀。 |

### 276–300　机库、飞机和灯光

| 轮次 | 实景参考 | 原问题 | 修改 | 独立复核 |
| ---: | --- | --- | --- | --- |
| 276 | [机库全景与采光](https://commons.wikimedia.org/wiki/File%3ALufthansa_747-8_Brandenburg_%288909970764%29.jpg) | 大跨度机库里缺少参照物，飞机与屋顶距离难判断 | 增设承重滑轨、横跨库区的桥式起重机、吊具和多级登高台。 | 橙色吊车横跨机库，右上方可见吊钩，机门下方有检修梯和地勤车，能按设备判断机头离地高度。较实景库内仍较空 |
| 277 | [机库高窗和背光](https://commons.wikimedia.org/wiki/File%3ASofia_in_lufthansa_technik_hangar.jpg) | 高窗上下过亮，沿墙重复同一反光 | 按开间调整玻璃亮度，加入柱影、窗楣遮光与墙脚暗部。 | 背墙高窗边缘出现深色立柱和层间明暗差，墙脚进入阴影，原先纯白的外窗不再压过飞机。外景细节仍弱 |
| 278 | [备件工位](https://commons.wikimedia.org/wiki/File%3ASOFIA_in_Lufthansa_Technik_hangar_at_Hamburg_Airport.jpg) | 侧墙工具和货架缺乏实际纵深 | 把工具柜、备件架、配电柜和服务台拆成有厚度的独立工位，表面使用维修区贴图。 | 原先空墙前可辨两组立架、分层备件盒和矮柜，货架有高度与侧影。配电柜和工作台内部从此距离难分 |
| 279 | [舷侧勤务平台](https://commons.wikimedia.org/wiki/File%3ASofia_in_lufthansa_technik_hangar.jpg) | 登高作业处缺少合乎人物尺度的设备 | 增加金属检修梯与防滑平台，布置中间横杆、踢脚板、滚轮和外伸支腿。 | 机旁增加带黄色双道扶手的检修梯、带轮工具车及黄色地勤车，能看出登高尺度。部分支脚被前车挡住 |
| 280 | [树脂地坪与轮迹](https://commons.wikimedia.org/wiki/File%3ALufthansa_747-8_Brandenburg_%288909970764%29.jpg) | 地面平整如镜，反射均匀 | 加入分仓接缝、轮组行进磨痕、不同粗糙度的清洗痕和顶部窗带倒影。 | 前轮及主轮方向都有平行磨痕，地坪接缝切断窗带倒影，反光亮度不再均一。几道黑痕仍显规整 |
| 281 | [检修吊轨与顶灯](https://commons.wikimedia.org/wiki/File%3ASofia_in_lufthansa_technik_hangar.jpg) | 顶部只有重复桁架和贴图，明亮区域缺少构造 | 加入成排采光带和窗格、吊车滑轮车、钢索与吊钩，横梁设置加劲肋。 | 斜向橙色双梁、细分顶窗和后方悬轨已压到桁架下方，层次清楚。这张近景看不到滑轮车和吊钩，吊钩可从 276 核对 |
| 282 | [侧墙卷帘门](https://commons.wikimedia.org/wiki/File%3ASOFIA_in_Lufthansa_Technik_hangar_at_Hamburg_Airport.jpg) | 低墙封闭，卷门缺少门洞和边界保护 | 布置卷帘门导轨、金属门帘、下缘密封条、护柱和门前通道。 | 门帘下沿出现连续观察窗，两边有黑黄护柱和导槽，顶部补灯，地面已有通向门前的分格。门帘卷片仍偏暗 |
| 283 | [双层机鼻蒙皮](https://commons.wikimedia.org/wiki/File%3AAir_France_A380_F-HPJB.jpg) | 雷达罩接缝后缺少细小部件，机鼻大面积空白 | 在接缝后增加锁片、静压孔和安装板，重做 A380 探头底座、折弯和管口。 | 南航实拍的深蓝鼻罩和金色细边已能辨认，罩后出现探头、金属锁片及成排小孔。反射带仍较亮，探头弯管在此距离看不清 |
| 284 | [舱门与观察窗](https://commons.wikimedia.org/wiki/File%3AAir_France_A380_F-HPJB.jpg) | 舱门只看得到轮廓和单根手柄 | 门边增加两处铰链盖、红色开启路径、门槛紧固件及舱门小窗细节。 | 蓝色窗带上客舱窗和门窗都有独立边框，门右侧可见两块铰链盖，手柄旁有红色开启路径，靠下的箭头在深蓝漆上对比较低 |
| 285 | [驾驶舱风挡](https://commons.wikimedia.org/wiki/File%3ALufthansa_Boeing_747-8_%2816278601112%29.jpg) | 深色风挡各窗格反光接近，看起来像黑色贴片 | 随眼点和法线改变夹层玻璃反射，增加窗缘胶条、上沿遮光和机库竖梃高光。 | 风挡各窗格能看到方向与间距不同的机库反射，黑色边缘和雨刷从玻璃中分出。中央格的倒影较实拍偏密 |
| 286 | [轮胎肩部与胎纹](https://commons.wikimedia.org/wiki/File%3ABoeing_747-8I_landing_gear.jpg) | 轮胎近看多边形明显，侧壁与接地带颜色相同 | 将轮胎径向细分从 24 提至 40，增加胎肩曲率，区分四道沟槽与五条磨损带。 | 近侧轮胎肩部较圆，沿接地带能看出四条深槽和带状磨亮区，胎壁仍较暗。静帧不能核实精确细分数 |
| 287 | [主轮轮毂](https://commons.wikimedia.org/wiki/File%3AWing_Landing_Gear_on_an_Airbus_A380.jpg) | 轮心高光平整，轮辋和轮毂凹槽缺少深度 | 制作带卷边的凹轮辋、十二处有深度的通风孔和两圈六角紧固件。 | 放大能数出十二处带内缘的通风孔、两圈紧固点和中心盖凹边。轮辋接近实机浅色漆面，但各轮洁净度过于一致 |
| 288 | [前轮支柱](https://commons.wikimedia.org/wiki/File%3AAirbus_A380_Nose_Landing_Gear.jpg) | 前起落架舱门缺少可读标记，支柱细节单薄 | 增加舱门铰轴与铆钉、模拟机队编号、警示牌和支柱灯座。 | 原先空白的前轮舱门补上 38 和红色警示牌，铰接处可见小圆轴。与实物照片比较，支柱线束仍少 |
| 289 | [六轮转向架](https://commons.wikimedia.org/wiki/File%3ABack_Landing_Gear_on_an_Airbus_A380.jpg) | A380 六轮主架各轴制动器和转向机构难分 | 区分带制动器的前中轴与可转向后轴，补软管、固定座、作动筒及门内侧撑杆。 | 放大后可见前中轴间两道黑色软管、后轴内侧的银色杆件，舱门铰接细节也更清楚。外侧胎壁挡住制动器，无法凭静帧确认后轴的转向 |
| 290 | [进气道内衬](https://commons.wikimedia.org/wiki/File%3AOuter_nozzle_of_GEnx-2B_turbofan_engine.jpg) | 进气口内外金属反光相同，缺少阻声衬板 | 将抛光唇口和哑光内衬分开处理，为声学衬板增加错列小孔、压边和细部受光。 | 金属唇口的镜面亮边仍在，内圈已分成多块哑灰衬板，亮暗区别接近实物。细孔纹只有原尺寸下容易分辨 |
| 291 | [短舱检修锁扣](https://commons.wikimedia.org/wiki/File%3AGeneral_Electric_GEnx_on_747-8JK_N6067E.jpg) | 风扇整流罩大块空白，检修接合面不清 | 增加两侧锁扣、独立检修盖、百叶与两支带内孔的排液管。 | 短舱下半部放大可见成排内嵌锁扣、百叶、独立盖板与两只凸出的排液口。受背光影响，排液孔内缘不清 |
| 292 | [锯齿喷口与热端](https://commons.wikimedia.org/wiki/File%3AGeneral_Electric_GEnx_on_747-8I_prototype.jpg) | 金属热端接近单色，喷锥结尾过尖 | 模拟蓝紫到铜褐的热影响带，增加喷口凹环、两道紧固件与芯机环箍。 | 原先近黑的喷锥边缘出现蓝紫、铜褐过渡和细小紧固点，外侧有多圈箍带。热端内层仍比发动机实拍简化 |
| 293 | [风扇叶片和整流锥](https://commons.wikimedia.org/wiki/File%3AGeneral_Electric_GEnx_on_747-8JK_N6067E.jpg) | 风扇叶根像插入纯黑圆盘 | 增设随转子转动的根部平台和固定环，沿复材叶片形成纵向细纹。 | 整流锥外沿已能看到逐片叶根平台与紧固环，内圈不再纯黑。真实发动机叶片的复材纹理比截图明显 |
| 294 | [折光翼面](https://commons.wikimedia.org/wiki/File%3A747-8I-trailing-wing-surfaces.jpg) | 翼面大块平涂，缺少表面区域划分 | 沿机翼站位增加步行区域边界、防滑漆磨痕及角度相关的天空反光。 | 复拍翼面有沿翼展延伸的细长分区，前缘出现亮银、冷蓝和深灰的连续反射层次。和实物不同，细磨痕在全景仍难辨认 |
| 295 | [机翼腹面检修盖](https://commons.wikimedia.org/wiki/File%3AUnderneath_an_Airbus_A380_Wing.jpg) | 机翼下表面较空，检修区域难辨 | 增加沿翼展排列的椭圆检修盖、环形密封、紧固件和局部污迹。 | 复拍中近处椭圆盖有细密封边和紧固点，蒙皮铆钉线在盖沿截断。与翼下实拍相比，盖形种类仍偏少 |
| 296 | [夕阳下的蒙皮](https://commons.wikimedia.org/wiki/File%3A747-8I_%28N6067E%29.jpg) | 日落天空偏暖，机身受光面和背光面色温却接近 | 按太阳方位和反射角调整透明漆层的琥珀色长高光与背面蓝色天光。 | 复拍沿舷窗至机鼻形成明显的琥珀色长高光，机翼背面保持冷灰，较原图平红漆面更有曲面感。该角度只能验证单一光向 |
| 297 | [夜航机尾定位灯](https://commons.wikimedia.org/wiki/File%3ALufthansa_Boeing_747-8_%2816278601112%29.jpg) | 尾灯贴着尾锥，低机位接近被遮住 | 补装灯座与前突白色灯芯，分离中心光点和扩散光晕，跟随机身朝向限制可见方向。 | 低位看尾锥上方，原先的小点变成能辨出白芯与外围散光的独立尾灯，红漆上仍有轻微泛红。单帧无法验证可见角限制 |
| 298 | [翼尖灯罩与光晕](https://commons.wikimedia.org/wiki/File%3AWinglet_and_nav_light_arp.jpg) | 翼尖闪光盖过航行灯本身的颜色 | 增加随翼尖变形的透明有色灯罩与独立亮芯，缩小白色频闪晕。 | 放大可区分左侧较小的白色闪光和右侧绿色灯芯，绿晕比原来的浅绿平块鲜明。星芒仍亮，难核实透明罩厚度 |
| 299 | [雨夜着陆灯与道面](https://commons.wikimedia.org/wiki/File%3AJetBlue_Airbus_A321_landing_lights_in_the_fog_December_2024.jpg) | 夜间开灯只能看见光源，湿道面缺少前照光束 | 在道面反射着色中叠加左右光束，随俯仰、离地高度、航向、电源和灯开关更新。 | 前轮前方原先几乎只有点状倒影，现有沿行进方向延伸的浅色光束，地面颗粒和红色反光仍可见。近处两束光交叠，无法用单张图确认开关联动 |
| 300 | [南航双层客机漆面](https://www.aeroinside.com/13168/china-southern-a388-enroute-on-may-26th-2019-hail-strike) | 南航用通用红边涂装，机上高光未能对应机库屋架位置。 | 参考 B-6140 实机外观改为深蓝、天蓝窗带与金色细线、浅色短舱，按库墙与屋顶布局计算高光。 | 机库的明暗格沿机背转到风挡和白色短舱，机腹与轮下更暗。南航蓝金色窗带和白色短舱与 B-6140 实拍一致，全景不能核实逐格对应 |
