# 模拟飞行源码架构

## 驾驶舱与客舱采光

- `render/view.js` 把飞机所在位置的云层透射率和光源方向传给 `cabin-daylight.js`。在飞机坐标里计算左右舷、前窗和仪表表面的入射光。机坪灯和天空光分别处理，客舱调光与屏幕亮度沿用电气系统。
- `cabin-sun.js` 用两机型的双层窗列、门框和头等舱弧面计算直射光。散射光沿相同窗列估算，窗口之间用距离混合。玻璃透射、织物反光和内饰二次反射都是近似。由 `cabin-beams.js` 在 Three.js 累加每盏方向灯前判定是否穿过舷窗，不依赖投影灯的排序。
- 机鼻窗逐渐向内收窄，接近纵轴的光线也能入射。在筛掉与直筒舱壁平行的光线前先判断它是否到达前舱，再按机鼻端的横向位置判断左右舷。`node tests/cabin-sun-browser.mjs` 在 Chromium 的 WebGL 2 逐像素核对窗心、窗框、半影与乘客使用的 CPU 光照函数。实际窗面位置另由 `tests/cabin-sun.test.mjs` 从模型顶点和 UV 验证。
- `cabin-air.js` 排除密闭舱内的室外雾，`cabin-actor.js` 按乘客或行李各自穿过 L1 门槛的进度切换。活动人物使用头部和肩部的骨骼位置采样光源。客舱材质有独立的照明和雾状态，离开场景时仍可共用航站楼的贴图与几何体。
- 延迟创建舱内材质时用 `scene.userData.clearEnvironment` 确定基准色，逐帧遮光由当时的云层决定。这样在云里首次进入客舱不会让出云后的色调偏暗。
- `CHECK_CABIN_LIGHT=1 REVIEW_WIDTH=960 REVIEW_VIDEO=1 npm run review -- sky-cabin sky-cabin-380 sky-deck sky-deck-380-phone weather-pass` 复查两个机型的舱内照明。用投影后的旋钮、开关控制 DOME、FLOOD 和电源，按控件位置读取顶板、PFD 和 ND 的实际像素。
- `CHECK_CABIN_LIGHT=1 REVIEW_WIDTH=960 REVIEW_VIDEO=1 npm run review -- sky-cabin-cross sky-cabin-cross-380 memory-cabin memory-cabin-380` 固定黄昏时刻与灯档，在 2800 和 4100 米对调左右舷迎光方向，再检查两次进舱、换层、湿窗和退出后的资源计数。观察座位朝后，左舷在屏幕右侧。
- `REVIEW_WIDTH=960 npm run review -- sky-cabin-profile sky-cabin-profile-380` 将两个机型固定在雨夜 1575 米，每个客舱和驾驶舱视角各预热后取样五次。记录所有绘制次数、含单像素读回的耗时和 JS 堆，便于用相同条件比较中位数和波动范围。
- `GATE_MODELS=b748,a380 GATE_WEATHER=sunset GATE_VIEWS=cold,rising,steady,seek,sill,entry,stow,seated GATE_ROUTE=1 REVIEW_WIDTH=960 REVIEW_VIDEO=1 npm run review -- boarding-review` 复查登机供电和廊桥至驾驶舱的过渡。回放从同一初态按 120 Hz 推进客舱时钟，分别检查 0、0.75、1.5 秒和倒回 0.75 秒的四区实际输出与座椅区截图亮度。另加 `GATE_LIGHT=0` 可复查外接电源保持接通、顶灯主动关闭时的自然光。各组使用独立的 `REVIEW_DIR` 保存取景、录像和 `conditions.json`。

## 驾驶舱取景、挡位与刮水

- `render/deck-framing.js` 用画布实际可用宽高换算 1672 × 941 参考平面上的窗口。前视、全舱、各分区近看共享等比投影。宽画面露出的舷窗、窗台和脚舱由 `deck-surround.js` 衔接。内衬、凝露、雨迹、仪表命中测试和视窗平移采用同一个机位。
- `ui/seat-strip.js` 只滚动机位选择区，保留只读说明入口。改变宽度时重新测量并定位当前机位。`ui/deck-touch.js` 支持在空白区开始双指操作，只读时还可直接从按键开始。首指保留说明，第二指交给镜头。`deckPinch` 以最初两点的中点所指的面板坐标为锚，保持缩放和移动连续。触点取消、失焦及转屏会清理手势。
- `ui/seat-change.js` 区分选定机位、完成投影和软件设备完成绘制。机位切换先取消旧捕获，`#deckHits` 临时设为 inert。每次重新选择都丢弃上一机位的就绪标志。旋屏可以提前提交一帧，不会提前解锁。同步对象归 `render/software-frames.js` 管理，主线程不阻塞等候。`stationPointers` 按指针编号区分本次机位的输入和换位前未松开的手指。换位中按下的触点须先松开才能参与新手势。从世界视角返回、同机位转屏和图形上下文重建后都要更新投影。`WORLD_CHECK=1 node tests/precision-browser.mjs` 验证换位中按住、跨帧拖动、飞管输入和世界视角返回。
- 图形上下文丢失时，`main.js` 冻结模拟时钟、清空按键和触摸输入、暂停声音。恢复时先重绘，软件渲染需等新同步对象完成，再撤下提示并接受输入。暂停、机库、航站楼地图和静止世界视角也要重绘。`render/primitives.js` 的 `releaseUploads` 在旧上下文失效时通知 Three.js 回收共享几何、实例、骨骼纹理和渲染目标。非当前机位、机场与离屏场景也可能持有它们。保留材质业务回调、原图、场景树和飞机状态，重绘时重新上传。
- `render/deck-framing.js` 的 `captainOffset` 同时用于外景投影和双座视线上的提示避让。雨刷的操作反馈只报选定值和运行状态，说明或键盘模式保留挡位与用法。`ui/deck-tips.js` 结合当前屏幕投影、跑道视线和可见的工具栏摆放说明、操作反馈和广播字幕。触控飞行指引内的消息由原指引区排版。驾驶舱外保留广播的位置，两条信息并存时重新摆放操作反馈。
- `sim/wipers.js` 沿用存档命令 0、1、2、3。747-8 依次为 OFF、INT、LO、HI。A380 的 OFF、SLOW、FAST 对应 0、2、3。旧 A380 存档中的 1 保持间歇运转直到转动该旋钮。电源中断冻结左右电机，不暂停积水。旋钮回零与电机停妥分别判断。
- 内外刷臂、胶条、水痕和 `ui/wiper-sound.js` 读取同一组电机相位。扫过时按角度标记累计降水量，以后只按新增降水恢复水膜。内侧凝露另算。左右声道从现有噪声缓冲分别滤波，按速度和水膜调节，停顿、失电、换视角或暂停时释放。
- `render/pane-capture.js` 供风挡和客舱舷窗各自复用。湿玻璃在标准及以上画质、绘制缓冲不超过 4194304 像素时复制一次已绘制的背景，供表面法线偏移采样。低画质和超限尺寸保留雨滴与扫水，不取背景。转屏换尺寸会重建暂存纹理，干燥、离开视角或回首页时释放。
- `sim/rain-supply.js` 以 120 Hz 保留最近一滴水可能经过的降雨历史，`render/rain-streak.js` 按附着时刻和沿途刷片经过时刻决定是否还能沿原轨迹下滑。保留的行程历史有上限，高频断电与频繁改挡时优先保留最近的部分。
- `render/deck-coverage.js` 根据相机、内衬下缘和折射余量保守计算可见外景。完全遮蔽时跳过地景绘制，软件渲染可额外限制像素区域。相机未知时保留整个外景。软件设备的玻璃裁剪只在绘制雨层和雾层时生效，保留边缘采样余量并在离开时恢复，`GLASS_PAIR=1` 可单独比较。用 `node tests/review.mjs deck-cost deck-cost-380-sunset deck-cost-380-phone-low` 比对同一物理时刻裁剪前后的完整缓冲。测试分别检查像素和 Three.js 统计。
- `render/software-frames.js` 为软件设备限制排队的绘制，方向改变时最多额外提交一个新尺寸的画面。暂停时由 `resizeStillView` 按原状态重绘。提交返回、图形处理完成、画面实际显示属于三个不同的时刻。
- `ui/pause.js` 只在进入暂停时读取飞行、步行及着陆记录并展示。浏览器模态窗口限制键盘焦点。重启、更换页面、进入步行和恢复时关闭窗口，防止新界面被原窗口遮挡。启动飞行、载入客舱或步行场景期间收到的后台暂停请求由 `finishLoading` 在交接完成后处理。
- `ui/walk-tools.js` 复用同一批漫游按钮，按实际宽度将相邻按钮分成能完整显示的组。原生横向滚动会停在每组起点，展开「全部」时使用原有网格。跟拍高亮、聚焦与转屏会改变可见组。用 `node tests/walk-tools-browser.mjs` 检查组件，用 `node tests/boarding-browser.mjs` 复核离线成品。
- `REVIEW_VIDEO=1 MODEL=b748 node tests/wiper-browser.mjs` 检查断网成品真实左右旋钮、扫水和回位。可改用 `MODEL=a380 PHONE=1`。`REVIEW_PLAYER_UI=1 REVIEW_VIDEO=1 node tests/review.mjs wet-seat wet-seat-380` 固定时间步检查失电、续扫、回零与重湿，并在静止状态核对 WebGL 提交次数和资源统计。

## 竖屏机长席与风挡上缘

- `render/pilot-liner.js` 仅在机长席竖屏时延展上段窗柱和顶衬，保留铭牌区域的高度，沿窗柱斜率调整接缝。按原内衬的深度和投影坐标生成弧形顶框、密封条、滑轨、紧固件与嵌入式格栅，按材质合批，使用两机型各自的内饰配色。几何属于对竖屏取景的适配，不能作为机型尺寸依据。
- `flightdeck.optics` 在遮挡和投影计算前切换同一个位置缓冲。风挡反射、深度遮罩和可见内衬共享几何。横屏按实际可见范围收回顶衬。仪表、雨刷和触控按同一窗口换算。前视顶衬的形变不会改变全舱和顶板的网格。
- 竖屏机长席的 `pane-mist.js` 复用同一张内衬网格。顶点着色器将内衬投影到雨刷内侧的玻璃平面，仍按原窗格 UV 计算凝露和送风位置。横屏、全景和顶板用原来的平面。转屏不会重置玻璃温度、水膜或除雾状态。
- `CHECK_PILOT_FRAME=1 REVIEW_VIDEO=1 npm run review -- pilot-frame pilot-frame-380` 检查旧窗框边界的明暗、平移、最大放大、横竖屏切换和雨夜低画质。可用 `FRAME_REF_DIR` 指定修改前按相同命令采集的目录，逐项比较屏幕控件的矩形。基线不设 `CHECK_PILOT_FRAME`。另运行 `node tests/panel-access.mjs` 验证每个可达靶点对应的系统响应。
- `REVIEW_WIDTH=960 npm run review -- pane-tall pane-tall-380` 在雨夜起飞场景制动等待，分别检查第 45 和 120 秒的凝露。按同一模拟时刻临时移除内侧凝露，对比各取样区的 RGB 平均绝对差，再用实际状态截图。横竖屏往返后，分别在顶板开启除雾和风挡加热，复查 40 秒后的近框与中央区域。复测时可用 `DEW_REF_DIR` 指向基线目录。

## 从驾驶舱检查近云的条纹

- `render/cumulus.js` 在相邻 2 × 2 条视线中，分别取每步的 1/8、5/8、7/8、3/8。低画质的长步长改用中心与上、下、左、右五条视线，覆盖五个等分区间。相位固定在积分缓冲的像素上。低画质、软件渲染、普通和高画质仍分别使用 19、32、36 和 52 步。
- `render/cloud-pass.js` 给积云积分和重建传递同一个 `CUMULUS_STRATA`。`render/cloud-codec.js` 的四相位模式沿对角方向各偏移半个纹素。五相位模式在每个轴上给正中纹素 `1/√5` 的权重，两侧平分剩余部分。中心相位占 `1/5`，其他每个相位分到一个轴向邻点和一个对角邻点，合计也占 `1/5`。在相邻网格间插值并合并权重，每张纹理只需四次双线性读取。辐亮度、覆盖率和压缩距离使用同一个滤波器。雨层和机灯的散射保留原来的中心采样与四个邻点。
- `CHECK_CLOUD_COLOR=1 CHECK_CLOUD_DEPTH=1 CHECK_CLOUD_BANDS=1 REVIEW_WIDTH=960 REVIEW_VIDEO=1 npm run review -- cloud-bands` 在 WebGL 2 中检查颜色、距离和白天及黄昏的 747-8 窗外近云。逐组点亮积分相位，在纹素中心、四边和四角检查权重。测试包临时以 160 步重算相同场景，再恢复 32 步，升高 1 米后回到原位。只切换步数也会使静帧缓存失效。160 步只用于数值比较，没有进入离线包。
- 跨版本对照时，先把旧版的输出保存在单独的 `REVIEW_DIR`，用相同的视口、时间和机位，采集基线时不设 `CHECK_CLOUD_BANDS`。复测时用 `CLOUD_REF_DIR` 指向该目录。对比使用 8 位亮度，在每 20 像素宽的小段中平均垂直相隔 3 像素的梯度差，再求均方根。另对比云顶强梯度的投影，防止只用模糊消除条纹。
- `CHECK_CLOUD_BANDS=1 REVIEW_WIDTH=960 REVIEW_VIDEO=1 npm run review -- cumulus cumulus-380` 复看巡航、机翼、机外、驾驶位和 A380 竖屏低画质。复拍时用 `CLOUD_WING_DIR` 指向另存的基线目录，比较 3850 米处发动机后方的云层。对恢复到屏幕分辨率的实际截图计算梯度与亮度误差。分别用旧版和新版的 160 步截图作共同参考，避免只用新版滤波器评价两版画面。
- `REVIEW_WIDTH=960 npm run review -- cloud-flight` 在测试包创建航班前设置 3900 米高度和起始航向，由 `createFlight` 初始化速度矢量、俯仰、推力和配平。开场检查迎角、配平与航向，逐帧检查侧滑。白天和黄昏各输出 48 帧，每张间隔 5 个 120 Hz 物理步。复拍时可用 `CLOUD_TRACK_DIR` 指向前一次输出的目录，逐帧验证时间、位置、速度、俯仰、航向、配平、油门、驾驶位和 WebGL 状态一致。按每秒 24 张播放即为模拟原速，实际渲染速度另测。

## 机外风挡与窗框

- render/windshield-finish.js 复用天空图、机库反射、雨幕与座舱电源。aircraft.update 在渲染之前同步照明和雨膜。render/windshield-depth.js 在机身局部坐标中投影舱内遮光罩、座椅与对侧窗，摄像机变换不写入飞行状态。
- render/fuselage.js 的 windowAssembly 与 a380-body.js 共享开放压条和密封唇。压条和中柱使用第二段 UV 选择各自表面，合批后仍可识别前窗与侧窗。
- `CHECK_PANES=1 node tests/review.mjs nose-glass nose-glass-phone nose-orbit nose-orbit-380 weather-pass` 录制机头换侧、天气和电源对比，固定时间读回中心区域，分别检查两机型顶灯开关和断电响应。

## 雨层视程和跟拍

- rainIllumination 采样机身上方沿光线的云水，决定外壳与环境受光。cloudVisibility 按相机所在云层给出近雾和远裁剪面。视程和相机取景分开计算，cloudChase、fitCloudChase 只补偿跟拍距离与视角。云层缓存逐项核对观察点、方位、投影、尺寸、光照和上下文恢复事件。
- `node tests/review.mjs fog-views fog-views-phone through-cloud weather-pass` 包含静帧、连续飞行、双机型和低画质对比。

## 客舱舷窗水膜

- sim/cabin-rain.js 在机舱步进时投影相对气流和重力，随雨区与侧滑积分左右载水量和流动相位。render/window-rain.js 按窗面坐标生成水珠。近窗主画面只读回缓冲到 GPU 纹理，像素上限 4194304。低画质、离座、干窗及离场释放拷贝纹理。
- `PANE_LENS=1 node tests/review.mjs pane-shower pane-shower-380 pane-shower-high pane-shower-low weather-pass` 对照两舷、流动、低画质与穿出雨层，记录每帧拷贝次数。

## 天空方位与机身反射

- render/sky-sampling.js 管理高空照片的方位、接缝、颜色及日盘。probe.js 预滤不含日盘的环境，finish.js 在反射光线方向上重新采样，并用金属拉丝方向调节高光。view.js 每次跨机场只旋转光向差值。海面读取同一个光向引用。
- `node tests/review.mjs coat-sky coat-sky-phone weather-night` 固定航向比较 ±120° 和正向的天空及机身反射，再看两种机型的机翼、发动机和雨夜进近。

## 雨夜穿云

- render/rain-volume.js 与近地云底共用 weatherNoise 和平流偏移。离地 350 至 790 米逐步混入体积层，12.8 至 19.9 千米渐隐。以相机逆投影确定每条射线与 760 至 3960 米采样层的交点，按透射率累积辐射，额外采样入光方向的遮蔽。低画质和软件渲染降低分辨率及步数。三维噪声在首次进入时生成，随天气实例与目标一起释放。
- rainBank 在观察点按相同大尺度天气图调节雾和外界光，远处的体积层在 370 米处合成，近处机体保留深度。发光点使用距离衰减，避免普通雾颜色叠加发亮。sim/rain.js 仍管理降雨暴露、残留水膜和镜内雾气。
- 运行 `node tests/review.mjs shower-layer shower-layer-phone-low through-cloud weather-pass`。前两组固定姿态与高度便于同机位比较，第三组用飞控输入逐步爬升。用 REVIEW_VIDEO=1 录制。时间采样包括 WebGL 像素读回。构建后可运行 `node tests/offline-assets.mjs` 验证单页、解压 ZIP 和脚本缺失提示。

## 低云与湿机坪

- render/shower.js 只在雨夜机场使用。天空按相机射线采样两层随风平移的噪声场，820 至 1200 米之间淡出。高度为场景设计参数。云底和地表雨纹共用模拟时钟。接机暂停冻结雨纹，返回步行时保留接机经过的时间。
- airfield.js 的混凝土沿用原有连续 UV 和分块接缝，按局部骨料亮度生成水膜遮罩。reflection.js 共用跑道镜像缓冲，接机时只收录第 1 图层的对象，镜像相机远裁剪为 105 米。相同机位、投影和缓冲尺寸下，1/12 秒内复用上次反射。若只发生水平跟拍，允许复用不足 1/20 秒且累计平移小于 7.5 厘米的镜面。暂停平移、旋转、变焦和尺寸变化都会触发重绘。接机镜像复用已有阴影，保持竖屏和横屏的纹素比例。着色器按镜像深度重建离地高度，越接近轮胎、鞋底的触地点，扰动和模糊越小。低画质和高位跟拍跳过接机反射。镜像目标随原机场释放，低云纹理随场景释放。
- 使用 `node --test tests/shower.test.mjs tests/apron-reflection.test.mjs` 检查漂移、淡出与暂停。使用 `node tests/review.mjs own-tug-night-motion own-tug-380-phone` 对比切镜和同帧复用，另用 `node tests/review.mjs weather-pass` 检查其他天气及机内外视角。

## 辅助着陆与滑跑方向

- aero.js 提供侧力斜率、方向舵速率系数和无舵偏航率。guidance.js 由预期侧滑估算侧向气动力，提前平滑混合坡度指令，拉平时用偏航率前馈补偿。控制接口仍为 turn 与 rudder，姿态、横移和轮胎受力由原物理步推进。
- touch.auto 保留接地方式，ground.rollout 保存尚未解除的方向控制。rolloutMode 区分预位与生效，供横向控制、仪表和着陆面板共用。短暂弹跳不发送地面转向，期间接管则不再恢复。失电或液压不可用时 electrical.js 清除锁存。复飞、停稳或转入滑行后不再显示。
- 执行 `node --test tests/roll-guidance.test.mjs` 核对两机型，再通过 `node tests/review.mjs roll-guidance roll-wide` 复查两种模式栏顺序和接管画面。

## 本机到达地勤

- sim/player-turn.js 使用 atStand、起落架、驻车、速度、发动机和防撞灯状态检查本机。实际抵达在 enterWalk 完成 secureAircraft 后启动，停机位演练由按钮启动。两条路径都沿用同一架飞机和机队涂装，状态保存在步行会话里。walkStep 以模拟时间推进接机和机场交通，暂停接机只冻结本机作业，返回步行后可在这次漫游中恢复。
- sim/entry-frame.js 提供 L1 与步行共用的坐标，客梯从机身坐标延伸到左侧。render/player-turn.js 在模型局部坐标中旋转并镜像接送队列，复用 28 级踏步、客梯车、司机、摆渡车及骨骼乘客。BW73 继续使用单独的 22 级配置。两者共用车轮材质和接送状态推进，独立维护机位及进度。
- render/player-loader.js 用同一套行程计算右前货舱开口、剪叉角度、滚筒平台高度、箱体交接、拖斗和牵引车位置。render/finish.js 通过本机蒙皮材质的 holdOpen 在货舱门开启时裁出舱口。设备按现有机体表面与地板尺寸适配，未使用真实设备的 CAD 或压力曲线。
- render/stand-tractor.js 构建近景牵引车。trainOffset 同时驱动拖斗、牵引车和跟拍相机，两车按各自轮胎半径换算转角。own-tug 和 own-tug-380-phone 用于检查交接时的车组及切回自动跟拍。
- 在 tests/review.mjs 中运行 return-turn 回放本场航班到达与步行衔接。own-748、own-380 及其 -phone 变体检查停机位演练。tests/player-turn.test.mjs 覆盖两种机型的完整本场飞行、停机联锁和货物交接。

## 机场交通和跟拍

- sim/taxi-traffic.js 在地面道路时钟中推进队列，sim/departure-traffic.js 负责跑道占用、两段转弯、放行和离地。机场各自维护 owner 与下一次放行时刻。飞机和漫游共用路网对象，切换视角不会重置进度。
- 跑道局部坐标为 x 向右、s 沿跑道，模型坐标 z = −s。转弯使用主轮轨迹，机头超前 23 米。render/taxi-traffic.js 读机头位置、转角与俯仰，动态轮组单独实例化，停机坪静态模型仍合批。行人边界按刚体变换更新，空中不参与地面碰撞。
- 跟拍接入 render/view.js 的观察相机，时间继续由 walkStep 推进。轨迹、频道文字、界面速度与声音读取同一架实际客机。可分别运行 `node tests/review.mjs spotter` 和 `node tests/review.mjs spotter-night` 复查羽田日间与香港雨夜。离场和中断起飞使用 `node --test tests/departure-traffic.test.mjs` 验证。

- 中断后由 recovery 根据停车时主轮位置筛选出口，沿镜像连接道返回 B 滑行道。第二个弯结束才释放 owner。field.queue 固定渲染和碰撞体索引，field.order 表示放行先后，合流后统一在本步末尾调整。跟拍与电台读取后者。
- 用 `node tests/review.mjs requeue` 和 `node tests/review.mjs requeue-night` 验证演练开关、出口编号、跟拍交接和渲染开销。

- sim/arrival-traffic.js 用主轮相对入口的距离求进近高度，以连续斜率接入二次曲线拉平。用当地空气密度和地面逆风估算地速。着陆后复用 departure-traffic.js 的 recovery 和连接道几何，汇入后交给远机位引导，不进入起飞队列。
- field.slots 由两架离场机和一个进场实例组成。未请求时 BW73 不显示，也不参与碰撞。field.order 中进场机在前，以便跟拍和通报。field.arriving 暂停新放行，已有 owner 仍有优先权。复飞后越过跑道远端保护区才恢复排队计时。
- 执行 `node --test tests/arrival-traffic.test.mjs`，再分别用 `node tests/review.mjs arrival` 和 `node tests/review.mjs arrival-night` 回放正常着陆和中断冲突。

- sim/remote-stands.js 保存 B 侧铺装边界、机位、主轮圆弧、减速控制和接应条件。每个机场独立持有两辆牵引车的状态，机位选择只在分配前进行。跑道放行使用 clear，镜头跟随使用 watch，两者分离。地面图与三维标线共用 bayLine。
- render/taxi-traffic.js 复用 groundFleet 的牵引车和行李拖斗，车辆沿机位纵向平移。行人边界、机体碰撞盒与渲染位置同步。执行 `node tests/review.mjs remote` 和 `node tests/review.mjs remote-night` 核对镜头切换、进位、关车、放轮挡、卸载暂停和收尾。

- sim/baggage-service.js 保存 BW73 的作业阶段、货舱门角度比例、输送带伸出量、已卸件数和当前行李进度。remote-stands.js 在停车时初始化，把人员避让与用户暂停分开处理。输送带的八段碰撞体随展开比例启停。
- render/ramp-service.js 以飞机所在机位为局部坐标系，沿两座机场的 B 侧镜像渲染，正 Z 指向拖斗。render/taxi-traffic.js 复用停机坪车辆贴图，第一辆拖斗使用单侧护栏平板。跟拍、声音和模拟通报读取同一份进度。beltProgress 令输送带横条和行李共用运输行程，向拖斗移交行李期间停止运转。

- sim/stand-transfer.js 负责卸载结束后的客梯、摆渡车和旅客间隔。render/stand-transfer.js 使用同一组梯高、踏步、停靠点和轨迹参数。沿机位局部正 Z 轴离机，与行李作业分侧。碰撞盒和镜头都跟随车辆实际位置。
- render/boarding-stairs.js 按现有机位模型的舱底高度与 22 级踏步生成梯身，复用摆渡车轮面几何和图集。sim/stand-transfer.js 的 jacks 为支脚行程比例，仅在客梯停稳后伸出，收回后才允许撤梯。近景相机 3 跟随车架，不改变步行角色坐标。运行 `node tests/review.mjs stairs` 检查登梯侧面。
- render/stand-shuttle.js 在首次看见接送任务时创建独立车体，车头沿局部 +X，舱门侧在 −Z。机位左右镜像时翻转标识 UV。沿用原碰撞盒。外壳、玻璃、轮毂、滑门和车内设备分批绘制，停靠位置与地板高度来自 sim/stand-transfer.js。
- render/shuttle-finish.js 在进入漫游时解码随包内嵌的 1254 × 1254 WebP。轮圈、轮胎、灯组、检修门、踏板和车厢地板共用图集。车身与滑门共用 2048 × 512 颜色贴图和 1024 × 256 线性数据贴图，红通道控制板缝凹凸，绿通道控制粗糙度。轮圈和胎壁按径向区域分别计算金属度和粗糙度。
- view.js 在主画面前调用 shuttleMirror。摆渡车停稳且镜头在上客侧 22 米以内跟拍时，以侧窗平面镜像相机，按视点、朝向、镜头参数和车窗位置缓存 640 × 320 反射。采集时隐藏车辆和上下客人群，结束后还原可见性与渲染目标。玻璃材质销毁时释放反射目标和回调。其他角度和行驶时使用天空及地面近似。使用 `node tests/review.mjs bus-finish bus-finish-night` 检查轮拱、登车和发车画面。
- riderPose 延续客梯轨迹，在车内按远端优先分配站位。进入车辆时以过门时间计数，关门和撤梯阶段仍推进车内步行。近于 48 米时复用 walkAssets.sources 中已有的人物几何和纹理，独立骨骼由 standActor 驱动。没有来源或远景使用实例化替身。trafficCamera 读取实际车位和观察模式，音频沿用同一镜头位置。
- 两场端到端回放继续使用 remote 和 remote-night。单测为 tests/stand-transfer.test.mjs，覆盖门梯顺序、人员阻挡、暂停、车辆边界和计数。

## 气流、地形、限速与队列

- sim/wind.js 的 layerWind 对纵向和侧向风采用相同的平滑高度插值。windProfile 提供地面、150 米和 300 米三点采样。ui/wind-profile.js 以跑道为上方，ui/engine-display.js 的 WIND 以机头为上方。计划值单位为节，模拟值为米每秒。天气测试见 tests/vector-weather.test.mjs 和 `node tests/review.mjs wind-plan`。
- sim/aero.js 在低速接地状态按前向气流逐步恢复有效动压，保留完整侧向气流。sim/brake-heat.js 的散热读取空气温度、密度、相对空速和起落架伸出量。sim/arrival-traffic.js 在 BW73 自身位置采样局地风，使用独立的偏航修正保持主轮横向位置。

- sim/wind.js 根据跑道坐标和模拟时间计算可重复的低空阵风。水平分量叠加在局地风上，垂直分量仅改变相对气流。横向梯度进入滚转力矩和左右机翼受力，场面风袋和高空云层不读取低空气团的瞬态扰动。
- sim/radio-height.js 统一采样地表。预测只用速度向量，地图色块仅在风险期间按较低频率刷新。sim/speed-limits.js 为速度带、解释面板和自动油门提供相同的教学限速。sim/speed-brake.js 分离空中指令、实际液压行程和地面卸升力。
- sim/taxi-traffic.js 复用机场道路时间步。队列按机场注册，障碍物和步行碰撞盒同步平移。render/taxi-traffic.js 复用机坪模型，以实例矩阵跟随队列。图上标记、模拟无线电与冲突提醒读同一状态。
- 浏览器检查分别运行 `node tests/review.mjs air-data`、`node tests/review.mjs speed-brake`、`node tests/review.mjs taxi-traffic` 和 `node tests/review.mjs taxi-night`。其他入口包括 ridge-warning、trajectory 和 weather-log。

## 气象、空中仪表及地勤交通

- 飞行计划把 QNH、机场 ΔISA 和风差保存到 settings。风差在表单以节输入，launchFlight 转为 m/s。sim/wind.js 使用相对机场高度采样，route.js 在航程中旋转风向。a.wind 和 a.crosswind 表示飞机所处高度，通报读场面值。
- sim/aero.js 的 atmosphere 是参考气柱，airColumn 为场高锚定的实际干空气模型。高度和速度使用 SI 单位，温度以 K 传递。仪表高度和选高反算用 indicatedHeight / selectedHeight，V/S 用 baroSlope。接地、无线电高和几何下滑道保留空间坐标。sim/flight.js 在初始化时按场景标称冲压或马赫数配平。
- sim/standby.js 管理备用仪表供电，sim/panel.js 在固定步更新，render/standby.js 只读状态。sim/runway.js 通过 heatBrakes 写入制动功，sim/systems.js 按实际模拟时间交换热量，制动效率取内温，仪表读外温。
- sim/service-road.js 以各机场障碍和步行边界数组为弱引用键。飞行和机坪漫游各自推进当前机场时钟，机上漫游避免重复计时。render/apron.js 复用车辆模型与材质，在视点距离 150–170 米间切换细节，480 米外不绘制。
- 浏览器复现入口为 node tests/review.mjs qnh-plan panel-baro standby-cut service-day service-night。建议每个场景单独指定 REVIEW_DIR，避免覆盖。
## 客舱观察与乘客

- `sim/cabin-views.js` 统一保存观察点、灯区和左右侧。视点、客舱面板和音频从同一索引取值，前五个索引保持原顺序。舷窗直接透视场景。
- `sim/cabin-riders.js` 从登机座位、主层排距和两套上层布局生成名单。机场已登机时继续使用 `render/travellers.js` 的七名角色，`render/cabin-riders.js` 隐藏对应副本。直接开始飞行则从名单恢复坐姿。上层座位与靠枕共用占用表，两层在内梯附近保留可见范围重叠。廊桥场景使用登机时钟更新坐姿。
- 进入客舱观察、机上漫游或带登机队列的廊桥场景时按需建立乘客组。共用几何数据，人物独立持有骨架和材质。用客舱局部空间的视锥和距离裁剪，24 米内更新可见人物，8 米内显示腰带。座椅运动与广播剩余时间分别驱动躯干和头部，不反馈给飞行求解器。
- `sim/cabin.js` 将前、中、后、上层的照明指令与输出分开。`cabinStep` 随模拟时钟更新，`cabinLight` 供两款机型的客舱和乘客共用。断电立即切断普通灯，恢复时从零渐亮。应急电源和安全带指示灯保持独立。
- `node tests/review.mjs cabin-ride` 和 `node tests/review.mjs cabin-night` 回放接地并切换舱位。可设 `RIDER_SEQUENCE=1` 额外拍摄六张间隔 12 个物理步的刹车画面。
- `audit-day`、`audit-night` 分别复查两种机型，输出当前 WebGL 绘制次数与页面堆内存。`gate-seats` 检查登机前后上下层。`gate-light` 对比登机旅客与随身行李过门照明，`gate-transfer` 检查 A380 主层、上层、驾驶位和机外切换。分别指定 `REVIEW_DIR`，可设置 `REVIEW_VIDEO=1` 通过 Playwright 录制 WebM。使用 `node tests/sound-browser.mjs` 离线比较上下层真实 Web Audio 采样。

## 数据流

浏览器入口是 `src/main.js`。页面控制器准备区域资源、选择初始状态、安排帧循环和保存最近 30 次摘要及采样航迹。每帧依次读取操纵输入，累积时间并执行物理步，然后用同一状态更新三维场景、飞行仪表、分析面板和声音。

```text
ui/input → main → sim/flight → sim/aero
             │        ↓
             │   飞行状态、受力和接地事件
             ├── sim/walk → 位置、交互和步行事件
             ├── sim/flight-walk → 空中离座、代飞交接和自动回座
             ├── render/view → 机体、环境、灯光、机位
             └── ui → 仪表、声音、航段地图和记录
```

### 跨场飞行

- `ui/preferences.js` 在香港全程飞行上启用 `route`。独立练习和自由滑行仍按本地坐标运行。`ui/route-panel.js` 管理飞行中的小地图、航程读数和倍速上限。倍速增加每帧执行的步数，物理步始终为 1/120 秒。高倍速时每一步后检查接近机场或断开辅助的限速，按剩余真实时间缩短当前批次。飞管和航路图共用 `sim/nav-progress.js` 的接近速度与时间估计。
- `sim/globe.js` 提供球面正反解和跑道坐标投影。`sim/route.js` 在球面上推进位置和方向，保持海拔、真航向和风的连续性。距羽田 120 公里时切换机场参考系。自动引导经 34L 延长线上的进近点转入已有 APP 逻辑。跑道航向和机场高程来自 `sim/regions.js`。
- `sim/journey.js` 的 `canResumeJourney` 负责恢复入口。`sim/route.js` 的 `resumeRoute` 在改变自动驾驶状态前检查姿态、速度、高度和进近条件。复飞后先飞越跑道末端，再导航至进近点。
- `render/view.js` 预先准备两地场景，切换活动机场时沿用同一个飞机、相机和时钟。机漆和天空共享方向参数。`render/earth-grid.js` 生成不同采样间距的球面网格。`render/earth.js` 将网格变换到局部坐标，以远近两张纹理覆盖地表。`weather-layer.js` 让云层和地面阴影共享地理坐标和时间。
- 机场近处使用原有地形，9 至 15 公里间把球面网格从海平面以下渐变到采样高度。碰撞检测取局部地形和球面地形的较高值。渲染器重建网格时切换高程快照。机场外围只有在飞机高于新旧两份采样表面至少 350 米时才会切换，防止异步请求改变低飞时脚下的地形。
- `globe-assets.mjs` 生成 `assets/globe.bin`，日常构建无需重新下载。`render/geo-tiles.js` 先读内置的 77 组影像与高程，按需读取浏览器缓存。启用在线模式才会发出外部请求。按高度和前进方向排序，最多并发 3 个请求。内存保留 96 个扩展图块，`geo-cache.js` 在 IndexedDB 中保留至多 384 条。关闭场景时中止在途请求。航路图与三维场景共享一份只读底图，离线模式只查一次本地缓存索引。球面网格更新时复用数组和 WebGL 缓冲，直接从归一化地图坐标查询高程。世界视角观察区域使用独立的高程快照，静止时也能收到新图块。
- `ui/route-map.js` 支持计划图、飞行跟随图和世界视角定位。`sim/recorder.js` 为跨场记录保留经纬度和真航向，保留进近、交接和接地节点，旧本场记录仍可读。
- 构建时将压缩后的 JS 与二进制资源分开嵌入 HTML。入口通过浏览器的 DecompressionStream 解压代码。离线启动无需访问外部脚本或地景服务。

#### 复验

在本目录运行 `node --test --test-concurrency=1 tests/*.test.mjs`。浏览器测试使用 Playwright Core，可通过 `CHROMIUM` 指定浏览器路径，`REVIEW_DIR` 指定截图目录。

- `node tests/geo-tiles-browser.mjs` 用受控响应验证并发、缓存、断网、退避重试和销毁。
- 构建后运行 `node tests/route-browser.mjs` 直接打开打包的 HTML，禁用网络，检查计划、航路图、128× 起飞和手动接管。
- `node tests/route-render.mjs coast cruise horizon before after approach final arrive gate` 在浏览器中运行完整积分，加载地形及碰撞体，仅在指定检查点渲染。设置 `ROUTE_MODEL=a380 WEATHER=night` 可复验雨夜 A380。运行 `ROUTE_GO_AROUND=1 node tests/route-render.mjs navigation final rejoin arrive` 可在首轮进近触发复飞，验证 DIR 返回进近点、恢复全程辅助和二次着陆。设置 `ROUTE_ONLINE=1` 后运行 `node tests/route-render.mjs mountains` 会实际请求影像与高程。

### 世界视角

- `sim/world-view.js` 只读取飞机和步行者坐标。相机位置、朝向和视距独立保存，近场平移沿用跑道坐标，远距离平移使用 `sim/globe.js` 的球面正反解并随经线调整朝向。跨极点时保持移动方向。
- `sim/orbit.js` 计算横竖屏地球轮廓、视线与球面交点和地平线遮挡。观察中心使用经纬度。按目标点建立东、上、南三个局部轴，近地与轨道共用 49° 垂直视场。最远视距 80,000 公里，显示的是相机海拔。
- `render/orbit.js` 首次拉远时加载独立场景。视距 10.2 至 25.5 公里或远离本机与机场时在同一帧缓冲内过渡。完全切到球面后跳过机场阴影、局部天空和场景遍历。退出观察时取消图块请求，释放材质、纹理和引用。
- `render/orbit-shader.js` 从视线和球体求交，采样等距圆柱投影地表、夜间灯光及云层。在相机进入世界视角时固定场景太阳方向。近景从 `render/orbit-map.js` 的局部墨卡托纹理取得影像与地形明暗。极区及太空直接采样全球影像，避免跨极点拉伸图块。
- `render/geo-tiles.js` 的观察图块和飞行图块分别持有请求队列与可见列表。两者共享离线底图和 IndexedDB 缓存。观察图块不会加入飞行碰撞快照。在线模式按相机视距和纬度选级。拉远时停止排队并撤销在途请求。
- `orbit-assets.mjs`、`city-assets.mjs` 是可选的素材导入工具，需 curl 和 libvips。城市图集按 `sim/places.js` 顺序排列，中心坐标和顺序改变后需重新生成。
- 构建后运行 `node tests/orbit-browser.mjs` 对离线成品检查拉远、旋转、定位、竖屏和驾驶位恢复。可设置 `ORBIT_SCENE=walk`、`route`、`night`、`sunset`。设置 `WORLD_FILE=install-0.6.4/index.html` 可测试工具包入口。
- `ui/world-view.js` 管理机位、定位图、鼠标和双指操作。`main.js` 在观察期间暂停步行、飞行与记录步进，切换时清空按键和拖动状态。返回后恢复原机位并重设帧时间。
- `render/world-scenery.js` 在机场载入时创建六个固定机位的外景，第一次切换世界视角时加上道路与地景图层。廊桥对接时隐藏同一机位收起的桥体，空中视角隐藏只供室内观察的背景立面。远景复用本地高程和卫星底图，按镜头高度混合。
- `node --test tests/world-view.test.mjs tests/terminal.test.mjs` 检查坐标、取景和两款飞机的第一人称手动步行路线。构建后运行 `node tests/world-browser.mjs` 可在 Chromium 离线检查世界视角。

### 双机型与涂装

- `sim/models.js` 集中维护 A380-800 的尺寸、惯量、示范载重与轮组位置。`sim/aero.js` 的 `jetFor(a)` 和 `sim/runway.js` 的 `trucksFor(a)` 供飞行、导航、轮胎与着陆判断共用。没有机型记录时沿用 747-8。主循环在新建航程时选定机型，空中没有换机入口。
- `render/aircraft.js` 装配机体和四个发动机。A380 用 `a380-body.js`、`a380-wing.js` 生成双层截面和主翼，复用活动面、涡扇及支柱逻辑。观察客舱与走动共用 `render/a380-cabin.js` 和 `sim/a380-cabin.js` 的上层座排和出口坐标。驾驶舱按机型切换操纵器、仪表次序和中文说明。
- `sim/brands.js` 定义品牌目录、配色和存档校验。`ui/fleet.js` 处理机型独立选择、搜索、预览、图片解码及本地持久化。仅图片缩略数据通过存档边界。用户输入以文本或画布绘制。内置矢量图案由 `render/brand-marks.js` 提供，来源见 NOTICE。
- `render/livery.js` 分开生成大字标与垂尾标志。`render/skin.js` 在机身和短舱纹理上重绘，并保留原有铆钉、接缝与舷窗。`render/finish.js` 按模型局部坐标、左右侧与机型采样图案。换涂装复用画布和材质，切换机型仅替换机库内的机体和轮组投影，离开机库时统一释放场景。

### 驾驶舱设备

- `sim/panel.js` 管理每架飞机的操作状态。频率使用整数千赫，告警在飞行时钟上确认，气压只改变指示高度。通风、加热和除雾使用逐步变化的局部模型。关电不会重建驾驶舱，也不会把控制状态带到下一次飞行。
- `render/flightdeck.js` 提供前视与双座两种相机布局。`render/avionics.js` 建立控制板、双收音机、调节旋钮和告警灯。`render/wipers.js` 按每侧的扫掠历史清理玻璃水膜及雨珠。
- `ui/deck-input.js` 投影每个控制件的三维位置，维护指针捕获、踏板和只读状态。`ui/deck-tips.js` 使用与操作相同的设备标识读取说明，包含屏内刻度和值。`ui/instruments.js` 将仪表区绘制成 2130 × 404 的动态纹理。不同座位与仪表近景使用同一份状态和刻度。
- `tests/panel-access.mjs` 跳过颜色渲染，在真实 Chromium 页面中检查投影和按钮层。`tests/panel-interaction.mjs` 使用完整三维渲染与鼠标事件检查状态变化。`tests/visual-audit.mjs` 仅在对比截图时注入固定相机。

### 记录和回放

- `sim/recorder.js` 按飞机对象隔离缓冲区，时间以 120 Hz 物理步记数，位置以跑道为原点、单位为分米。常规每秒取样，阶段改变时补点。多次抽稀保留端点，单条最多 768 点。`ui/preferences.js` 保存、校验和恢复航迹，旧版摘要无航迹时不显示回放入口。
- `ui/debrief.js` 使用独立回放时钟在样本间插值，磁航向按短弧过零。不修改飞行状态。图层由离线卫星图、机场平面图、航线、飞机和高度空速曲线组成。地图使用 `sim/regions.js` 中同一投影将两档分辨率对齐。可通过 `node terrain.mjs --charts` 单独重新采集两场周边影像，常规构建直接读取已打包的 `chart-*.bin`。

### 仿真域

- `sim/regions.js` 定义跑道、区域和 Web Mercator 地理变换。局部 x 向跑道右侧，s 沿跑道起飞方向，高度 h 从跑道平面起算。Three.js 世界坐标使用 (x, h, −s)，再加机体参考点偏移。
- `sim/aero.js` 在相对气流中计算动压、迎角、侧滑、推力、升阻力和侧向力。亚声速空速管压差换算为理想校准空速供仪表和自动油门使用。地效按翼高与翼展之比修正诱导阻力。手动配平模式使用动压、舵面偏角、参考迎角和角速率计算俯仰、滚转力矩。持续过载、姿态及速度超出模型范围时会终止本次模拟。
- `sim/taxiways.js` 定义机位、前轮中心线、圆弧、出口选择与道面边界。机场标线、航图和地面引导使用同一组路径。牵引阶段由 `sim/pushback.js` 沿前轮路径反向积分的轨迹约束机身，`render/tow-tractor.js` 负责牵引杆、车体、联接和撤离。
- `sim/journey.js` 保存航段状态并为示范模式提供操纵输入。绕场航线通过航向、速度、高度和垂直速度目标驱动飞行指引，接近本场后交给已有的 APP 逻辑。着陆转为滑行时将接地与滑跑数据保存至 `a.landing`。
- `sim/runway.js` 供地面物理、三维轮组、道面和航图共享。五个轮组按机体姿态、支柱行程和重心位置估计接触与轮速。纵横向轮胎摩擦共享附着限额，约束在位置积分前执行。地面辅助向同一操纵通道输入推力、转向与刹车，飞行员操作会中断辅助。
- `sim/ground-contact.js` 按两种机型分别保存机翼、尾翼、发动机、机身和轮组的高度区间及水平凸轮廓。渲染器在创建地面设施时通过 `render/ground-obstacles.js` 登记同位置、同角度的有向包围盒，牵引车在移动时更新。每个滑行步按高度筛选，在机体坐标系内用分离轴检查接触。接触时退回上一步并驻车。回退沿最近 201 个位置与航向样本反向插值，每一步重新检查净空。
- `sim/taxiways.js` 为机位标线、辅助路径、世界视角和六个机位共用坐标。`render/world-scenery.js` 在各飞行场景复用车道、玻璃幕墙和屋顶模型。步行登机时只替换当前机位的外壳。`sim/walk.js` 的 `gateAlignment` 固定站房，在机门与站房之间对齐活动廊桥和旅客。
- `ground.contacts` 为五个轮组各保留最近一次开始承重的时间、位置、速度与滑差。轮胎加速期间按轮载、滑差及轮缘速度变化累加相对强度。`render/spray.js` 根据模拟时钟重建短时烟迹，雨夜按各主轮组的历史轮载还原喷雾。`ui/sound.js` 读取轮载突增、滚动与滑动强度，复用两个连续噪声通道。它们不参与受力积分或存档。
- `sim/seat-motion.js` 在物理步内更新主轮、前轮和机体纵横向惯性状态。舱内外视点共用这一状态。驾驶舱深度遮罩和交互投影仍使用同一台相机，设置只在渲染层衰减，声音通过 `ui/sound.js` 读取独立冲击包络。系统减少动态效果优先于用户设置。
- `sim/wet-trail.js` 仅对湿跑道在物理步采样机位、速度与四个主轮组轮载，`render/spray.js` 在顶点着色器中按粒龄读取环形缓冲。卸载后已喷出的水雾可继续消散。
- 喷溅起点取每组最后一轴的胎肩。按当前通道的视口高度与投影矩阵换算粒径，反射通道使用自己的缓冲尺寸。下防撞灯与水雾共用 `sim/beacon.js` 的通电脉冲。模型更新减震和姿态后把灯珠传给 `reflection.js`，镜面只保留本帧位置与强度，不持有飞机节点。`runway-surface.js` 的 `wetBeacon` 在铺装片元计算视线、灯位、积水和粗糙度的共同响应，着陆灯与防撞灯分别供电。该反光使用简化的微表面分布，未单独投射机腹灯的阴影。
- 在场景绘制前读取机身灯位时，通过 `render/light-position.js` 标记灯珠到根节点路径中冻结局部变换的节点，使其世界矩阵跟上本帧的机体姿态。灯晕、雾中光锥和机腹灯高光共用此路径。地面着陆灯另由 `runway-surface.js` 的 `landingBeam` 近似。跑道、标线、混凝土和草地共用同一方向与衰减范围，草地采用自身高度和漫反射颜色。
- 转屏时先释放旧的投影热点。相机偏移主点后，湿地反射要按完整视锥的高度翻转裁切窗口，接收材质仍翻转屏幕纵坐标。避免在短横屏上将轮胎影像平移两倍的取景偏移。
- `sim/rollout-log.js` 捕获接地过程的离散事件，格式为事件编号、相对时间（百分之一秒）、沿跑道位移（米）、地速（节）。`ui/preferences.js` 在历史摘要中可选保存经过检查的事件数组，`ui/rollout.js` 在暂停和历史页共用同一张表。旧记录不需要迁移。
- `sim/wing-response.js` 在初始受力计算后建立 `a.wings`，按左、右顺序存放翼尖位移（米）与速度（米/秒）。每次 `step` 完成后更新，覆盖弹跳、牵引与地面回退。气动滚转系数与 `controlMoments` 共享。外观响应不反向修改刚体受力。`render/aircraft.js` 将两侧位移分别传给蒙皮、操纵面、翼灯、发动机和气流示意，机外发动机镜头直接读取右外侧发动机的位置。
- `sim/flight.js` 包含七个练习场景和两个从机位开始的全程飞行场景、姿态积分、接地与弹跳判定、停机离座与后续滑行。步长为 1/120 秒。切换机位不会重置飞行。单帧最多累积 0.25 秒的真实时间，弱设备上可能低于实时速度。
- `sim/systems.js` 接受驾驶舱、快捷键和触屏共用的操作指令，管理母线供电、液压余量、四路油泵、油门杆、扰流板、反推和自动制动。APU 和发动机分阶段启动。手动刹车解除自动刹车，前推油门解除地面减速装置。反推套筒位置与转速分开积分，发动机减速后才可恢复正推。
- `sim/guidance.js` 根据跑道近似下滑道、横向误差、空速与姿态生成俯仰和坡度指令。自动油门根据阻力估算与速度误差调节推力。APP 独立跟踪 LOC 和 G/S 的预位与捕获。辅助着陆功能另负责自动拉平和滑跑转向。TO、GA 分别控制起飞和复飞的引导需求。位置和速度始终经过同一物理积分器。人工输入、设备不可用等事件能解除自动控制。
- `sim/fmc.js` 保存数字输入、暂存修改和页面选择。执行键验证航向、高度、速度等目标。DIR 指向当前航线的进近点，只提供侧向引导。这里没有完整的导航数据库。
- `sim/cabin.js` 管理全舱信号、应急照明、地面服务供电、分区灯光、乘务呼叫和广播计时。正常供电随航电和地面服务状态变化。应急灯可由乘务接通，恢复后继续遵循顶板档位。模拟时间推进时更新备用电源和广播。
- `sim/walk.js` 在停机位置建立机体局部坐标系。室外、登机梯、主客舱、内楼梯、上层和候机厅共享一个行走状态。机翼、发动机等位置使用局部坐标，航站楼入口和障碍物使用机场世界坐标。起落架、速度、推力和着陆结果决定可否离座。步行时推进步行和客舱时间，驾驶舱接管后恢复飞行积分。完成的着陆保留原停机位置和飞行记录，离座执行简化停机，重新登机保留驻车状态和襟翼。
- `sim/gait.js` 用水平位移算出左右鞋底所在的踏级，再求大腿和膝关节角度。上下楼共享踏面位置。平地步幅由累计移动距离驱动。
- 仿真域通过 `surface(x,s)` 回调查询地表。测试可直接注入地表函数，无需启动 Three.js。飞行中的飞机没有独立的建筑物碰撞体、结构损伤、经过标定的飞行包线或完整航电系统。

### 三维场景

- `render/view.js` 持有 WebGL 渲染器，管理相机、天空、雾、光照和阴影，负责场景创建与销毁。机库只在视图或窗口变化时重画。软件 WebGL 使用同步栅栏控制排队帧数。
- `aircraft.js` 装配飞机。机身、机翼、发动机和轮组分别位于 `fuselage.js`、`wings.js`、`turbofan.js` 和 `undercarriage.js`。曲面构造与合并位于 `airframe-geometry.js`，蒙皮、舷窗和灯光贴图位于 `skin.js`。`livery.js` 沿机身绘制飘带，复用一张矢量字标生成的透明纹理，按机身、垂尾和发动机的局部坐标定位，分别校正两侧阅读方向。
- `finish.js` 为漆面和金属分开设置纹理与粗糙度。着色器按模型坐标计算接缝附近的遮蔽，按视线和表面法线近似天空与地面反光。跑道条纹和灯光使用简化投影。香港低空的白天远山由全景纹理按方位和高度混入天空。
- `render/airport-walk.js` 在首次离座时装配客梯、候机厅和机长。出入口的几何和碰撞约束使用相同的参数。登梯与进入候机厅时缩短跟随距离，近墙时切到眼高。客梯与机舱跟随本次停机位置重新定位。
- `people.mjs` 把九个静态 GLB 的索引、位置、法线、UV 和三张材质图打成 `assets/people.bin`。常规构建直接读包。重新导入时，按 NOTICE 的 Mint 页面名准备八个 GLB，机长来自 assets/captain.glb。使用 Node 与 FFmpeg 运行 `node people.mjs 模型目录`。浏览器按人解压，贴图从内存 URL 加载后撤销 URL。
- `render/captain.js` 拆分粘连的袖口、补内衬，沿三角网格计算蒙皮权重，绑定 13 根骨骼。脚底和伸手按姿势求解。等候者共用贴图，骨骼和衣料染色独立。卸载场景时释放骨骼、材质和几何缓冲。
- `sim/gate-layout.js` 为候机厅几何、碰撞和路径搜索提供同一组障碍轮廓。`sim/boarding.js` 管理候机区、廊桥转角、地面和楼梯的交界面，采用玩家当前楼层区分桥上和桥下。`render/gate-hall.js`、`gate-stairs.js` 与 `jetway.js` 构建场景。推出后建筑留在机坪，廊桥退出显示。
- `render/gate-envelope.js` 和 `gate-envelope-shops.js` 分开生成楼体与零售空间。`gate-fittings.js` 批量合并家具与设备，`gate-signs.js` 提供随航班改变的标识图集。`bridge-finishes.js` 处理廊桥顶棚、钢材、地毯等表面。
- `render/gate-floor.js` 叠加水磨石、铺装分缝、接触阴影与绒毯。`gate-reflection.js` 使用第 3 层的虚拟相机和斜裁剪面绘制室内倒影，复用主镜头的日照阴影。两扇出入口外保留短距离渐隐区。离开场景时释放离屏缓冲。
- `sim/passengers.js` 根据步行时钟、行进距离、验票停顿和固定座位计算旅客姿态。暂停时冻结，跟拍只改变观察相机。`render/travellers.js` 把姿态映射到模型、拉杆箱、票证、感应灯和接触阴影。乘客视角下人物随客舱变换。
- `render/interior-materials.js` 解码内饰图集。驾驶舱与客舱分别持有 GPU 纹理，切换航段时客舱资源可单独释放。颜色使用 sRGB，法线和环境遮蔽、粗糙度通道在线性空间计算。相同表面的多个材质复用贴图。
- `render/upholstery.js` 为每类座椅部件生成实例，沿过道每半米更新一次近排和远排的分组。`render/cabin-surfaces.js` 管理地毯、舱壁、分层玻璃和五金件。舷窗沿内框裁切，保留外部实时画面。反射高光根据观察角度近似计算。
- `render/standby.js` 从飞行状态读取俯仰、滚转和磁航向，驱动备用仪表。主仪表、键帽和面板保留原来的操纵接口及中文提示投影。
- `render/passenger.js` 组装主客舱。座椅、座脚、扶手及扣具批量实例化。按贴图坐标裁去舷窗开口，透过窗户可见同一个机场与机翼。`render/first-class.js` 组装收窄的机鼻，`render/upper-deck.js` 组装内楼梯和上层，`render/business.js` 和 `render/cabin-finishes.js` 共享座椅与材质。全程模式沿内梯走到上层舱门后切换驾驶视图。客舱在首次观察或离座时装配。观察机位随机体位置和姿态变化，步行时对齐地面客梯。着色器在客舱局部坐标中对各区亮度插值，安全带灯箱、呼叫指示和应急引导线独立更新。
- `lens.js` 从深度缓冲计算景深，并按空速模拟跟拍时地面拖影。均衡与精细画质下，低空白天侧拍、机场观察和机库发动机镜头在设备支持浮点颜色缓冲时启用，其他情况采用直接渲染。
- `terrain.js` 解码区域高程与卫星瓦片，`height-grid.js` 过滤尖峰和碎片。地形生成器处理跑道找平、近岸和边界。海面、港区、码头和城市材质分别由 `ocean.js`、`harbour.js`、`port.js`、`city.js` 管理。楼体按街区批量实例化，按尺寸生成立面 UV。城市覆盖率和阴影储存在同一纹理的不同通道，依据地形坡度和海拔混合街区与林冠。
- `airport.js` 装配机场，`airfield.js` 管理道面和灯光反射，`concourse.js` 管理航站楼，`tower.js` 管理塔台。`apron.js` 管理廊桥、投影、标志和停机位分配，`ground-fleet.js` 与 `ramp-jets.js` 分别管理地勤车和停场机。机库在 `hangar.js`。环境反射探针、平面反射、干跑道胎烟与湿跑道喷雾分别由 `probe.js`、`reflection.js`、`spray.js` 实现。
- `primitives.js` 提供通用几何体与场景资源释放。切换航段时回收纹理、缓冲区、阴影与反射渲染目标，继续使用同一个 WebGL 上下文。

- `service-lots.js` 共享维修区的楼体尺寸、静态投影和步行边界。`height-grid.js` 只在海岸交界处细分网格，两侧单元共用采样点。
- `rain.js` 根据模拟时钟与动压更新水珠。`flightdeck.js` 复用实例缓冲和风挡覆盖范围。回放检查锁定外景，同一时刻重复渲染应得到相同的雨滴分布。

### 显示与构建

- `ui/surface-map.js` 读取前轮位置、候选出口、拖车路径和滑行轨迹，不在显示层推算操纵。开始滑行当帧即计算里程。自动滑行只驱动独立前轮转向输入。
- `ui/air-map.js` 读取 `journey.js` 导出的绕飞半径与转弯点，投影至航向向上的导航屏。航向预选、实时直飞方位和当前航向分别存取。采用 `guidance.js` 中生效的横向模式，捕获前不会提前绘制已接通的航向道。
- `ui/preferences.js` 逐项恢复旧设置，按航班更新记录。暂停、继续滑行和重新登机保留同一架飞机的累计数据。
- `tests/input-browser.mjs` 用 Chromium 的触控和键鼠事件验证接管、只读说明、暂停和失焦。`tests/audit.test.mjs`、`tests/systems-audit.test.mjs` 和 `tests/ground-audit.test.mjs` 保存本次审查的复现场景。

- `render/flightdeck.js` 共用世界渲染器，单独设驾驶舱相机。绘制完室外后清理深度缓冲，叠加座舱内衬、仪表和立体部件。前视和全舱有各自的内衬网格，自动驾驶面板、中央操纵台、顶板和飞管是全舱的局部取景。材质和机构分在 `deck-parts.js`、`deck-equipment.js`、`cdu.js`。
- `ui/deck-input.js` 以手柄和旋钮的局部矩形四角投影更新可点击区域。按钮捕获指针，在松开或取消时释放。驾驶盘产生与键盘同类的控制输入。所有控件共享仿真状态，换机位不改动输入目标值。
- `ui/deck-tips.js` 接收鼠标、触屏与键盘焦点事件，按投影位置显示 `ui/explain.js` 返回的中文说明。动态读数与面板共用同一架飞机的状态。只读提示不派发指令。`ui/service-panel.js` 负责切换客舱视角与两种角色的面板。
- `ui/landing.js` 生成不同着陆阶段的操作提示、偏差条与评分摘要。高度以模拟跑道为基准，驾驶舱高度带则显示海拔。
- `render/a380-shell.js` 建立驾驶室风挡、舱顶、座椅和两侧导航控制面板。`render/a380-station.js` 负责回望视角的仪表、飞管和中央台。主屏共用实时仪表图集，调光值分别应用到材质。面板状态没有变化时复用纹理和实例矩阵。`render/a380-fcu.js` 在现有控制面板上绘制数字和刻度。`render/a380-trim.js` 为驾驶机位增加仪表边框和风挡反射，保留原有的控制区和深度预通过程。
- `ui/instruments.js` 将主仪表和飞行指引绘制到共享纹理。双座与机长视角直接读取同一张纹理。 `ui/cabin.js` 准备双座内衬和风挡遮罩。气动面板读取仿真数据，翼上流线和力箭头用于解释趋势。声音由 `ui/sound.js` 实时合成。
- `ui/map.js` 按跑道参数在卫星底图上绘制起点、滑行道和方向，支持缩放。显示地图与渲染地形共用底图，程序化街区仅在三维场景叠加。
- `build.mjs` 从仓库 `static/vendor/three/0.185.1` 引用 Three.js，用 esbuild 将代码、图片和区域数据嵌入一个 HTML。ZIP 版将地球和场景资源分别放入同目录的 earth-data.js 和 scene-data.js，由 HTML 的普通脚本标签先行载入，另带工具清单和许可。常规构建读取已有的数据档案，手动运行素材导入脚本才会从数据源下载瓦片。
- `station-lens.js` 只处理航站楼步行相机。主画面绘入线性半浮点缓冲区，深度用于半分辨率环境遮蔽和边缘加权还原。四分之一分辨率亮部纹理扩散条灯的高光，最后做一次色调映射。渲染路径切换时保留原有遮挡、反射和碰撞逻辑。未开启相机处理时直接绘制。
- `terminal-curb.js` 共用跑道的沥青纹理，附加轮迹、排水口和积水遮罩。酒店、停车楼和玻璃幕墙按楼层映射同一张立面图集。实心楼体、前后错层的窗面与树池分开绘制。
- `asset-codec.mjs` 保留通用的 4 字节转 5 字符格式。独立页面的内联脚本把 13 位编码成 2 个字符，排除小于号、引号和反斜线，按原始长度还原尾段。测试逐个比较归档内容。WebP 进入浏览器时恢复为 data URL，保留原始字节。构建不按 HTML 大小拒绝打包。独立离线 HTML 内嵌全部资源。ZIP 入口只带程序、清单校验和界面，贴图增量不再计入入口。
- `tests/flight.test.mjs`、`tests/procedures.test.mjs` 和 `tests/landing.test.mjs` 检查物理趋势、回放一致性、接管、触地和系统联动，`tests/geometry.test.mjs` 用真实 Three.js 网格检查翼面铰接、轮胎高度和扭力连杆，`tests/terrain.test.mjs` 检查高程和离散海岸，`tests/walk.test.mjs` 检查步行碰撞、双向上下机、坐标与踏步，`tests/browser.mjs` 使用打包版。视觉回放由 `tests/review.mjs` 临时装入 `tests/replay.js`，调用产品的步进函数和渲染器。`tests/interactive.mjs` 通过浏览器派发实际鼠标和键盘事件，按指定模拟时间步进。测试入口不会打入产品。

## 三层航站楼

- `sim/terminal.js` 用米表示局部平面坐标 u、d，原点是原登机厅商铺之间的连廊。u = x + 12，d = −92 − z，正 d 指向陆侧。楼层高度依次为 −4.8、0、5.6 米。旧登机口与 L2 同高，登机厅仍由 `sim/boarding.js` 处理。
- `render/terminal-{departures,airside,arrivals,transport}.js` 同时定义各自的静态占地表和用注入的绘制函数构造设施的逻辑。建立占地表时不访问 DOM、纹理加载器或渲染上下文。`sim/terminal.js` 与 `ui/terminal-map.js` 共用同一批碰撞边界。人物、坐席和轨道的区域检查在相应的单元测试中。
- `sim/flight-walk.js` 处理空中的驾驶权交接。每个固定步只对同一架飞机调用一次飞行动力学和航迹记录，步行输入单独推进机身局部坐标。地面停机、客梯和廊桥不会在空中启用。世界视角暂停模拟，定位点按机身的偏航、俯仰和滚转变换到地景坐标。
- `render/cabin-walk.js` 为地面和空中共用同一套机内相机避障与内梯步态。空中人物在局部坐标中更新骨骼，避免长距离坐标引起浮点抖动。`render/cockpit-entry.js` 只在靠近驾驶舱时装配驾驶室，门的开合跟随位置。驾驶舱屏幕和操纵机构读取原来的飞机状态。
- `sim/walk.js` 以固定步长推进手动行走和自动路径。导航先测直线，再在半米网格上广度优先搜索，以精确碰撞边界简化折线。跨楼层路径在扶梯两端连接，手动进入扶梯时被步级输送。电梯按进厢、关门、升降、开门和出厢分段，摄像机与轿厢共用高度。
- `render/terminal-traffic.js` 定义路面、停放车辆和交通循环。车辆与驾驶员使用相同的运动函数。`road-car.js` 按车身和表面类型生成网格批次，静止车辆复用矩阵。驾驶员复用扫描人物并使用独立骨架。`terminal-coach.js` 处理巴士，`terminal-curb.js` 处理路面和绿化，`terminal-underground.js` 管理车库标记和列车风挡。
- `build.mjs` 在打包时无损压缩两地的地形和图表文件，首次请求相应数据时解压一次。图像和人物资源保持自己的编码。构建时单独检查市场入口大小。
- `render/terminal.js` 按需创建楼层。只在扶梯附近保留相邻楼层。共享显示器图集与静态图集在增加新设备时更新。材质由 `terminal-kit.js` 复用机舱材质库，`terminal-shell.js` 管理建筑、门和石材接触阴影。几何体按形状和材质实例化，细小物件再按区域分组。主相机进入楼内用第 5 层，地面倒影用第 4 层，登机厅仍使用原来的第 3 层倒影。镜面相机使用实际楼层高度裁切。
- `render/terminal-movers.js` 控制扶梯和步道。`terminal-people.js` 从登机旅客扫描网格池中复用角色，近景最多 20 个。场内角色沿预设路线移动，或在指定柜台、座位和队列活动。原廊桥登机的进度在新楼内保留，避免长距离步行到达时登机已结束。
- `tests/terminal.test.mjs` 覆盖地图中的全部点位和上下机衔接。`tests/terminal-browser.mjs` 在断网的浏览器中操作实际构建产物。设置 `REVIEW_DIR` 并执行 `node tests/review.mjs terminal-review` 能以相同的相机参数重拍三层场景。

### 乘客接触点与行走声音

- `sim/seat-support.js` 将商务座扶手顶面和控制台位置同时提供给座椅网格与乘客姿态解算。左右手根据局部掌形分别计算接触高度，骨盆不随坐姿呼吸平移。
- `sim/walk.js` 只在跨过步态相位或楼梯踏步时写入落脚时间、地面类别和速度状态。`ui/sound.js` 在 HUD 更新时去重并调度最近 350 毫秒内的落脚事件，最多三次。连续重绘、暂停、跟拍和切换场景不会重新播放旧脚步。
- 声场共用同一个 Web Audio 上下文和噪声缓冲区。APU 音调和增益读取 `apuSpeed`，送风读取 `overhead.active`。漫游时根据 L1 门口的位置在机坪与客舱之间混音。用 `node tests/sound-browser.mjs` 离线渲染和比较两机型的采样值。

### 漫游引导

`sim/walk.js` 中的 `interiorPath` 只生成路径，预览和执行复用该函数。启动自动步行后，`routeDistance` 读取剩余路点和当前位置，对内梯、客梯和 `sim/boarding.js` 中的两段坡道补足斜长。航站楼多层导航仍显示楼层。路线只保存在本次步行状态中。使用 `node --test tests/walk-guidance.test.mjs` 将提示长度与逐帧实际位移对照。

`ui/walk-tools.js` 用 ResizeObserver 观察单行自然宽度和可用空间。展开后同一组按钮改为网格，航班状态继续控制按钮可见性。面板只改变显示方式，步行路线、视点和飞机模拟沿用原来的更新循环。`node tests/walk-tools-browser.mjs` 检查窄屏、横屏、宽屏、触控选择和离座限制。

### 雨夜降水与风挡

`sim/rain.js` 从湿天气预设和相对机场高度得到局部降雨强度，跑道状态仍读取 `a.wet`。`stepPanel` 在物理步中更新风挡外侧水膜和内侧雾量，座舱镜头不参与积分。静态水膜与动态雨滴共用覆盖率，局部雨刷遮罩继续读取左右电机。音频读取当前降雨强度，积存在玻璃上的水不产生新的撞击声。浏览器复查可用 `node tests/review.mjs rain-cruise rain-approach`，音频检查可用 `node tests/sound-browser.mjs`。设置 `RAIN_AUDIO` 路径可导出 24 kHz 单声道有符号 16 位小端 PCM。
