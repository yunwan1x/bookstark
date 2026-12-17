# 明珠漫步 · 城市生成实施入口

后续设计和开发以[城市生成设计与实施规范](../../docs/mingzhu-walk-city-generation.md)为准。原讨论稿已并入该文件。此处只维护游戏侧的代码位置、验证方法和实际版本记录。

- **先查[建筑、小区与单独照片保护名录](../../docs/mingzhu-walk-protected-sites.md)和[专项地图索引](../../docs/mingzhu-walk-site-index.md)**。先排除已确认及专属对象，再生成普通区域。改共享材质、模板、门址或路网时也要对比保护范围，避免间接覆盖。当前由实施者按名录核对。
- 新区域再读[既有地图来源与增量流程](infill/README.md)。其中的旧包编号、数据快照和临时目录属于当时的构建记录。复用前核对当前版本，避免把历史基准直接套用到新城市。
- 楼门、场馆、院内道路、绿化、街道和高架的构建细节见[街区生成说明](DISTRICT-GENERATION.md)。
- 地图样式和通行规则分开维护。先确认要改的是底图、生成规则、区域风格，还是运行行为。精修地点的例外要落在数据或专用模块中。

## 按改动查实现与测试

新版入口见 [README 的源码入口](README.md#源码入口)。下方历史记录中的 `build_v3.py` 游戏补丁已移入 `src/core/game.js.in` 和对应 JavaScript 文件。地点到达查 `src/world/arrival.js`，主循环查 `src/core/frame.js`，扶梯查 `src/landmarks/zhengda-mall.js`。地图和打包脚本位于 `scripts/`，浏览器回归脚本位于 `tests/`。


在本目录运行。修改游戏源文件后先执行 `python3 build_v3.py` 生成测试包。浏览器测试使用项目现有的 Playwright 环境。先按下表选择相关项，涉及多个系统时再验证整条玩家路线。

| 修改对象 | 优先查看 | 可用检查 |
|---|---|---|
| 街区辨识度、同排门面、街边设施、公共空间和停车标线 | [3.138.0 实施记录](#v31380)、`src/buildings/precinct-kits.js`、`src/roads/street-detail-art.js` | `node qa-auto/district-rules.mjs`、`node tests/qa_auto.mjs identity`，先按实施记录准备测试数据 |
| 底商去重、活动、四季和停车 | [3.137.0 实施记录](#v31370)、`src/world/district-mods.js`、`src/commerce/market-mix.js`、`infill/retail-profiles.mjs` | `node qa-auto/life-rules.mjs`、`node infill/retail-profiles.mjs`、`node tests/qa_auto.mjs life` |
| 普通住宅室内与挂画 | `src/buildings/decor-styles.js`、`src/buildings/decor-details.js`、`src/buildings/room-surfaces.js`、`src/landmarks/venues/museum-art.js`、`qa-auto/nga-catalog.py` | `qa-auto/decor-rules.mjs`、`qa-auto/gallery-recovery.mjs`、`qa-auto/nga-browser.mjs`，浏览器场景 `estates` |
| 清晰度、俯瞰和驾驶显示 | `build_v3.py`、`src/core/render-budget.js`、`src/airport/airport-trainer.js`、`src/vehicles/driver-cabin.js`、`src/ui/drive-map-canvas.js` | `node tests/qa_stroll_checks.mjs`、`node tests/qa_auto.mjs visual-flight`、`node tests/qa_auto.mjs visual,pickmap mobile`、`node ../mingzhu-visual-31210/audit-alias.mjs` |
| 普通补图屋顶和街景材质 | `src/buildings/roof-profile.js`、`src/world/infill.js`、`src/world/flight-city.js`、`src/buildings/facade-finishes.js`、`src/rendering/ground-finishes.js` | `node qa-auto/visual-rules.mjs`、`node tests/qa_auto.mjs altitude,cover-flight` |
| 补图、建筑轮廓、高架与飞行远景 | `infill/`、`scripts/pack_maps.py`、`src/world/infill-transport.js`、`src/world/flight-city.js` | `node tests/qa_auto.mjs infill,altitude,flyover` |
| 高架与高速标志、收费广场 | `src/roads/elevated-guide.js`、`src/roads/elevated-signs.js`、`src/roads/expressway-kit.js`、`src/roads/toll-plaza.js` | `node qa-auto/elevated-rules.mjs`、`node tests/qa_auto.mjs elevated`、`node tests/qa_auto.mjs plazas`、`node tests/qa_auto.mjs gate-route` |
| 地表覆盖与区域植被 | `infill/cover.py`、`src/world/land-cover.js`、`src/core/city-kit.js`、`src/environment/trees.js`、`src/world/flight-city.js`、`src/ui/drive-map-canvas.js` | `node qa-auto/cover-rules.mjs`、`node tests/qa_auto.mjs cover,cover-flight`，另测 mobile |
| 城市风格、道路断面、骑行道 | `src/core/city-kit.js`、`scripts/pack_streets.py`、`src/roads/street-sections.js` | `node qa-auto/street-rules.mjs`、`node tests/qa_auto.mjs sections` |
| 护栏、绿化、路灯、视线与通行 | `src/roads/road-gardens.js`、`src/roads/road-clearance.js`、`src/rendering/street-lighting.js` | `node tests/qa_auto.mjs clearance`、`node tests/qa_auto.mjs gardens` |
| 玩家步行穿越绿化带 | `src/roads/road-clearance.js`、`src/core/integration.js`、`src/vehicles/auto-travel.js`、`build_v3.py` | `node qa-auto/walk-rules.mjs`、`node tests/qa_auto.mjs walking-verge`、`node tests/qa_auto.mjs walking-verge mobile` |
| 交通灯、指路牌、过街与等灯 | `src/roads/junction-signals.js`、`src/roads/junction-surface.js`、`src/roads/road-furniture.js`、`src/traffic/intersection-life.js` | `node tests/qa_auto.mjs wait-signal,signals`、`node tests/qa_auto.mjs clearance` |
| 自动前往、封路、车行与步行衔接 | `src/roads/street-navigation.js`、`src/vehicles/bicycle-navigation.js`、`src/vehicles/auto-travel.js` | `node tests/qa_auto.mjs closure`、`node tests/qa_auto.mjs yard-nav,approaches` |
| 自由驾驶、地表阻力与受阻借道 | `src/roads/drive-surface.js`、`src/roads/road-clearance.js`、`src/roads/road-gardens.js`、`src/roads/street-sections.js`、`src/vehicles/auto-travel.js`、`src/core/integration.js`、`build_v3.py` | `node qa-auto/surface-rules.mjs`、`node qa-auto/obstacles.mjs`、`node tests/qa_auto.mjs verge`、`node tests/qa_auto.mjs verge mobile`、`node tests/qa_auto.mjs speed` |
| 医院、学校、商场、办公、工业与酒店 | `infill/facility-lots.mjs`、`src/buildings/facility-plan.js`、`src/buildings/facility-parts.js`、`src/buildings/facility-annex.js` | `node qa-auto/facility-rules.mjs`、`node tests/qa_auto.mjs facility-visits`、`node tests/qa_auto.mjs facility-visits mobile` |
| 院内道路、入口、华地润园 | `src/landmarks/campus.js`、`src/assets/runyuan-lanes.json`、`src/assets/runyuan-wayfinding.json` | `node tests/qa_auto.mjs campus-check`、`node tests/qa_auto.mjs runyuan` |
| 建筑、场馆、商铺、住宅 | `scripts/pack_buildings.py`、`src/venue-catalog.json`、`src/buildings/city-rooms.js`、`src/commerce/retail-streets.js` | `node tests/qa_auto.mjs facilities`、`node tests/qa_auto.mjs apartment`、`node tests/qa_auto.mjs toys` |
| 地铁地面口、扶梯与换乘 | `src/metro/metro-kit.js`、`src/metro/metro-passage.js`、`src/metro/metro-guide.js`、`src/metro/metro-art.js` | `node tests/qa_auto.mjs connections` 和 `node tests/qa_auto.mjs connections mobile` |
| 私人两轮车与居民车流 | `src/vehicles/two-wheel.js`、`src/vehicles/mobility-kit.js`、`src/vehicles/shared-cycles.js`、`src/vehicles/cyclists.js`、`src/vehicles/rider-districts.js`、`src/roads/street-sections.js`、`src/landmarks/campus.js` | `node qa-auto/rider-rules.mjs`、`MZ_FLEET_SEED=194 node tests/qa_auto.mjs riders,ride-coverage` |
| 共享骑行、快递和摊位 | `src/vehicles/mobility-kit.js`、`src/vehicles/shared-cycles.js`、`src/vehicles/player-bike.js`、`src/vehicles/cyclists.js`、`src/commerce/stall-market.js` | `node tests/qa_auto.mjs curb-audit`、`node tests/qa_auto.mjs connections` |
| 地图、地点搜索、地铁 | `src/ui/drive-map.js`、`src/metro/drive-metro.js`、`src/metro/metro-ride.js` | `node tests/qa_auto.mjs pickmap`、`node tests/qa_auto.mjs metromap`、`node tests/qa_auto.mjs stations` |
| 街道细节与行为 | `infill/street_context.py`、`src/roads/street-detail-plan.js`、`src/roads/street-detail-art.js`、`src/roads/street-details.js`、`src/characters/behavior-mods.js` | `node tests/qa_auto.mjs city`、`node tests/qa_auto.mjs city mobile` |
| 路况、分级模拟和换乘 | `src/core/city-simulation.js`、`src/transit/trip-legs.js`、`src/transit/taxi-network.js`、`src/transit/taxi.js` | `node qa-auto/simulation-rules.mjs`、`node tests/qa_auto.mjs transfer`、`node tests/qa_auto.mjs mobility` |
| [枢纽与游憩数据](REGIONAL-HUBS.md) | `infill/hub_map.py`、`infill/hubs.py`、`src/transit/regional-system.js` | `python3 infill/verify-hubs.py`、`node infill/verify.mjs` |
| 机场运行、三层 T2 与跑道 | `src/airport/airport-plan.js`、`src/airport/terminal-plan.js`、`src/airport/airfield.js`、`src/airport/airport-flight.js` | `node qa-auto/runway-rules.mjs`、`node tests/qa_auto.mjs air-hub,flyover,altitude` |
| 站场、机车、港口和船舶 | `src/transit/rail-landmarks.js`、`src/transit/regional-rail.js`、`src/world/transport-profiles.js`、`src/landmarks/harbour.js` | `node qa-auto/transport-forms.mjs`、`node tests/qa_auto.mjs rail-hub,port-hub,hub-places,hub-fleet` |
| 公园、游乐和乘坐镜头 | `src/world/regional-park.js`、`src/transit/ride-window.js`、`src/ui/player-view.js` | `node tests/qa_auto.mjs park-hub,rail-hub,port-hub mobile` |
| 整车涂装、车牌、用途与配件 | `src/vehicles/road-fleet.js`、`src/vehicles/fleet-art.js`、`src/commerce/commercial.js`、`src/vehicles/vehicle-surfaces.js` | `node qa-auto/fleet-rules.mjs`、`node qa-auto/livery.mjs`、`node tests/qa_auto.mjs coats,paint,wraps` |
| 车流、乘客、视角和碰撞 | `src/traffic/roaming-traffic.js`、`src/vehicles/driver-cabin.js`、`src/traffic/drive-impact.js` | `node tests/qa_auto.mjs passenger`、`node tests/qa_auto.mjs cabin`、`node tests/qa_auto.mjs impacts` |

`tests/qa_auto.mjs` 的第二个参数可选 `mobile`，例如 `node tests/qa_auto.mjs facilities mobile`。按改动范围选择桌面键盘和触屏检查，覆盖相关的选点、接管或操作提示。记录自动化、浏览器模拟和真机验证的区别。表中列出的是可用命令，是否运行和结果以每次记录为准。

## 实施记录

### 2026-12-12 · 3.114.1 · 合肥游戏区域

- **已上线**。新增过街等候和折返空间保留，沿用已接入的分级道路、灯控与院内道路生成模块。地面入口与高架通行不能仅凭平面位置判定。
- **路口抽检**。本次地图有 76 处配置灯控的路口。对横排、竖排和方向灯各抽取一处检查相位与分层，另测等灯后恢复自动前往。过街路径检查覆盖 153,216 个采样点，未发现与生成的道路隔离设施相交。
- **院内检查**。8,352 段道路、319,779 个采样点，检查未发现孤立路网、树木或绿带占道及固定障碍阻断。抽测小区、校园和医院支路。此统计不表示所有小区或每条车道都已经逐一驾驶验证。
- **交付检查**。校验 232 个线上资源，在 Chromium 中使用下载的发布包验证加载、地图搜索、进入玩具店及回到 201 玄关。场馆入口另用浏览器模拟触屏检查。尚无本版实体手机性能结论。
- **后续待验证**。自动完成整条出门到商场的往返路线、未精修对照街区和跨城市重复生成。回退前核对上一版本 3.114.0 的地图数据。

### 2026-12-12 · 3.115.0 · 合肥全区本地构建

- 地图快照、地面与空中层、交通层、楼门、院路和种植点按当前区域重算。相同底图输入产生了相同的道路和建筑补图几何。新增用地分类、临街商业、区域车流和地面标线。未引入新的在线数据源。
- `infill/verify.mjs` 校验 508 项专项几何、65 处小区定义文件、23,737 个原楼门及华地润园 29 段院路。1,776 个楼门排除在分区重配之外。几何比较不代替逐处照片复核。
- 院内 8,350 段道路，抽样 319,765 点，未检出孤立路网、绿带占道、树木冲突或固定阻断。小区、医院、学校抽测驾驶。华地润园三个入口可到 3 栋附近，步行可进门厅。
- `node qa-auto/district-mods.mjs` 校验分区、逐铺商品、重复生成、余额不足、满袋、无效订单及购物袋恢复。浏览器 `commerce` 检查地图搜商品、选点直达、进门、进入 101、购买及余额。室内走位使用测试脚本，分别验证键盘和模拟触屏交互。
- `kit` 对区域车流取样，598 个交通参与者中有 57 辆出租车和 3 辆配送车，检查了货车模型出现在场景中及对应外形参数。统计不含其他独立交通模块。新增商铺和车辆的配置入口分别为 `src/commerce/tenants.js`、`src/world/district-mods.js` 和 `src/landmarks/swan/swan-traffic.js`。
- 灯控配置共 79 处，新增 3 处为推断。浏览器复测检查车流、河运和铁路移动，8 条增补路线连通。75 个未接入主分量的道路编号保持分离。升高飞机时视野扩大，抽测城区、外围、水系和铁路远景。
- 临时封路测试首次步行未在 1,400 帧内结束，随后两次分别在 1,241 和 1,222 帧到达，最终使用原测试上限。两次的驾车、自行车、电动车也均到达。保留偶发步行超时为待观察项。

### 2026-12-12 · 3.116.0 · 合肥本地构建

- 高速和高架路牌按有向路网生成，688 处布置点中包含 338 处路名识别及 6 处单向收费广场。实测 30 个分流点与导航出口一致。高速限速只显示有地图值的路段。远景只有路名的标志不代表可驶入。
- 金寨路 6 进 9 出、包河大道 6 进 10 出、集贤路 8 进 9 出。共检查 48 条路径、19,056 个纵向采样和 54 个分隔岛。键盘和 Chromium 模拟触屏各实驾三条通道。六个方向从站前约 63 米自动驶至站后约 63 米，目标误差均低于 1.5 米。实测没有扣玩家余额。未实现真实收费结算及人工窗口停留。
- 保持原有专项场地和院路，重新验证街道断面、通行净空、路口信号、补图和地区模块。还未做实体手机性能测试。原地图和脚本的对照包为 3.115.0。
- 地表覆盖另做离线试算，示例和输出说明在 infill/README.md。诊断图和原始遥感文件均未加入客户端。

### 2026-12-12 · 3.117.0 · 合肥本地构建

- 按[地表与树种规则](infill/README.md)重新生成 30 × 30 公里。900 万个 10 米像元中新增林地 112.0641 平方公里、农田 54.2339 平方公里、草甸 41.9960 平方公里。地面边界内分别为 6.2742、1.6024、2.7689 平方公里。外围仍为飞行范围。
- 低空和室外共用三维林地，街道图、卫星远景和机载图使用同一份分类。既有山体、道路和精修场地保留。新林地依据平地、城市、丘陵和水岸选择 13 种区域树木。株数和混植比为模拟值。
- 实际运行时有 171 条新增或调整过的道路轮廓。生成前从游戏导出，保护修正后的自行车道等。对照图读取最终分类，示意点位可切换。浏览器记录在 `qa-cover/`，实体手机性能与四季变化尚未验证。
- 3.117.0 游戏包在 Chromium 桌面与模拟触屏下复测了 8 个位置、林地重访、126 米至 1,100 米的同位置飞行和地图点选。沿运行时道路中心线每隔最多 2 米取样，1,454,332 个样点均未落入新增地表格。保留原有楼宇与院路检查通过。高空测试另覆盖 4,800 米。

### 2026-12-12 · 3.118.0 · 合肥全区本地构建

- **数据接入**　基于项目已有地表及底图生成 22,500 格环境参数，保留 10 米保护掩膜。4,648 个用地格与补齐路网需要的格子共 5,876 格，全部读到了地理参数。车行图含 60,819 段。沿用已登记的门址、小区和 508 个专项场地，不向在线地图发请求。本版没有加入新的高德地点资料。
- **街景**　浏览器全区扫描在 4,700 个用地格或道路补充格中生成 68,916 处细节。37,982 处贴地细节包括井盖、路面修补、雨水口和道钉。30,934 处立体设施包括长椅、摊位、快递柜、箱柜、分类桶、消防栓、健身器材、隔离柱、灯箱和施工围挡。10 类用地均有落位。按设施占地复核预留车道及过街带、按采样点复核保护范围，两项命中数均为 0。
- **行为与性能**　11,332 处可执行顾客、取件、搬运、健身、看广告等动作的活动点。由时段、区域需求、营业状态和距离决定人物是否出现。摊主和公交乘客另计。近处优先使用骨骼角色，超过预算以批量实例绘制，街景按 48 米格逐帧加载。全区统计数不代表同屏人数。10 类用地各抽查一个有行为的地点，切换俯瞰后碰撞清除，重返后同一种子、同一设施恢复。
- **路况**　模拟时段、周末、天气、到站、候机和比赛需求。附近慢车形成有方向和过期时间的排队记录。导航考虑限高、车宽、路面坡度和缓行代价。单向多车道在前方连续、相邻车道安全时可变道。6 条公交和接驳线路按到站需求调整开门时间。游戏中的站点等待、到站和收费使用游戏时钟和钱包。
- **操作**　地图选点可在步行时叫车，报价含上车前和下车后的步行距离。自驾可选择泊车换步行。地面使用 97 处停车场共 740 个车位数据，正大广场和山姆有专用地库。普通目的地步行到入口，绿光派对有一楼室内路线。201 室可自动出门、乘梯及取车。驾驶时按 N 或点车灯按钮切远近光，雨天开启雨刷，倒车使用后摄像头。任意方向键或触屏摇杆可接管自动行程。
- **检查范围**　`infill/verify.mjs` 校验压缩包与底图、楼栋、道路、地表及环境参数。相对专项保护基线保留 1,776 条原建筑记录。街区规则、场地、道路、地表、导航索引和拥堵测试通过。桌面 Chromium 和模拟触屏分别扫描全区，结果一致。实机性能和逐一驾驶所有起终点均不在本次验证结果内。
- **联程回归**　从华地润园 3 栋 201 室选中绿光派对，使用地图里的泊车乘梯操作。Chromium 桌面键盘与模拟触屏均完成乘梯出门、步行取自用座驾、驾车、正大广场地库 B1-03 泊车、乘客梯上楼、步行到店。两次都出现店铺交互提示。还测试了从地图叫车、上车、在华地润园下车步行到 3 栋、街摊消费二次确认和长椅起坐。
- **复核与回退**　[本地检查记录](qa-auto/simulation-3.118.0.json)含两种输入的阶段、全区分类数、测试入口和包摘要。联程可用 `node tests/qa_auto.mjs home-first` 和 `node tests/qa_auto.mjs home-first mobile` 重跑。与交通参与者的位置和设备运行速度有关，每段耗时会变化。若需回退，使用保留的 3.117.0 完整游戏包和对应的地图资源。
- **临时阻断回归**　桌面和模拟触屏运行 `city,closure`。以起点为中心前 180 个模拟帧封住 8 米以外的区域，检查步行、驾车、骑自行车和骑电动车是否保持导航、等待通行，解封后抵达并停车。两端共 8 例通过。步行遇连续绿化带时先找整段开口，再按实况复核车辆、门禁和临时阻断。按固定间隔检查前进路线，长路段与短距离试探共用相同的起始采样点。另有交错开口、排队后恢复和备用车门的独立规则测试。
- **路口让行**　贴着隔离栏转身按行人的圆形占地判断。车头已越过横向等候车辆时，按车身侧向间距判断能否清空路口。相向、同向和仍在移动的交叉车辆保留常规跟车间距。用实际遇到的两车位置和尺寸做了回归测试，同时检查贴栏转身和向内移动被挡。

### 2026-12-13 · 3.119.0 · 合肥全区已上线

- [本轮实现、实景依据、操作与复测](REGIONAL-HUBS.md)记录了五轮改造。西站、南站和两处港区分别按照片定制。骆岗新增的三层 T2 属于模拟方案，保留老楼。17 个客位和 1 个货位，4 架飞机轮转。跑道扩至约 2,916 × 60 米，14、32 方向均完成起飞测试。
- 复用现有 30 × 30 公里地理底图，另建 11 个站场、26 处站台或作业面，分类 997 段轨道。合肥南站仍使用专用地图。2 港、11 湖可乘船。新增水面 521 处、岛屿轮廓 170 处。15 条游船和货运路线都经过简化岸线及内孔检验。
- 增加 463 处公园和游园地块，其中 175 处有独立体验入口。站场、港区、乐园分帧加载。车船重访复用同一组型号和涂装，客车、货运机车、游船和园区观光车可切换跟随视角。列车另有线路前视，站台与站端横跨依据连续股道间距生成。地图直达范围大于现有可自驾范围。
- **本地复测**　生成数据再次计算的 SHA-256 与打包前一致。原有建筑、道路、地表及 1,674 个导航样本检查通过。按键与触屏模拟从各体验点抽测，外景特写和界面图由浏览器脚本保存到 `qa-auto/`，执行 `node qa-auto/hub-gallery.mjs` 组装离线图册。
- **正式发布**　[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 从 3.114.1 更新到 3.119.0，公开范围和权限不变。为符合市场 256 个文件的上限，打包器将 10 个仅供场景使用的脚本合入 `scenes.js`。发布 ZIP 共 14,480,745 字节，比本地 3.118.0 增加 196,470 字节。线上清单与版本记录一致，逐个下载的 253 个文件共 27,934,643 字节，大小和 SHA-256 均与发布包相符。
- **发布后复核**　使用线上下载的文件在桌面 Chromium 中按 BookStark 沙箱配置加载街景，搜索合肥南站并选中北广场，进入绿光派对后返回 201 玄关。未记录到运行错误，未在实体手机上复测。[发布记录](qa-auto/published-3.119.0.json)含新旧版本标识、包摘要和截图路径。若需回退，使用保留的 3.114.1 完整包及配套资源。

### 2026-12-13 · 3.120.0 · 合肥已有区域已上线

- **驾驶**　侧方和中央的低灌木可以压过，草地、泥地、步道、路肩和骑行道分别影响抓地、滚动阻力和悬架。跨入较粗糙路面有一次动量损失。树干、硬护栏、建筑、受限水面及原地图边界继续生效。公交线路和普通车流保留原路权，原有专项场景及 40 个 `assets/` 文件未变。
- **自动前往**　路网规划结合短距离搜索，车道、路肩、低绿化和整段改道分别在持续受阻 3、6、10、15 秒后尝试。局部借道按路面限速，回到常规路线后收回绿化带通行许可。红灯不触发绕行。持续受阻时复查附近可达停车点或同站其他入口。地库只允许在同一闸口内换角度，指定车位不可替换。两轮车与汽车对堵时检查侧面净空并减速让行。
- **院内通行**　`src/landmarks/campus.js` 按楼栋编号将 7,637 条支路关联到楼栋，途经车辆避开院路的偏好不会改变这些楼栋的首选落客道。浏览器实驾抽测医院、学校和住宅，车停在距各自落客点 1.30、1.54、1.37 米处。该数量按院路记录统计，未逐栋实驾。
- **发布前实测**　Chromium 键盘和模拟触屏在金寨路驶过同一段 1.12 米宽的低绿篱，保持油门时测得车速约从 20.5 降至 16.0 公里/小时，仪表显示灌木。另测铺装路上 200 公里/小时、刹停、模拟触屏接管、地图恢复、三处自驾到达、四种出行模式临时封路、路口等灯和 201 至正大广场 B1-03 泊车再到绿光派对。1,674 组索引与单次算路对照无差异。291,505 个交通位置样本与生成隔离设施重叠 0 例。未在实体手机上复测。
- **发布与复核**　[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 在北京时间 09:37 从 3.119.0 更新到 3.120.0，公开范围和权限不变。发布包 14,486,069 字节，逐个下载 253 个线上文件共 27,948,186 字节，大小与 SHA-256 全部匹配。使用下载文件复跑 17 组受阻测试和地表规则。按 BookStark 沙箱配置打开街景、搜索合肥南站、进入绿光派对并回到 201，未记录到运行错误。详见[发布记录及截图路径](qa-auto/published-3.120.0.json)。保留 3.119.0 原包供回退。

### 2026-12-13 · 3.121.0 · 合肥已有区域本地构建

- **分辨率与边缘**　浏览器提供多重采样，画质设置显示实际采样数和缓冲区尺寸。流畅档按持续帧耗时试降一档，没有明显收益时恢复原分辨率，降低远景负担。软件渲染采用受限档。高画质与拍照独立于动态降档。使用 CSS 视口和绘制缓冲区分离的方式，消除横屏返回竖屏后画布把整个页面撑宽的问题。
- **深度和远景**　普通鸟瞰把近裁面从 0.25 米改为 12 米。飞行按高度和视角调整，驾驶舱及乘客近景另画。保留道路主体，按投影宽度过滤标线。外围建筑与影像衔接，树木、田块及细小纹理分距离淡出。阴影跟随位置对齐光源投影纹素。树冠使用覆盖采样的效果取决于硬件支持。
- **楼宇**　以位置和用途选择普通补图的立面、窗距及屋顶。规则检查覆盖 18,882 条地面记录及 50,933 条飞行记录，分别有 1,276 与 5,824 条符合屋顶收进条件。规则检查验证所有新增顶层的角点在原轮廓内，保留原最高点。飞行实际绘制还受跑道净空过滤、分块加载和镜头范围影响。专项建筑不参加屋顶生成。
- **驾驶和地图**　挡风玻璃下沿在导航、转向或窄屏时提供独立数字显示。远处屏幕使用缩小层级过滤。地图增加机场、港口和医疗图标，选中的步行或骑行行程使用对应路网，列表的自驾覆盖统计仍用汽车路网。菜单里的“环境与设置”可查看清晰度及采样信息。
- **实测**　[明细和包摘要](qa-auto/visual-3.121.0.json)及[离线画面对照](../mingzhu-visual-31210/mingzhu-3.121.0.html)。Chromium 软件渲染，固定 1080 × 660，冻结游戏后横移投影 ¼ 像素，亮度差达到 32/255 的像素占比在正大广场鸟瞰从 2.23% 到 0.96%，飞行 1,800 米从 1.97% 到 0.39%，4,800 米从 4.45% 到 1.71%。三个静止对照的跳变数均为零。分块加载进度存在差异，此结果只衡量指定机位的画面变化。
- **复测入口**　先执行本页画质与材质测试。另测 `node tests/qa_auto.mjs speed`、`node tests/qa_auto.mjs cabin`、`node tests/qa_auto.mjs altitude,cover-flight`。速度和座舱测试分别从步行起点运行。模拟触屏从 390 × 800 转到 844 × 390 后转回，检查速度、下一转向、地图尺寸、收藏、卫星图与启停。飞行抽查两种舱内视角、机外、俯瞰及不同高度地表共享状态。复测后在 `../mingzhu-visual-31210` 运行 `python3 check-package.py`、`node compare.mjs` 和 `node verify.mjs`。未覆盖实体触屏、不同显卡或实机帧率。
- **路线预览**　`node tests/qa_auto.mjs visual-route` 使用键盘打开地图，分别从合肥南站北广场和共享单车点选正大广场。步行预览 7.04 公里，骑行预览 908 米，分别启动对应的自动行程并手动停止。此项验收覆盖起步与预览，不代表走完全程。
- **状态和恢复**　本地包 14,491,600 字节，254 个文件，原 40 个资产文件与 3.120.0 逐字节一致。线上未变更。回退可用原 3.120.0 ZIP，无需重算地理数据。

### 2026-12-13 · 3.121.1 · 玩家步行穿越绿化带

- **通行**　路侧和中央低绿化沿用车辆碰撞分类。步行、跑步和自动步行以人物圆形占地检测接触，接触时目标速度为常速的 68%。自动步行优先尝试附近缺口，找不到时可以穿过低灌木。局部绕行逐段检查实际障碍。骑行、上下车选点和 NPC 的默认避让规则不变。
- **浏览器对照**　[键盘、模拟触屏与临时封路记录](qa-auto/walking-verge-3.121.1.json)。Chromium 加载实际 ZIP 后，以同一芙蓉路路段测试。3.121.0 持续前进 120 帧仍停在距绿篱中心线 0.82 米处。3.121.1 两种输入均能正向走、反向跑，并能从带内起步。第一和第三人称均有覆盖。1.12 米路侧绿篱和 3.45 米中央绿带的步速均从 2.52 降至约 1.71 米/秒，离开后恢复至 2.52。自动步行分别走缺口和穿过连续灌木，最终均停在距目标 0.25 米内。未用实体手机或遍历全部道路。
- **回归**　运行本页的步行穿越测试，另跑桌面端 `node tests/qa_auto.mjs verge,closure`。金寨路汽车压过绿篱时仍减速并显示灌木。临时封路 180 帧，步行、汽车、自行车、电动车均等待并在放行后抵达。规则测试覆盖树干重叠、硬护栏、水泥墩、桥下绿带、转向、绕行至入口和导航许可回收。
- **状态**　本地包 14,491,815 字节，共 254 个文件，保留 3.121.0 的全部 40 个资产文件。未发布。可用原 3.121.0 本地包回退。

### 2026-12-13 · 3.122.0 · 绿化、人行横道与临街底商

- 设计依据及照片来源见[生成规范](../../docs/mingzhu-walk-city-generation.md)的 3.122.0 节，保护范围见[名录](../../docs/mingzhu-walk-protected-sites.md)。参考图用于判断植被层次、护栏与缘石、店铺橱窗和过街铺装。两张新增纹理 `verge-leaves.webp` 和 `shop-windows.webp` 全区复用。[实机截图和前后对照](../mingzhu-streets-31220/mingzhu-streets.html)。
- **生成**　按照 `infill/rebuild.sh` 中的次序，先准备路网、建筑、保护掩膜和内部道路，再用 `infill/streetscape.py` 筛选外墙、出入口和道路交点。对临街面按尺寸切分，每栋最多六间。通过 `scripts/pack_buildings.py` 写入可选第 15 字段，在 `build_v3.py` 中把过街数据并入 `districts.walks`。不用为每间店铺保存一套模型。全区生成适用普通沿街楼，跳过整片受保护区域、专属对象和院内道路。真实门牌和租户资料有待另行采集。
- **筛查**　先用 `MZ_QUICK=1 python3 build_v3.py` 打包候选，再用 `MZ_SURVEY=1 NO_SHOTS=1 node tests/qa_auto.mjs streetscape` 获取街面与碰撞结果，`python3 infill/check_streetscape.py` 只剔除这次对应的无效门口。重新运行 `python3 build_v3.py` 和 `node infill/verify.mjs`，在最终包上运行不带 MZ_SURVEY 的浏览器测试。不要将上次生成的门口名单用于不同版本。建筑入口校验以 3.121.1 包为基准。
- **运行**　`src/roads/road-gardens.js` 和 `src/environment/trees.js` 实现分层绿带、花枝、树干涂白、缘石及反光护栏。`src/roads/junction-surface.js` 与 `src/roads/street-sections.js` 共用过街比例，路口起点的纵向虚线在过街面前截断。新增横道使用路面实宽，在绿化计算前预留两端缺口。`src/buildings/building-life.js` 按街区生成稳定的租户、按距离流式加载门面并更新开关门状态，查询新增铺位按匹配距离取前 180 条。`src/core/integration.js` 和 `src/buildings/city-rooms.js` 处理单独店门、商铺房间、营业时间和返回街道。
- **范围**　[初次落脚检查](../mingzhu-streets-31220/initial-check.json)的 14,970 个候选中剔除了 31 个。[生成汇总](infill/streetscape-audit.json)保留 4,004 栋建筑的 14,939 间店铺，其中 3,604 栋住宅共 13,144 间。新增 754 处过街标线，按过街方向计数，同一路口可有多处。[全量静态核对](qa-auto/desktop-streetscape.json)检查店门索引、落点、碰撞、树木，抽查每处横道五个路面点并跨网格检查过街范围和隔离带。不能从静态检查推断所有行程均已实走。
- **实测**　`node tests/qa_auto.mjs streetscape,bay-shop,walking-verge,clearance` 和 `node tests/qa_auto.mjs bay-shop,walking-verge mobile` 测试门牌、店名和商品查询，分别在环翠路、石门路实测地图选店、进入、购买入包、扣款和返回。测试使用自动化定位到柜台与出口，按键或触屏完成交互。莲花路实测路侧和中央绿带的步行、跑步与自动步行。最终包的 17,835 个网格道路抽样未报告绿化侵入，横道与店门检查无剩余异常。另跑 `node tests/qa_auto.mjs gardens,clearance,signals,sections`、`node tests/qa_auto.mjs commerce`、`node tests/qa_stroll_checks.mjs`、道路和行走规则。均为 Chromium 桌面或触屏模拟，未测真机帧率。[测试与发布记录](qa-auto/streets-3.122.0.json)。
- **发布**　工具 295 已由 3.120.0 更新至 3.122.0，同时带入 3.121.0、3.121.1 的画质和步行改动。发布包 15,269,436 字节，共 256 个文件。线上修订 `938f789aefd7253656187b153af740043cbe4887212fa5640789d3f119e6eaa7`。核对市场与历史版本清单，并逐文件从市场下载，比对 SHA-256 和字节数。解包大小 29,084,252 字节，全部匹配。
- **线上抽检**　用[市场资源测试](../mingzhu-streets-31220/public-smoke.mjs)将修订号附在每个市场文件请求上，在 Chromium 隔离框架中加载实际线上资源。首屏捕获结束时已有 237 个资源返回，浏览器未报告请求失败或脚本异常。[首屏截图](../mingzhu-streets-31220/online.jpg)中角色服装和街道贴图正常。另将下载文件按原路径打包，在浏览器中复测石门路店铺，操作后余额由 1,000 变为 996，商品进入背包并返回店门。测试不代表每台已安装设备都会自动更新。

### 2026-12-13 · 3.123.0 · 全区底商与独立街铺

- **依据**　沿用[城市生成规范](../../docs/mingzhu-walk-city-generation.md)的社区商业参考与[已确认建筑名录](../../docs/mingzhu-walk-protected-sites.md)。见[五处同机位对照](../mingzhu-streets-31230/storefronts.html)。保留楼体、住宅门厅、旧铺和专项小区，新推演店铺均为游戏模拟。
- **生成**　按 `infill/rebuild.sh` 准备地理输入。在院路生成后运行 `BASELINE=3.122.0 node tests/qa_auto.mjs retail-survey`，导出既有 1,261 个街铺、295 个信号点、215 组单车点、1,380 段行人路线和 37 个公交停靠点。使用同一 GIS 环境运行 `infill/streetscape.py`。它读取 3.122.0 压缩包，保留 14,939 个既有铺位，分割其余可用墙段，再调用 `infill/arcades.py` 按退界、用地、建筑群、道路、保护范围和通道计算单层店排。
- **筛查**　用 `MZ_QUICK=1 python3 build_v3.py` 和 `MZ_SURVEY=1 NO_SHOTS=1 node tests/qa_auto.mjs streetscape` 检查候选。再用 `python3 infill/check_streetscape.py` 剔除有冲突的门面并重算统计。[初检](../mingzhu-streets-31230/initial-check.json)剔除 32 个沿墙候选和 293 个独立候选。空缺处分开建模，防止背墙重新封住通道。用 `python3 build_v3.py` 打正式包。
- **实现**　`src/world/infill.js` 共用实体轮廓和碰撞索引。`src/buildings/building-life.js` 按方向切铺、按用地选择租户，独立铺位在同一路名下分配不重复的街坊地址，同一店排避免重复名称和相邻同业态。地图按距离优先返回 180 个匹配的模拟街铺，自动加入旧街铺和楼内商业入口。可按路名、门牌、商品和店名缩小范围。渲染只装配附近格子的招牌和橱窗，复用上一版图集。`src/commerce/retail.js` 与 `src/commerce/shop-materials.js` 在原门位置更新门框、侧招、灯带、腰线和五金。共享楼梯的商业楼仍可进入门厅。
- **范围**　[生成统计](infill/streetscape-audit.json)共 45,345 个模拟底商入口。其中 19,885 个沿墙铺位分布在 4,258 栋楼，较旧版新增 4,946 个。1,067 栋超过原 6 间上限，住宅楼下合计 16,794 个。另有 25,460 个独立铺位，共 9,203 个连续房体，含住宅地块临街 13,991 个、商业地块 8,313 个、建筑群推演地段 3,156 个。397 间原有普通街铺和 131 栋商业门厅只更新外观，不计作新增入口。
- **验收**　`node infill/verify.mjs` 比较包内地图、旧店位置、入口编号、508 处专项地点、65 个小区配置及华地润园院路。另核对 7,637 个落客点。[浏览器终检](../mingzhu-streets-31230/final-check.json)逐个验证模拟底商的落脚和附近交互索引，独立铺位加测门外空间、房体、植被和门牌。桌面 291,616 个行人、单车、汽车和公交路线采样点未碰到独立店体。754 个补充过街点未发现与水域、路面或隔离设施冲突。
- **复测**　`NO_SHOTS=1 node tests/qa_auto.mjs streetscape,arcades,bay-shop` 与 `ARCADE=1 node tests/qa_auto.mjs bay-shop,clearance mobile` 分别在金寨路 851 号附 1 号、芙蓉路街坊 4419 号商铺 1 测试地图搜店、到店、进门、付款入包和返回街道。使用 Chromium 键盘及模拟触屏，未做真机和全店逐笔购物验证。用 `BASELINE=3.122.0 node tests/qa_auto.mjs arcades` 取同机位旧图，再运行 `node ../mingzhu-streets-31230/gallery.mjs` 与 `node ../mingzhu-streets-31230/check-gallery.mjs` 生成并检查对照页。
- **旧店复测**　`CHECK_STOCK=1 node tests/qa_auto.mjs retail-survey,commerce` 对照 3.122.0 的街铺清单，1,261 处店面坐标、朝向、宽度、类型、店名与专项标记一致。高河西路 174 号测试经门厅进入 101 室购买鲜肉锅贴。见[旧店](../mingzhu-streets-31230/original.log)、[键盘](../mingzhu-streets-31230/desktop.log)、[触屏](../mingzhu-streets-31230/touch.log)与[本版统计快照](../mingzhu-streets-31230/counts.json)。
- **发布**　工具 295 已由 3.122.0 更新到 3.123.0，修订 `7d5d194d0e80f06b4a8c264422cf1c9dd27b1005d82de13dc63ae23e534c9516`。压缩包 15,598,059 字节，增加 328,623 字节。保持 256 个文件，未增加图集。逐项回读[线上资源](../mingzhu-streets-31230/online-verify.log)，解压共 30,401,390 字节，文件长度和 SHA-256 均匹配。旧版与原权限保留。
- **线上抽检**　通过[线上测试脚本](../mingzhu-streets-31230/public-smoke.mjs)在隔离页面中加载市场发布包。实际请求 236 个资源，无失败请求或页面异常。打开地点地图的商铺分类，搜索“芙蓉路 街坊 4419 号商铺 1”只返回小满便利店。[线上实测截图](../mingzhu-streets-31230/online.jpg)

## 3.124.0 全域驾驶

### 数据与生成

1. 沿用 30 × 30 公里投影、旧街区和专项场景，按 `infill/extent.py` 的精细区边界切分。将已有 `infill/flight.bin` 的 50,933 个楼体轮廓同时用于地面和飞行，省去一套重复坐标。加载阶段会读取原先飞行用的 2,050,246 字节矢量文件。浏览器首次进入的网络传输和解码开销应单独实测。
2. 设置 `GIS_DIR` 指向已有 GIS 预处理目录，在独立工作目录执行 `MZ_DRIVE_CORE=1 python3 build_v3.py` 得到不含外扩数据的基线。用 `node infill/drive-grid.mjs release/assets "$GIS_DIR/drive-core.json"` 导出真实核心路网，包含院路和可行车桥面，避免从前一次外扩结果继续叠加。准备好原有的 ways、base、district、zones 与 footprints JSON 后，用 GIS 环境执行 `PYTHONPATH="$PWD:$PWD/infill" python3 infill/outer.py`。正常构建只需已有的 `infill/outer.json`。去掉 `MZ_DRIVE_CORE` 后再执行 `python3 build_v3.py`。
3. 本轮加入 10,060 段 OSM 地面道路线，518 段短连接、72 处地图边界折返道、36 条街区接入路、3,516 条街坊通道。后四类由游戏推演。接入路先试直连，再由 `outer_links.py` 在窄走廊内从陆地绕开建筑、铁路、已知水域和保护区。已有路径只增加导航切分点。新增 1,478 段可通行桥隧记录，其中 230 段按下穿处理。沿连接关系从两端计算坡度和高度，共享地面接点，维持桥下道路独立。
4. `outer_furniture.py` 从地面交会点和停车场范围生成 7,388 条候选斑马线、44 处信号路口、637 块路名牌和 682 个候选地面车位。运行时继续做净空、车辆与路口检查。共 50,904 栋外围楼体取得可用门面，18,771 个推演底商铺位接入原楼宇与门店系统。其余 29 栋保留外壳和碰撞。以上是生成数量，未经逐址实拍比对。
5. `src/world/outer-city.js` 按 224 米街块建立常驻碰撞索引，附近合批绘制路面、车道标线和楼体，距离超过 1,540 米时释放街块几何。贴图及屋顶与原有模块复用。自行车和步行路网首次使用才建立。地图「全区」开启选路模式，忽略遮挡的地点标签。普通模式可点地点，空白处就近选路。车辆中控和小地图使用同一投影。路边选点限制在主路网双向可达的地面道路，排除快速路、匝道和上下层路段。

### 本地验收

- `node infill/verify.mjs` 核验包内解码数据、508 条地点记录、65 个小区配置、3,420 个旧建筑轮廓、23,737 个旧楼宇入口、原店铺数据、华地润园 29 条院路和原可行车桥面。路面、步行、障碍绕行、城市模拟、基础组件、职业、地表、画质、高架、收费与存取检查通过。
- `REPORT=../mingzhu-driving-31240/coverage.json node infill/drive-grid.mjs` 用成品包的解码路网统计。按北海路起点与有向边，149,927 个节点、167,514 段共 8,631.90 公里，可往返 8,285.99 公里，占 95.99%。单向双幅路分开计长。36 个 5 公里见方的分区各选一处地面停车候选点，去、回共 72 次算路通过。
- 900 个 1 平方公里格中，857 格有机动车道且均有可往返的地面路段。按 2.2 米宽、2 米高、边界余量 1.15 米另验后仍为 857 格。856 格内有普通路边停车候选，另 1 格只经过肥叶路快速路段。43 格没有机动车道路数据。单格有可往返路段只说明能驶入该格，仍有局部单行道、孤立支路和匝道未接入往返网。详见[网格和分区记录](../mingzhu-driving-31240/coverage.json)。
- **实驾**　执行 `node tests/qa_auto.mjs outer-map,outer,outer-level,outer-links` 和 `node tests/qa_auto.mjs outer-map,outer,visual-route mobile`。键盘和模拟触屏各测试全区点路、满宠路查询、25.25 公里路线发车与停止。指定八个外围起点，按正常交通和物理推进，两端各完成 8 段约 64 米自动驾驶，键盘 W 和触屏摇杆分别手动行驶 26.66 米。电脑另完成三条接入路自动驾驶，并通过约 307 米的习友路下穿与约 178 米的北侧高架。后两段驾驶经过的最低、最高相对高度分别为 −6.40 米与 +6.05 米，均回到地面。没有实跑 25.25 公里全程或逐单行道模拟堵车。详见[起点与测试代码](qa-auto/outer.mjs)、[轨迹和到达误差](../mingzhu-driving-31240/drives.json)及[验收记录](../mingzhu-driving-31240/验收.md)。

### 上线复核

- 2026 年 12 月 13 日 14 时 23 分，[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 从 3.123.0 更新至 3.124.0，权限及可见范围不变。压缩包由 15,598,059 字节增至 16,277,346 字节，增加 679,287 字节，约 4.35%。压缩包 SHA-256 为 `fb7451e8fe69d0aecee88fc95e35962681d85a7d23ddd766c0d57a8af89f5420`。
- 线上版本标识 `8affe809baa4bfc6df5517ec1f033c0d69c3cf6fff8722da61ab326c642a7b4f`。已核对市场信息和版本清单，按版本逐个从 HTTPS 下载 256 个文件（共 33,460,382 字节），字节数和 SHA-256 全部与发布包一致。用隔离的 Chromium 页面打开线上文件，原商铺地址仍能查到小满便利店，满宠路可选并能显示[跨区自驾路线](../mingzhu-driving-31240/online.jpg)。
- [线上复测脚本](../mingzhu-driving-31240/public-smoke.mjs) 再次操作上车并出发，确认显示满宠路自动驾驶状态，点停止后行驶提示关闭。该流程共加载 237 个游戏文件，脚本错误和资源请求失败均为零。详见[线上日志](../mingzhu-driving-31240/online-check.log)。

## 3.124.1 第三人称镜头避障

**状态**　2026 年 12 月 13 日本地候选，线上基线 3.124.0。压缩包由 16,277,346 字节增至 16,279,123 字节，文件数仍为 256，全部 42 个 `assets/` 文件逐项相同。改动集中于镜头、几何查询及版本号，保留既有通行和地图数据。详见[包体与校验值](../mingzhu-camera-31241/builds.json)。

- **街道**　`src/ui/street-camera.js` 由 `build_v3.py` 接入游戏。房屋及店排沿用 `src/world/infill.js` 的 64 米网格，按楼体底部、顶部和每段外墙检查镜头经过的空间。在旧物理对象、树木和桥隧附近，沿途检查相互覆盖的球体并用二分法细化。遇障收近、放开时缓退，贴墙时适度抬高并复查新路径。保留车内和乘客视角，出租车外视角统一走跟随相机。
- **室内**　`src/ui/camera-modes.js` 读取常规盒体的真实范围，实例墙板也查横向顶板。贴墙时取消强制后退距离。抬高机位后再次检查门楣和上柜。
- **几何回归**　运行 `node qa-auto/camera-rules.mjs`。薄墙、凹角、跨格、斜向、上下高度及已有最近命中均有断言。在游戏目录执行 `BASELINE=3.124.0 node tests/qa_auto.mjs camera-survey` 写入旧包抽样位，再执行 `node tests/qa_auto.mjs camera-survey,camera-play` 和 `node tests/qa_auto.mjs camera-play mobile`。测试钩子仅在本地浏览器测试时添加。统计和实景图见[同位置复测](../mingzhu-camera-31241/复测.md)。
- **统计口径**　旧版在墙边 12,288 个朝向里有 3,301 个机位在楼内。在 2,048 个道路中点正常跟车没有发现穿墙，左右侧看 4,096 个角度里有 26 个机位在楼内。候选包同样的 18,432 个角度里，终点入楼和镜头连线穿墙均为 0。样本只说明相应场景，不能代替全图逐帧检查或真实游玩发生率。
- **场景复核和车身诊断**　运行 `node tests/qa_auto.mjs camera-transit,body-clearance`，先核对站厅视角切换、习友路下穿和北侧高架，再在三处楼前用 W 键正对外墙行驶。后者记录车身顶点和墙面的距离，只断言初始车身在墙外、结束时车心仍在墙外。3.124.1 三处车头都越过墙面约 1.1 米，属于待处理的车身碰撞问题。

## 3.124.2 车身与人物碰撞

2026 年 12 月 13 日本地候选，保留 3.124.1 的镜头修复。与 3.124.1 比较，压缩包增加 3,115 字节，仍为 256 个文件。地图和模型资源保持不变。详见[碰撞复测](../mingzhu-body-31242/复测.md)和[包体校验](../mingzhu-body-31242/builds.json)。

- **实体检查**　`src/core/models.js` 在模型挂接时量取车身尺寸。`src/roads/road-clearance.js` 提供朝向矩形、圆形、墙面和扫过距离的计算。`src/world/infill.js` 遍历车身覆盖的街块。`build_v3.py` 修正旧城区物理空间查询范围。`src/core/integration.js` 为车辆、公交、两轮车和步行分别选择形状，分步复核转向和移动。初始重叠只允许向外退。
- **街道与室内**　`src/environment/trees.js` 检查同高度的树干。`src/traffic/parking-garages.js` 检查坡道、闸杆、立柱及停放车辆。普通商店、组合房间和华地润园 201 在原有实体外检查角色占地，沿墙缩短步幅，关门前检查门轨。
- **复跑**　在游戏目录运行 `node qa-auto/body-rules.mjs`，再运行 `BASELINE=3.124.1 node tests/qa_auto.mjs body-drive,body-scan` 和 `node tests/qa_auto.mjs body-drive,body-scan,body-fleet`。触屏用 `node tests/qa_auto.mjs walking-verge,body-drive mobile`。独立运行 `node tests/qa_auto.mjs body-recovery`、`node tests/qa_auto.mjs apartment`、`node tests/qa_auto.mjs camera-transit,approaches,garage`。旧的 `body-clearance` 只记录三个定点的最后一帧，车头与角色动画穿墙使用新测试断言。

## 3.125.0 五轮画面更新

2026 年 12 月 13 日 18 时 35 分，[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 从 3.124.0 更新至 3.125.0，包含 3.124.1 和 3.124.2 的镜头、车辆与行人修复。对照 3.124.2，ZIP 从 16,282,238 字节变为 16,292,730 字节，增加 10,492 字节，约 0.064%。文件仍为 256 个。42 个资源文件与 3.124.0、3.124.2 逐一相同。详见[校验值](../mingzhu-visual-31250/builds.json)、[画面对比](../mingzhu-visual-31250/对比.html)和[复测范围](../mingzhu-visual-31250/复测.md)。

| 轮次 | 实施入口 | 实现与检查要点 |
| --- | --- | --- |
| 1 光影 | `src/environment/atmosphere.js`、`src/landmarks/runyuan/runyuan-home.js`、`src/rendering/view-light.js`、`build_v3.py` | 轮胎与底盘阴影共用，201 以家具位置生成室内地面明暗。固定清晰度额外检查近距离深度，成对采样抑制斜坡误判。中间缓冲沿用屏幕色彩转换，避免重复曝光。 |
| 2 路面与车辆 | `src/rendering/world-finish.js`、`src/rendering/ground-finishes.js`、`src/vehicles/vehicle-surfaces.js`、`src/world/infill.js` | 复用路网格和楼体索引。用一张 384 × 384 的动态纹理存附近 128 米的轮迹、遮蔽及路肩信息，中心按 24 米网格更新。近处加入修补、标线磨耗、湿度和车漆反射。 |
| 3 外墙与橱窗 | `src/rendering/city-surfaces.js`、`src/buildings/facade-finishes.js`、`src/world/outer-city.js`、`src/commerce/shop-materials.js` | 近看窗框、内凹和反光，补建区共用窗格算法。通过明暗模拟边缘倒角，保留物理轮廓。 |
| 4 绿植与日常 | `src/environment/trees.js`、`src/roads/road-gardens.js`、`src/roads/street-detail-art.js`、`src/core/integration.js` | 按光照方向调节叶片透光。街边新梢随风，根部固定。既有摊位、快递柜复用零件，住宅窗灯随游戏时段变化。 |
| 5 远景与抗锯齿 | `src/world/flight-city.js`、`src/airport/airport-trainer.js`、`src/environment/sky.glsl`、`src/rendering/world-finish.js`、`src/rendering/view-light.js` | 复用原卫星底图，先绘底图再按楼高投影。结合视距混合地块和底图，按屏幕大小剔除远处独立小物件，排除实例批次。对低空和高空分开测量亮度变化。触屏飞行面板可折叠，展开和返回操作始终可见，折叠会释放连续按键。 |

固定清晰度的街景在绘图缓冲不超过 280 万像素且帧缓冲可用时启用深度遮蔽。前后机位和投影保持一致、无移动操作且连续帧间隔低于 125 毫秒，才进行两个亚像素位置的交替采样。使用未叠加遮蔽的上一帧，像素差异大时舍弃旧色。进入车内、乘车、室内、飞行、总览、拍照或自适应模式时释放额外缓冲。默认自适应画质不分配这些缓冲。此方式有额外显存与带宽成本。

复测入口在游戏目录。`node qa-auto/finish-rules.mjs` 检查分辨率、安全回退和镜头切换。`node tests/qa_auto.mjs finish` 对照 18 个机位。`node tests/qa_auto.mjs finish-quality` 验证静止、起步、切换车内外与画质。`node tests/qa_auto.mjs visual-flight,body-drive mobile` 检查模拟触控。`AA=after node ../mingzhu-visual-31250/alias.mjs` 测量相同视角下的亮度变化。检查脚本与截图均在发布包外。

### 3.125.0 上线复核

- 权限、公开范围与入口未变。与此前线上 3.124.0 相比，安装包增加 15,384 字节，约 0.095%。3.125.0 的 ZIP SHA-256 为 `83bbbf02df3f5f150076d3ec8201f22d5b16941664807f243ccbfbda1c76fd56`。
- 市场与公开版本接口均指向 `00edf05f1ef1574527c8c7216b124127b0fbae668cce1f6e34135369f08f3d05`。按该版本从 HTTPS 取回 256 个文件，共 33,500,481 字节，大小与 SHA-256 逐一匹配。[逐项核验结果](../mingzhu-visual-31250/online-verify.log)
- Chromium 沙箱从公开版本加载，实测按芙蓉路门牌搜索小满便利店、规划到满宠路的 25.25 公里路线、启动与停止自动驾驶。浏览器共加载 237 个不同的资源文件，未发现脚本、控制台错误或资源加载失败。未跑完全程。见[线上复测](../mingzhu-visual-31250/复测.md#上线复核)。

## 3.126.0 角色视角与操作手册

2026 年 12 月 13 日的本地候选包。未替换线上 3.125.0。覆盖范围和现场截图见[复测记录](../mingzhu-look-31260/复测.md)。

- `build_v3.py` 的 `install_view_controls` 连接旧场景与 `src/ui/view-controls.js`。仅游戏画布接收环视、缩放和双击，键鼠锁定按 Esc 退出。使用 `src/ui/view-guide.html` 与 `src/ui/view-guide.css` 维护「地点与菜单 → 帮助 · 操作手册」。按问号可直接进入，四项偏好以 `mz-look-v1` 保存在浏览器中，存储禁用时仍可在本次游戏调整。
- `src/ui/player-view.js`、`src/ui/camera-modes.js` 和 `src/ui/street-camera.js` 分别负责视角切换、室内镜头及角色姿态、街道跟随与避障。低头时只调整玩家可见模型，保留碰撞位置和交互原点。街道站立时先转头再带动肩膀，常规观察超过九十度时身体跟转，临时环视不带动脚下方向。
- `src/core/integration.js`、`src/vehicles/player-bike.js` 和 `src/vehicles/auto-travel.js` 将观察角与导航分开。两轮车从车架启动且转向空间不足时，按车架朝向试探前后空隙，将可通行的一小段加入原路线。使用既有车体和行程碰撞检测。这个调整只处理启程时的车位，不保证任意堵车或封闭路段均可通过。
- `src/vehicles/driver-cabin.js` 负责车内侧面，`src/traffic/parking-garages.js` 负责车库，`src/transit/ride-window.js`、`src/transit/rail-cabin.js` 与 `src/airport/airport-trainer.js` 负责载具观察与回正。飞行时保留原有方向舵及 R 重置飞机，回正视线用 Home 或双击。
- 本地构建使用 `python3 build_v3.py`。两组视角测试使用 `node tests/qa_auto.mjs look,look-trip` 和 `node tests/qa_auto.mjs look,look-trip mobile`。车架独立测试使用 `node tests/qa_auto.mjs look-bike`。镜头回归使用 `node qa-auto/camera-rules.mjs`、`node qa-auto/finish-rules.mjs` 和 `node tests/qa_auto.mjs camera-play,camera-transit,visual-flight`。探针仅由测试脚本插入，安装包不带探针和截图。


## 3.127.0 全区车道、路口与道路通行

2026 年 12 月 13 日，本地候选。以 3.126.0 为基础，保留角色视角与帮助改动。详见[逐项实测和截图](../mingzhu-roads-31270/复测.md)。

- 地理资料或院路改变时，先按上文 3.124.0 的流程核对 `GIS_DIR/drive-core.json` 与外围投影一致，再用具有 Shapely 2 的 Python 运行 `infill/road_evidence.py`。离线索引 `infill/road-evidence.json` 保留 OSM 属性、公交站、可用宽度与分幅证据。它不进入发布包。已有数据只改规则时可以直接运行 `MZ_ROAD_REPORT=../mingzhu-roads-31270/sections.json python3 build_v3.py`。
- `scripts/pack_streets.py` 在拼接全区数据后统一计算车道。精细区 6,990 条、外围 14,202 条、可导航桥隧 1,581 条共 22,773 条。另由 `src/landmarks/campus.js` 处理 8,350 条院路。长街会拆成多条记录，每侧各有线的道路按侧计数。配对关系以同名、同级、相反车流及多点平行投影判断。没有额外铺设一条重叠辅路。
- `src/roads/street-navigation.js` 负责车道数、方向、分道位置和通勤时段。`src/core/city-simulation.js`、`src/traffic/roaming-traffic.js` 和 `src/core/integration.js` 共用分向容量、选道和路径衔接。地点地图在选定路边停车点后显示该道路的机动车道数。`src/world/outer-city.js` 复用两张画布显示公交优先和潮汐方向。推演时段与沿线站位只服务游戏。
- `src/landmarks/swan/swan-streets.js` 反查每条路口进口的朝向和有效宽度。`src/roads/junction-signals.js` 及 `src/roads/junction-surface.js` 将有效车道交给停止线、灯杆和箭头。匹配不可靠的进口沿用已有几何。硬隔离设施只能进入有足够净空的间隙。侧分隔与骑行道共用 `src/core/city-kit.js` 的宽度配置。慢行空间由近景按需生成。
- 地面/高架的程序化标线见 `build_v3.py`、`src/world/outer-city.js`、`src/world/infill-transport.js`、`src/roads/elevated-guide.js` 和 `src/rendering/world-finish.js`。院路调整、种植净空及重新生成流程见 [DISTRICT-GENERATION.md](DISTRICT-GENERATION.md)。
- 包级核对使用 `node infill/verify.mjs`、`node qa-auto/lane-rules.mjs`、`node qa-auto/check-planting.mjs`、`node infill/drive-grid.mjs`。浏览器检查使用 `node tests/qa_auto.mjs campus-check,lane-audit`、`node tests/qa_auto.mjs outer-map,yard-nav,wait-signal,roads` 和 `node tests/qa_auto.mjs outer-map,lane-audit,yard-nav mobile`。另测 `signals,sections,clearance`、`runyuan`。地图连通率与逐米实车测试分开报告。


## 3.128.0 路口控制、标志与道路照明

2026 年 12 月 13 日本地候选，尚未发布。见[合肥案例、规则及边界](../../docs/mingzhu-walk-traffic-facilities.md)、[街道专项灯位登记](../../docs/mingzhu-walk-protected-sites.md)和[本地验收](../mingzhu-facilities-31280/复测.md)。

- `build_v3.py` 在全区道路断面完成后调用 `infill/traffic-controls.mjs --pack`。输入为同一包的 district、路径、专项底图、原有路口、院门和两份离线缓存。随 `district.json` 写入 `data.infill.controls`，禁止把编译结果再作为基础路口输入。调试时不加 `--pack` 只统计。全区包使用正常压缩，开发快速包和核心区包不用于包体验收。
- `infill/traffic-signals.json` 缓存 OSM 的 23 个投影点。按 `infill/README.md` 刷新地图后，以同一投影运行 `python3 infill/zones.py`。安装可选的 pypinyin 后在游戏目录运行 `python3 infill/road-labels.py --zones "$GIS_DIR/zones.json"`，同步更新点位和拼音。无参数只刷路名。刷新前检查提取区域和来源，缺少标注时继续按推定处理，不宣称现场确认。常规打包不联网，也不需要 pypinyin。
- `controls.signals` 的每行包含地图点匹配标记、合并节点数和进口列表。每个进口沿用停止线坐标、朝向、全幅宽、进向宽、灯杆距离、轴号、路名、绘制位，最后一项为左、直、右三位出口掩码。`signs` 包含坐标、朝向、类型、路名和类型参数。让行项另带进口中心、进向宽及冲突中心。拼音表按用到的路名筛选。
- `src/roads/junction-sites.js` 管专项灯位。`src/roads/junction-signals.js` 处理进口匹配、原灯组适配、让行、同层冲突和显示。`src/traffic/signal-plan.js` 管时段、排队、相邻路口起始时间差和附近续玩快照，构建时并入信号模块。`src/traffic/intersection-life.js` 和 `src/roads/junction-surface.js` 对齐过街、灯色和地面标线。
- `src/roads/street-navigation.js`、`src/vehicles/auto-travel.js`、`src/traffic/roaming-traffic.js`、`src/landmarks/swan/swan-traffic.js`、出租车和公交车读取实际进向和前方路线。`src/roads/road-furniture.js` 共用指路牌图集。`src/rendering/street-lighting.js`、`src/environment/bridge-weather.js` 以及 `src/core/integration.js` 处理布灯、共杆、院路避让和桥层。更新灯位同时复验视距、阻挡物、过街空间和驾驶视角。
- 以运行中 `junctions.sites` 为通用路口计数。已确认的两处共用灯组不可重复计数。检查 `facilities-*.json` 中的 `unmatched` 与 `bad`，前者含旧进口附近最近同名路段及未采用原因，后者必须为空。对照包体以 3.127.0 完整城区压缩包为基准，3.128.0 预算增加不超过 1%。

### 复测命令

```sh
mkdir -p ../mingzhu-facilities-31280
MZ_CONTROLS=../mingzhu-facilities-31280/controls.json python3 build_v3.py
node infill/verify.mjs
for check in control-rules lane-rules elevated-rules street-rules simulation-rules
do
  node "qa-auto/$check.mjs" || exit 1
done
MZ_QA_NO_SHOTS=1 node tests/qa_verify.mjs road-signals
node tests/qa_auto.mjs controls,wait-signal,signals,roads
MZ_LANE_SHOTS=../mingzhu-facilities-31280/ node tests/qa_auto.mjs controls,wait-signal,lane-audit,clearance mobile
BASELINE=3.127.0 node tests/qa_auto.mjs control-perf
node tests/qa_auto.mjs control-perf,elevated
node tests/qa_auto.mjs elevated mobile
```

`qa_verify` 用实际地图搜索和选点进入样例。跟车测试需启用车流。性能对照用相同首进场景、独立浏览器实例和同一渲染后端，分别记录启动、模拟、绘制和路牌纹理。软件渲染的时间不能用来承诺桌面显卡或手机帧率。

## 3.129.0 车辆、整车涂装和出行

**本地候选，未发布。** 压缩包 16,463,223 字节，256 个文件。相对本地 3.128.0 增加 1,743 字节。参考照片与合肥出租车配色来源见[规范](../../docs/mingzhu-walk-city-generation.md)。游戏使用既有八个虚构品牌和原创配色、线条，图案与字形共用一组图集。参考照片和验收图不进入包。

- `src/vehicles/road-fleet.js` 用车牌、车型、用途选择虚构厂牌、动力、驱动、车重、配件与涂装。`src/vehicles/fleet-art.js` 对车身坐标着色，按车牌或线路和本地种子保持主题稳定。构建时由 Bun 将车型规则并入涂装模块。追加花色先扩展配色或形状，保留图集失败时的底色。
- `src/commerce/commercial.js`、`src/transit/community-bus.js`、`src/vehicles/vehicle-surfaces.js` 和 `src/core/models.js` 标出可上色的面。厢货保留边框、侧防护、锁杆和灯具，分开处理箱侧、箱尾及驾驶室。公交车门使用关闭时的位置取色，开门后图案随门移动。街区、主路、出租车和路边停车位分别查 `src/landmarks/swan/swan-traffic.js`、`src/traffic/roaming-traffic.js`、`src/transit/taxi-world.js`、`src/world/neighborhoods.js`、`src/roads/roadside.js`。复用车辆时要同步车牌、涂装和配件。
- `src/core/city-simulation.js` 结合时段、区域用途和现有班次为部分车流选择方向。`src/core/integration.js`、`src/vehicles/driver-cabin.js`、`src/traffic/drive-impact.js` 和 `build_v3.py` 连接乘车、仪表、加减速、雨天抓地和碰撞反馈。专项场站与楼宇保持原位。
- 抽样使用本地种子 194。主路池 181 辆，含厢货 14 辆。旧车贴广告板为 0，40 扇公交门的图案偏差小于 0.00001。街区车流单独抽到 604 辆，含出租 62 辆、配送 3 辆。两项数据按各自的池统计。63 个站点候选中 59 个匹配到合适道路，4 个休闲码头只贡献出行需求。这是模拟的目的地方向偏好，不能据此推断逐车到达率。
- 常规更新运行 `python3 build_v3.py`。仅改小车网格时可用下列命令保留其余已发布资产。`MODEL_DEPS` 指向装有 glTF Transform 4.5.1 和 meshoptimizer 0.24.0 的依赖目录。模型压缩时保留转向、轮毂旋转和制动卡钳的独立层级。

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/build_assets_v3.py -- --cars-only
BUILD_DIR=$(mktemp -d)
mkdir -p "$BUILD_DIR/assets"
node scripts/optimize-models.mjs "$MODEL_DEPS" assets/models base/assets "$BUILD_DIR"
cp "$BUILD_DIR"/assets/car-*.glb release/assets/
python3 build_v3.py
```

**复测。** 在游戏目录分别启动浏览器用例，避免上一项的驾驶状态影响下一项。`../mingzhu-fleet-31290/fleet.html` 收录 20 张本地验收图，`trucks.jpg` 汇总主路厢货样本中出现的 5 种主题。新旧对照采用同一机位，车型特写使用游戏模型、统一背景与测试灯光。触屏由 Chromium 模拟。

```sh
mkdir -p ../mingzhu-fleet-31290/after ../mingzhu-body-31242
node qa-auto/fleet-rules.mjs
node qa-auto/livery.mjs
node qa-auto/simulation-rules.mjs
MZ_FLEET_SEED=194 node tests/qa_auto.mjs coats,paint,wraps,fleet,passenger
MZ_FLEET_SEED=194 node tests/qa_auto.mjs coats,kit,trafficHit,impacts,body-fleet
MZ_FLEET_SEED=194 node tests/qa_auto.mjs speed
MZ_FLEET_SEED=194 MZ_BLOCK_PRINTS=1 NO_SHOTS=1 node tests/qa_auto.mjs coats,paint,fleet,passenger mobile
```

## 3.130.0 车辆组合、半挂与品牌图集

**本地候选，未发布。** 完整包 `bookstark-mingzhu-walk-3.130.0.zip` 为 16,480,327 字节，含 256 个文件。相对本地 3.129.0 增加 17,104 字节，约 0.104%。两个版本的压缩包文件名集合相同，原有独立图片逐字节相同。预览相册、测试和对照图单独保存。运行时仍需要图集的内存与显存。

### 实施入口

- `src/vehicles/fleet-forms.js` 管理车型、车顶截面、装备、质量和挂车参数。`src/vehicles/road-fleet.js` 与 `src/landmarks/swan/swan-traffic.js` 按用途及出发地选车型。不同涂装、动力或车牌不增加轮廓统计。主城区车流、街区车流与自用车按各自用途选用子集。
- `scripts/build_assets_v3.py` 和 `scripts/optimize-models.mjs` 生成并保留车身分区属性 `_CANOPY`。小车基础模型仍为三套，重建方法见上节。`src/core/models.js`、`src/commerce/commercial.js` 复用车身、玻璃和轮组，另行组合 10 套乘员舱或货斗。自用车共 13 款。货车包括厢式、冷藏、侧帘、快递卷帘、栏板、仓栅、自卸、洒水、平板清障、搅拌及 3 款半挂。主路客车有城市公交、快速公交、通勤客车。社区接驳和两轮车仍有自己的入口。
- `src/core/integration.js` 用既有道路属性筛选半挂的初始车位，每条具名主路取一辆。实测为翡翠路厢式、蓬莱路侧帘、繁华大道集装箱。使用 `src/traffic/roaming-traffic.js` 宽路偏好和较大圆角，仍会受道路连通性影响。三轴车头的轴距为 3.30 米加 1.35 米，挂车三轴间距各 1.31 米。厢式和侧帘挂长 13 米，集装箱 12.192 米。组合车约 16.3 至 17 米，按解放 J7 等实车比例制作，使用自绘徽记。资料链接见城市生成规范。
- `haulPose` 用上一步后桥组中心和当前牵引销求挂车朝向，车头、挂车独立更新包围盒。试探不改变已提交状态。碰撞、偏移恢复、跟车由 `build_v3.py`、`src/traffic/drive-impact.js` 和 `src/traffic/traffic-flow.js` 接入。`src/ui/street-camera.js` 单独设置长挂车跟车镜头。玩家可按 G 拦乘、V 切换、F 下车。半挂暂由 NPC 驾驶，未提供手动牵引和摘挂。
- `src/vehicles/fleet-studio.js` 保留 8 个旧主题，绘制合肥及安徽相关主题 16 个、其他知名品牌 24 个。`src/vehicles/fleet-art.js` 在加载时合成一张 6 列 × 8 行的彩绘图，另有共用文字蒙版。桌面单格 336 × 168，粗指针设备单格 256 × 128。按车牌匹配并优先分配适合的行业，旧图解码失败时仍能绘制新增主题。配色和弧线在车身材质上变化，挂车图案跟随车厢，车牌和车窗保持独立。
- `src/vehicles/fleet-picker.js` 和 `src/ui/interface.css` 提供自用车选择菜单，支持触屏点选和键盘方向键、回车、Esc。保留 C 键切换。借用街区车时保留其车牌和车体，停好后恢复原座驾。

### 验收与复测

抽样种子 194。主路池 181 辆，包含 14 辆货车，街区样本 604 辆。样本车队中实际使用全部 48 个广告编号，车辆在地图上分布，采样不等同于同屏渲染。桌面和模拟触屏分别从翡翠路拦乘厢式半挂，切车外视角后跟车约 122 米、121 米并下车。三款半挂各测试 300 步 12 米半径弯道，另用纯逻辑验证 1,760 步左右转弯、停车、碰撞、跟车和重置。核对 40 扇公交车门，3,000 个车型档案和 52,000 个涂装样本。已执行 `node infill/verify.mjs`、车道、车体、交互、模拟、路面、视角和交通控制回归。

第一次在模拟触屏下阻止旧图解码时读到 WebGL 1281，未确定具体来源。记录浏览器警告后重复同一故障条件，两次冷启动检查均返回 0，上下车通过。另用像素检测确认两档图集正常时各有 48 个不同画面，缺少旧底图时各有 40 个。测试使用 Chromium 软件渲染，尚未做手机真机测试。下列命令在游戏目录内执行，图册和测试记录放在 `../mingzhu-fleet-31300/`。

```sh
python3 build_v3.py
node qa-auto/fleet-rules.mjs
node qa-auto/haul-rules.mjs
node qa-auto/livery.mjs
node qa-auto/atlas-sheet.mjs
MZ_FLEET_SEED=194 node tests/qa_auto.mjs roster,picker,haul
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs coats,kit,trafficHit,impacts,body-fleet
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs speed
MZ_FLEET_SEED=194 MZ_BLOCK_PRINTS=1 NO_SHOTS=1 node tests/qa_auto.mjs coats,picker,fleet,passenger mobile
MZ_FLEET_SEED=194 MZ_BLOCK_PRINTS=1 NO_SHOTS=1 node tests/qa_auto.mjs coats,haul mobile
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs coats,roster,haul mobile
node qa-auto/fleet-gallery.mjs
unzip -tq bookstark-mingzhu-walk-3.130.0.zip
```

## 两轮出行与街边经营的现状检查（3.130.0 本地包）

本节记录 3.130.0 时的基线，后续实现见 3.131.0。设计建议见[城市生成规范](../../docs/mingzhu-walk-city-generation.md)的“两轮出行、末端配送与摊车”一节。未改动地图、受保护地点、游戏逻辑或安装包。未上线。

在游戏目录运行 `BASELINE=3.130.0 MZ_FLEET_SEED=194 node tests/qa_auto.mjs curb-audit`。命令解压指定本地版本，使用 Chromium 读取初始化后的地铁交互点、车辆租用判断、外卖骑手与街市数据。结果保存到 `../mingzhu-curb-study/inventory.json`。该文件不进入游戏包。可独立移除审查入口和数据，不影响运行时。

- `src/vehicles/cycle-bays.js` 和 `src/vehicles/shared-cycles.js` 有 215 处停车区，配置共享单车 1,072 辆、共享电动车 603 辆。`src/vehicles/player-bike.js` 还接入了 18 个普通专项租车点、4 个配送车点。每个专项点按可借车辆计一次，剔除装饰备车，配送车不计入共享车覆盖。
- `src/core/integration.js` 的 94 个地面交互入口按名称归入 36 个车站。以出入口到可借车辆的平面直线距离筛查，50、80、100 米内有共享车的出入口分别为 10、15、20 个。80 米内有共享电动车的出入口为 13 个，涉及 4 站。明珠广场站 D1 口 80 米内有 22 辆，天鹅湖站 3 个口均无。未扣除隔街、围墙和绕行影响，未逐处实走。该距离仅用于查找分布差异。
- `src/vehicles/cyclists.js` 与 `src/gameplay/courier.js` 的骑行对象池中，738 个骑行对象含 518 名外卖骑手，统计包含街道及小区。按任务区分送餐和快递，不能把餐袋和保温箱统计成快递三轮。`src/commerce/stall-market.js` 与 `src/commerce/city-commerce.js` 有 146 个街市摊位记录、10 种商品品类，单独统计街道细节系统生成的亭点。上述数量均为本地数据范围，未测同时在场数、交易成功率或现实分布。

## 3.131.0 地铁进出站、骑行接驳及街边摊车

**本地候选，未发布。** 保护边界见[名录的地铁例外](../../docs/mingzhu-walk-protected-sites.md)。专用场景仍提供坐标、标签和周边街景。旧站棚和旧入口碰撞移除，站外由 `stationSystem` 按视距实例化。D1 的地图别名 `metroD1` 统一映射为 `metro`。原始底表的地铁条目不会覆盖新站棚。

### 玩法与生成参数

- 游戏内现有 1、2、3、4、7 号线共 39 个线路站位，换乘站去重后为 36 站、94 个出口。地铁口全部有直达地面的上下行扶梯，其中 19 处另设直梯。走进入口自动进站，也可按 F 或点触屏按钮。直梯位于并排入口靠直梯门的一侧。
- `metro-kit.js` 按线路和站名生成风格，出口键决定宽度、坡道、转向和距离。通道 6–69 游戏米，直通、1 弯、2 弯、3 弯依次为 15、15、48、16 条。出入口坐标取自项目已有数据，通道长度和拐点根据相对位置推定。这里未采集实测地下平面图。上下行的中心线共用，按行进方向选扶梯。通道采用独立三维场景和自动跟随，玩家可以加速、暂停或跳过。
- `metro-passage.js` 使用活动踏板、双向皮带、重复材质、转角灯箱和两名复用的旅客。每次退出释放临时贴图和实例。直梯保留进出站开门过渡。站厅和站台在原有列车运行和乘客服务上叠加 `metro-art.js` 的主题构件。
- 进站后 N 或「乘车指南」可查询目的站、换乘、方向和出口。选出口后从站厅出口出站。车上禁止切出口。游戏中 2 号线西段尚未与另四线连通。路径程序检查 39 × 36 个起终点组合，含同站。1,079 组连通，325 组提示换用地面交通。此项检查路径和站序，未逐条搭乘列车。
- `mobility-kit.js` 的 18 组外观档案组合共享单车、共享电单车、普通电动车、儿童车和厢式快递三轮车。车架、轮距、箱体和附件使用实例或合并几何，车标与文字共用一张程序绘制的小图集。车辆标识为游戏造型。参考[小牛 U1](https://www.niu.com/product/u1/design)、[雅迪车型](https://yadea.com.cn/all-models/)及[合肥邮政快递车辆](https://ah.spb.gov.cn/ahsyzglj/c100057/c100061/202608/770819fda92040e28d266e32d0c78466.shtml)。
- 共享车使用同一编号借还。异地归还需有相同外观档案的空位。四个时段只调度视距外的可用共享车，保留骑行、临停车和每处可用的最后一辆同款车。私家车和儿童车不开放借用。快递三轮车在适合轮距的既有路线模拟装货和投递停靠，尚未绑定玩家订单和真实柜机。146 个可经营摊位保留 10 种货品、原价和营业时段，按坐标生成 49 辆手推车、42 辆三轮摊车和 55 处移动柜台。

### 重建和复查

以下命令在游戏目录运行。只调整样式时无需重新选停车位。更改路网、站口、绿化或碰撞后先构建，再运行选点，最后重新构建并验收。选点使用游戏实际道路和碰撞，加载时临时排除上一轮新增车位，改写 `src/traffic/connection-bays.js`。不得用手工加点覆盖未通过净空的区域。

```sh
python3 build_v3.py
MZ_FLEET_SEED=194 node tests/qa_auto.mjs bake-connections
python3 build_v3.py
MZ_FLEET_SEED=194 node tests/qa_auto.mjs connections,curb-audit,access,metromap
MZ_FLEET_SEED=194 node tests/qa_auto.mjs connections,access,metromap mobile
MZ_FLEET_SEED=194 node tests/qa_auto.mjs train-ride
MZ_FLEET_SEED=194 node tests/qa_auto.mjs train-ride mobile
unzip -tq bookstark-mingzhu-walk-3.131.0.zip
```

选点共检查 553 处，新增 494 处，分布为地铁口 89、公交站 17、广场与枢纽 28、公园 162、街区 198。与原有 215 处合计 709 处。未通过独立停车区选点的地铁入口为 `metroA`、`swanLibrary`、`botMetro-tianzhu-3`、`oldMetro-hegongda-A`、`oldMetro-baogong-A`。保留这些地铁口的交通功能。参考[合肥地铁站停车调整](https://ah.people.com.cn/n2/2023/1115/c227131-40642168.html)和[蜀山区缓冲区](https://ah.people.com.cn/n2/2022/0816/c374164-40082455.html)，共享区和私人停车区用不同色带区分。

### 本地验收口径

- 使用 Chromium 和模拟触屏，分别验证天鹅湖 A 口进站、B 口出站、C 口直梯、站内搜站、路线展示、共享单车和共享电动车借还。明珠广场检查向前步行和摇杆进站。全量脚本在每个入口检查步行到触发线和站内外状态，94 个扶梯口和 19 个直梯都检查返回键和地面位置。全量往返使用跳过，未逐口看完动画。
- `train-ride` 使用键盘和触屏操作，天鹅湖 A 口进，4 号线到图书馆，换 3 号线到繁华大道，再乘 7 号线到明珠广场 A 口出。仅在测试响应里加入站台、换乘标识和站厅出口的定位钩子。每一段等游戏开门后上下车，验证目的站、到站时出站键、换乘指令和选定的地面出口。走廊步行与车门定位分开验收。
- 骑行区检查记录 1,946 辆可借单车、2,003 辆可借电单车、1,209 辆私有及儿童车、441 个预留空位。另有 18 个普通专项租用位和 4 个配送点。实际交互检查无漏识别、无私车可借。跨区还车和多次调度后 5,158 个车辆编号未重复或减少。60 辆快递三轮车加入调度池。80 米内可找到共享车的地铁口从 3.130.0 的 15 个提高到 90 个，电单车从 13 个提高到 90 个。筛查使用直线距离。
- 完整 ZIP 共 256 个文件、16,500,845 字节，比 3.130.0 增加 20,518 字节。SHA-256 为 `0f095cfb94f500cb95a378e4363b7dad5adb78ada56dcc48db22ef14f4dd3b1f`。图集在客户端生成。归档校验和浏览器测试使用本地包。

## 3.132.0 私人电动车与自行车

**本地构建，未发布。** 参考图和生成原则见[城市生成规范](../../docs/mingzhu-walk-city-generation.md)。本次只调整骑行角色、车辆和街道投放，保护边界见[专项名录](../../docs/mingzhu-walk-protected-sites.md)。底图、照片、模型文件与原停车区坐标均未替换。

### 扩充车型与配置

| 模块 | 决定的内容 |
| --- | --- |
| `src/vehicles/two-wheel.js` | 车架和设备兼容表，单位为米和米每秒。电动类分轻便、复古、简约、运动、接送。脚踏类分通勤、复古、折叠、山地、公路。每类 4 套装备与品牌搭配、5 种车漆，共 200 种可选配置。 |
| `src/vehicles/mobility-kit.js` | 保留旧编号。新增车型使用独立车漆与品牌格，沿用一张运行时生成的 768 × 448 图集。车架、配件与服装分别按种子选取。公园湖边偏运动骑行，居住区和学校偏接送，白天增加购物篮。 |
| `src/vehicles/shared-cycles.js` | 按车架和装备缓存可动、停车近景、停车远景三类几何。换漆共享顶点位置、法线、纹理坐标和索引，单独替换车身颜色。私人车不参与租还和跨区调度。 |
| `src/vehicles/cyclists.js` | 与汽车共用车队种子及让行、信号和碰撞管理。骑手有 12 组服装和头盔搭配。握把位置、躯干前倾、转向、侧倾、车轮与脚踏相位跟随骑行。当前乘客或视野内车辆保留原班次。 |
| `src/roads/street-sections.js` | 按同一街段、同侧、同宽、同偏移连续的非机动车道条带生成骑行段。最小宽度 2.2 米，直行半程至少 14 米。剔除外绕、缺口、保护区、绿化和实体遮挡。附近动态骑行池上限 24 个，超出观察范围后回收。 |

固定名单保留 518 条配送排班，成对餐架、丹霞路专线与展示点保留配送。剩余路线按时段分给居民或外卖骑手，午饭和晚饭时提高派单比例。只按当前职责显示保温箱、餐袋与餐架交接。不要把排班总数当作路上的外卖人数。

### 验收方法

```sh
node --no-warnings qa-auto/rider-rules.mjs
python3 build_v3.py
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs curb-audit,connections,riders
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs connections,riders mobile
unzip -tq bookstark-mingzhu-walk-3.132.0.zip
```

去掉 `NO_SHOTS=1` 可在 `qa-auto/` 查看场景截图。测试通过浏览器定位到车辆附近，随后用键盘或模拟触屏操作搭乘、切换视角和下车。采样中按外卖时段跳转游戏时钟，位置和视野内的车辆可能影响实际计数。

固定种子 194 的本地名单如下。另按玩家附近的可用车道动态投放，表内不含这部分车辆。人数是模拟参数的结果，不能视为交通调查或同屏人数。

| 状态 | 私人电动车 | 私人自行车 | 共享骑行 | 外卖 | 快递三轮 | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10:30 | 373 | 199 | 56 | 110 | 60 | 798 |
| 11:54 | 324 | 173 | 52 | 189 | 60 | 798 |

- 上午名单含 178 种私人车辆配置。停车区 1,000 辆成人私车覆盖 196 种配置，另有儿童车 209 辆。3,949 辆可租共享车、441 个预留空位与原来一致。测试核对了 200 种配置的 600 组模型数据及换色缓冲复用，近景截图抽查 10 类车架。
- 最终包 Chromium 桌面键盘与模拟触屏均通过私人两轮车搭乘、前后视角切换、下车、共享车借还，以及 94 个站口和 19 部直梯往返检查。没有在实体手机上测试。
- 抽取距游戏原点 6 公里以外的 24 处普通街区。桌面观察到 18 处有可见骑手，模拟触屏为 19 处。沿这些可见角色的路线按每 0.35 秒采样 95 秒，未发现采样点落在非机动车道外。本项不代表每条道路都有骑手，也不涵盖每次临时避让。
- 正式压缩方式下 ZIP 为 16,508,021 字节，较 3.131.0 增加 7,176 字节，仍为 256 个文件。SHA-256 为 `8122fdf2168124669c0d9e7f497880d619c26c7f2b4308c0401480504399a333`。

## 3.133.0 全区骑行补充与建筑系统核对

**本地构建，未发布。** 对照[城市生成规范](../../docs/mingzhu-walk-city-generation.md)、[保护名录](../../docs/mingzhu-walk-protected-sites.md)及[地点索引](../../docs/mingzhu-walk-site-index.md)。本次补充两轮车投放，复用既有商铺和楼体信息估算街区需求。建筑外形、房间生成、照片建模和院路几何保持原样。

### 骑行投放

| 范围 | 生成和检查方式 |
| --- | --- |
| 停车区 | `src/vehicles/mobility-kit.js` 保留原 215 处的 1,675 辆共享车，增加 258 辆成人私人车。`src/vehicles/shared-cycles.js` 按原铺装长度重排车辆、分隔线及碰撞位置。新增私车和儿童车不参与租还。 |
| 专项小区 | `src/vehicles/cyclists.js` 对已有环线每 1.5 米核对一次路面。48 处复用环线，16 处缺少环线、1 处局部脱离路面的地点改用出入口段。`src/landmarks/landmarks.js` 将南侧已有柏油路中心线同时交给绘制和路面判定。原配送排班和取送点保留。 |
| 普通小区及外围 | `src/landmarks/campus.js` 复用住宅支路和院内联络路的分块索引。`src/roads/street-sections.js` 提供连续骑行段。`src/vehicles/rider-districts.js` 按距玩家的位置从已有路网就近筛选，避让交叉口和禁止通行的路段，检查直线、转弯及车辆外沿。 |
| 时段与密度 | `src/buildings/building-life.js` 复用店铺空间索引。结合专项店铺、商业楼、城市模拟人流、建成密度和时段，长路段高峰可错开半圈增派一位骑手。附近额外骑行角色上限为 24 名。每帧最多检查 4 条新候选路线，复用邻近街块的净空结果。 |

### 建筑系统现状

1. **地理和外观。** 确认地点沿用专项模型。普通楼按轮廓和楼高形成外壳，`src/buildings/facade-finishes.js`、`src/buildings/roof-profile.js` 和 `src/world/outer-city.js` 处理立面用途、屋顶、玻璃层次和夜间窗光。外围按 224 米街块加载。建筑入口按区域和固定种子选择装饰、雨棚、门框与墙材。
2. **楼层和房间。** `src/buildings/building-plan.js` 根据用途、尺寸和楼层确定单元、层内门数和分区。`src/buildings/city-rooms.js` 与 `src/buildings/room-furniture.js` 进入时生成走廊或当前房间，门牌决定陈设和朝向。支持住宅、商店、办公楼、教学楼、仓库、酒店、门诊七类。酒店入住、商铺营业时段等会影响实际访问。
3. **场馆和商业。** `src/venue-catalog.json`、`src/landmarks/venues/venue-style.js`、`src/landmarks/venues/special-venue.js` 与 `src/gameplay/venue-activities.js` 组合用途、入口、大厅、设施及活动。按楼宇入口计有 393 处专项场馆。地图另收录专项地点与地铁站，实测场馆目录显示 30 类、461 个入口。两种口径有重合。
4. **数量核对。** `ride-coverage` 读取包内数据和运行时对象。既有区 23,737 条、外围 50,904 条，合计 74,641 条楼宇入口记录。外围另有 29 栋仅保留外壳与碰撞。按通用楼层规则计算的房号容量为 1,260,266，不能作为逐室进入的实测覆盖。沿墙 19,885 个、独立街坊 25,460 个、外围 18,771 个，合计 64,116 个模拟临街铺位。铺位、楼宇入口与场馆入口不可相加计作楼栋。
5. **体验抽测。** 桌面候选包抽测全部 30 类场馆，每类一处，核对活动、大厅、楼层入口及返回。另通过地图场馆分类选中电影院，前往后使用 F 进入。普通房间按预设户型分区，外墙窗位与室内物件没有逐一测绘对应。

### 验收方法

```sh
node --no-warnings qa-auto/rider-rules.mjs
node --no-warnings qa-auto/street-rules.mjs
python3 build_v3.py
node --no-warnings infill/verify.mjs
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs curb-audit,connections,riders,ride-coverage
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs connections,riders,ride-coverage mobile
MZ_FLEET_SEED=194 NO_SHOTS=1 node tests/qa_auto.mjs ride-coverage,facilities
unzip -tq bookstark-mingzhu-walk-3.133.0.zip
```

普通支路抽取首段至少 28 米的住宅支路，外围街区抽取距原点 6 公里以外的普通街边停车区，各选 24 个。全图按 5 × 5 公里划 36 格，每格选靠近中心的合格街段，不按是否有骑手预筛。角色可见按 83 米内的活动位置统计。场景测试用游戏时钟推进，分别以 08:00、10:30 和 23:00 开始同一组外围访问。逐点累计仅表示抽样期间观察到的数量。全区各处按需生成，不保证所有道路上随时有车。

### 3.133.0 本地结果

- 桌面键盘和模拟触屏通过骑行搭乘、换视角、下车、两类共享车借还、94 个地铁口和 19 部直梯往返。709 处都有成人私车。1,258 辆成人私车和 209 辆儿童车未混入 3,949 辆可租车，441 个调度空位保留。
- 65 个专项小区全部观察到新增居民。全图分格 36/36、外围停车区 24/24、住宅支路周围 24/24 可见动态骑手，其中 23/24 处能在院内路本身看到骑手。桌面和模拟触屏的白天路线抽样均未发现离开对应铺装或碰到绿化。
- 按早高峰、日间和夜间顺序，24 个外围点累计可见 222、178、39 人次，模拟触屏为 216、182、42 人次。游戏时间持续前进，以上不是城市同时在线人数。
- 地图核对通过 508 条专项记录、3,420 个既有楼体轮廓、29 条华地润园院路及 7,637 个落客点。ZIP 校验通过，256 个文件共 16,510,465 字节，比 3.132.0 增加 2,444 字节。42 个资源文件内容相同。SHA-256 为 `964d32ce56068e1b312858d07870a3371367cf9100011212e1b0dcfe006a555b`。

## 3.134.0 建筑、小区与室内组合

**本地构建，未发布。** 来源与组合优先级见[城市生成规范](../../docs/mingzhu-walk-city-generation.md)，例外查[保护名录](../../docs/mingzhu-walk-protected-sites.md)和[专项索引](../../docs/mingzhu-walk-site-index.md)。

### 实施入口

- `src/world/district-mods.js` 读取已有土地覆盖、街区用途和保护网格。`src/buildings/estate-kit.js` 为巷里、红瓦、桂园、梧桐、湖岸、云庭、书院、厂院提供配套色板、建材、铺装和树种。这些名称是风格代号。加风格时维护 `pools` 和与装修兼容的 `decors`。
- `src/world/infill.js`、`src/world/outer-city.js`、`src/world/flight-city.js` 和 `build_v3.py` 连接外围、补图、无专项处理的普通旧楼和空中远景。六类立面共用过滤后的窗台、分色和窗间竖框。四坡屋面兼容有无重复终点的轮廓。地面和空中的外墙、屋顶分别沿用对应地形基准。门楼、灯箱、对讲机、栏杆和阳台花盆由 `src/buildings/building-life.js` 在近处加载。搜索只给最终候选计算街区风格。
- `scripts/pack_buildings.py` 对照楼名校正了 27 条普通楼记录的用途和层数。`outerDoor` 单独将外围轮廓用途转为室内用途。入口、临街底商、商场店铺和门牌分别计数。外围还有 29 个没有安全入口的轮廓。
- `src/buildings/home-kit.js` 按窗边到门口顺序编排两侧房间，记录最小进深、是否开敞、走廊宽度和门洞。单身公寓至四室两厅有 18 种基础平面，左右镜像另算。八种装修分别为浅橡木、胡桃木、青灰、奶油白、原木绿、暖陶、深蓝和水磨灰。家具和墙饰按户搭配。
- `src/buildings/building-plan.js` 使用楼栋、单元和房号生成平面。`src/buildings/interior-parts.js`、`src/buildings/room-furniture.js` 和 `src/buildings/city-rooms.js` 将分区、墙体、门、地面、家具、交互、碰撞和室内地图连接起来。房间只在进入时构建。窗景随楼层和时段变化，挂钟走游戏时间。窗外是程序绘制的模拟街景，户型没有逐户测绘。
- `src/landmarks/campus.js` 和 `src/assets/campus.json` 处理院路和花坛。旧版扫描发现 18 段车身净空不足。普通区域调整 17 段和其中一处相连支路，保留共用节点连接。锦绣大道教学楼保留原有铺装，行车终点沿原路后退 12.25 米。每 0.25 米检查车身，最后约 11.1 米存在障碍。核对时检查整段院路、入口、树木和首尾连接，保护区不改路面。

### 覆盖口径

| 按游戏数据统计 | 主城区 | 外围 | 合计 |
| --- | ---: | ---: | ---: |
| 全部楼栋入口 | 23,737 | 50,904 | 74,641 |
| 接入新规则的入口 | 21,221 | 50,901 | 72,122 |
| 其中住宅入口 | 17,622 | 38,049 | 55,671 |
| 新规则下的住宅门牌容量 | 337,037 | 551,033 | 888,070 |
| 新规则下所有用途的门牌容量 | 420,506 | 768,638 | 1,189,144 |
| 参与外观组合的补图和外围轮廓 | 18,256 | 50,225 | 68,481 |
| 其中符合四坡屋面条件的轮廓 | 1,759 | 5,082 | 6,841 |

表中外观统计限于 18,882 个补图轮廓和 50,933 个外围轮廓，未把其他普通旧楼计入。楼栋入口另有 2,519 个不套用新室内组合，包括 393 个专项入口、1,756 个缺少普通片区标记的入口、357 个被网格拦下的入口与 13 个无可用正立面的入口。另有 7,472 段院路和 40,634 个种植点接入风格规则。以上为解码统计或可生成容量。

### 复测

在游戏目录运行。浏览器测试按行执行，避免多个 WebGL 实例同时占用内存。

```sh
python3 build_v3.py
node --no-warnings qa-auto/estate-rules.mjs
node --no-warnings qa-auto/interior-plan.mjs
node --no-warnings qa-auto/district-mods.mjs
node --no-warnings infill/verify.mjs
MZ_FLEET_SEED=194 node tests/qa_auto.mjs campus-check,visual-flight,ride-coverage
MZ_FLEET_SEED=194 MZ_ROOFS=1 node tests/qa_auto.mjs facilities,estates,suites,buildings
MZ_FLEET_SEED=194 node tests/qa_auto.mjs estates,suites,buildings mobile
unzip -tq bookstark-mingzhu-walk-3.134.0.zip
```

### 3.134.0 验收记录

- 地图比对通过 508 条专项记录、3,420 个既有楼体轮廓、29 条华地润园内部路和 7,637 个落客点。对比 3.133.0 的院路数据，检查修改前后各段两侧 3 米均避开保护区，原有铺装指定值、种植点、道路切入点和编号不变。
- 在带家具的 360 组布局上按游戏碰撞半径做网格搜索，2,112 个分区和 2,412 个互动点均有可达位置。6,841 个四坡屋面逐个检查三角形法向、檐高、脊高和不同轮廓编码的生成结果。
- 用相同的玩家轿车和车队种子对比 3.133.0 与本版。8,350 段院路在路网中均有对应边，孤立节点为 0。中心线按不大于 1.08 米的间距检查 319,776 个位置，静态车身阻挡从 18 段降为 0，树木和绿化冲突均为 0。另在小区、学校、医院各开一段，均超过 25 米。检测未穷举车流、速度、偏离中心线或其他车型。
- 压缩包共 256 个文件、16,522,029 字节，比 3.133.0 增加 11,564 字节。42 个资源文件中只改了 `blocks.json` 与 `campus.json`。ZIP 完整性和解包内容核对通过。SHA-256 为 `7e109e86387d962050e8a2ea528358d8dcd5a0f1f17b848a87abe3db39b353fe`。
- 桌面端驾驶与乘机视角切换、地面和驾驶舱分层渲染、自适应分辨率和固定清晰度通过。驾驶与乘机两次检查的 WebGL 错误值为 0。夜间窗景为室内模拟画面。
- 复核 709 处两轮车停车区、65 处已确认小区、36 个全图分格、24 个外围样点和 24 个院路样点。住宅支路周围 24 处可见骑行，23 处在院内路本身可见。早高峰、日间、夜间在 24 个外围样点分别累计看到 214、180、43 人次。
- Chromium 桌面键盘与模拟触屏均从运行时读取全部 74,641 个楼栋入口。主城区、外围各创建 18 种样本并销毁。每端实际走进主城 103 室的餐客相连两室两厅与外围 101 室的带画室四室两厅，用 W 键或触屏摇杆前进，用 F 键或互动按钮坐下、起身和返回。检查了日夜切换、门牌、选层、换单元、普通商店、酒店入住、教学楼、社区医院楼层和华地润园 3 栋原 201 室。教学楼落客处沿同一路线加密到 0.25 米取样，最近一次碰撞在停车点外 1.25 米。
- 桌面端另抽查 30 类专项场馆各一处，验证大厅、活动、楼层及退出。实机截图保存在 `qa-auto/`，按 `desktop-estate-*`、`mobile-estate-*`、`desktop-flats-*` 查找。以上均为本地浏览器测试，没有逐户走访，也没有在实体手机上测试。

## 3.135.0 专用楼栋和院区

2026 年 12 月 14 日。先核对[六类设施生成规则](../../docs/mingzhu-walk-city-generation.md)及[原址保护范围](../../docs/mingzhu-walk-protected-sites.md)。清单里的院区名来自已有地图和用地数据，内部房间与跨楼动线属于游戏设定。

### 修改入口

- `infill/facility-lots.mjs` 读取同一地区的 OSM 用地预处理结果 `zones.json`。使用原有投影和门牌编号，索引主城区与外围楼门，保留与原用途匹配的地块。已有输入包括原 `qa-auto/building-survey.json` 和当前区域的 `release/assets/`。仅在更新区域资料时运行 `GIS_DIR=/path/to/gis node --no-warnings infill/facility-lots.mjs`，比对地块数量、排除项和种子后再构建。日常构建直接将 69,806 字节的 `infill/facility-lots.json` 并入 `assets/district.json`。
- `src/buildings/facility-plan.js` 定义规模、学段、分楼、连廊和楼层功能。`building-life.js` 按楼门种子关联同一份设定，`drive-map.js` 负责地图筛选。地图的“楼宇”页可以搜“中国科学技术大学附属第一医院”或“门诊楼”，选具体楼门导航或传送。
- `src/landmarks/venues/venue-style.js`、`venue-parts.js` 和 `special-venue.js` 负责入口与大厅。商场按 `tenants.js` 选择楼层业态和营业时间。设有放映区的商场在倒数第二层第一间提供咖啡柜台、短片和座位。
- `src/buildings/building-plan.js`、`city-rooms.js` 和 `interface.css` 共用楼层名、房间号、电梯目录和互动标签。`room-furniture.js` 按区域调用 `facility-parts.js`。`facility-annex.js` 负责行人、体育场、车库、装卸与连廊。`commercial.js` 按车型和配色缓存停车区车辆。只在入内时建立场景，退出后沿用原街道处理。
- 附属空间为独立可步行场景。扶梯用互动换层，车库车辆用于展示。转运车不能开到街上，楼间连廊未在街面添加实体。现有专项模型保留各自入口和玩法。

### 全区计数

| 游戏用途 | 主城区入口 | 外围入口 | 合计 | 其中有地块归属 | 关联地块数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 医院 | 90 | 109 | 199 | 199 | 40 |
| 学校 | 675 | 721 | 1,396 | 1,359 | 244 |
| 商场 | 4 | 10 | 14 | 11 | 8 |
| 办公 | 1,058 | 7,164 | 8,222 | 13 | 7 |
| 工业 | 290 | 866 | 1,156 | 883 | 244 |
| 酒店 | 352 | 0 | 352 | 5 | 3 |
| 合计 | 2,469 | 8,870 | 11,339 | 2,470 | 546 |

依据 74,641 条楼门记录计算。同一地块可有多个入口，独立楼按已有类别和楼名取用规则，未强制补齐各区的每种用途。楼栋记录中带场馆大厅的条目共 655 条，另有专用地点也列入地图场馆目录。60 条既有四类场馆记录继续原逻辑。按实际层数和每层容量推算，可按需生成 217,653 间专用房间。

### 复验

```sh
python3 build_v3.py
node --max-old-space-size=4096 --no-warnings qa-auto/facility-rules.mjs
node --max-old-space-size=4096 --no-warnings qa-auto/estate-rules.mjs
node --max-old-space-size=4096 --no-warnings qa-auto/interior-plan.mjs
node --max-old-space-size=4096 --no-warnings qa-auto/district-mods.mjs
node --max-old-space-size=4096 --no-warnings infill/verify.mjs
MZ_FLEET_SEED=194 node tests/qa_auto.mjs facility-visits,suites,facilities,estates
MZ_FLEET_SEED=194 node tests/qa_auto.mjs facility-visits,suites,estates mobile
unzip -tq bookstark-mingzhu-walk-3.135.0.zip
```

- 验证全区楼门的稳定编号、坐标、楼高、保护范围及倒序生成。检查 11,339 个入口立面生成及 66 对医院连廊的 132 个端点，同院配对、距离和目标楼门均通过。以 38 种设备配对测试小型、大型、两种镜像，152 个布局中 608 处分区和 768 个互动点均有可通行位置。住宅回归另检查 360 个布局、2,112 处分区和 2,412 个互动点。
- 地图核对通过 508 条专项记录、3,420 个既有轮廓、65 处已确认小区、华地润园 29 条内部路和 7,637 个落客点。楼门总数和既有街道保持不变。
- 本地 Chromium 按发布包分别抽样六类入口，使用测试工具定位、模拟步行，键盘和模拟触屏验证操作。覆盖模拟取号、B1 转运区、25.82 米连廊换楼、投篮、实验室、商场扶梯、绕过收银台前往放映区、播放短片、就座与起身、装配计薪、开放办公区和酒店入住。主城和外围普通住宅另用键盘和触屏摇杆各走访一间，核对 201 室原入口。桌面端另抽查 30 类原有场馆。截图见 `qa-auto/desktop-facility-*.jpg` 和 `qa-auto/mobile-facility-*.jpg`。以上未遍历每间房，也未在实体手机上测试。
- 压缩包 `bookstark-mingzhu-walk-3.135.0.zip` 为 16,557,072 字节，比 3.134.0 增加 35,043 字节。256 个文件和构建目录逐字节相同，资源目录仅变更 `assets/district.json`。ZIP 的 SHA-256 为 `5d5eabd0e4b7ca16b128d44ddd5d1d6fc8f53b5c50204d66c6740c5e600fd590`。

### 3.135.0 发布记录

2026 年 12 月 14 日 10 时 48 分，[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 从 3.125.0 更新到 3.135.0，合并 3.126.0 至 3.134.0 的本地改动。公开范围和权限不变。历史章节中的“未发布”表示当时的记录。上一版仍可从历史版本清单读取。

- 当前版本编号为 `bf391d0eac17f731eb0b8dfac6bfc3984fb078ee74a8b1423e587c0aff90f29b`。市场详情和版本清单一致。已逐个下载线上 256 个文件，共 34,642,681 字节，每个文件的 SHA-256 均与发布包一致。
- 全区检查与键盘、触屏回归日志见 `../mingzhu-facilities-31350/`。其中 `online.json` 记录线上校验值，`desktop-verified.log`、`mobile-verified.log` 记录本地 Chromium 桌面和触屏模拟抽查。复验当前发布入口可从游戏目录执行 `node ../mingzhu-facilities-31350/public-smoke.mjs bf391d0eac17f731eb0b8dfac6bfc3984fb078ee74a8b1423e587c0aff90f29b`。
- 通过公开清单装载本次发布的原始游戏文件，在只允许脚本的内嵌页中打开地图，搜索“中国科学技术大学附属第一医院”，返回 7 个游戏楼门。选择 1 号门诊楼，传送到入口并用 F 进入大厅。该场景加载 242 个文件，未出现资源请求失败或脚本异常。跨域内嵌页中浏览器阻止了操作帮助和乘车指南关闭按钮的自动聚焦，单独记录两条提示。结果见 `../mingzhu-facilities-31350/online-browser.log` 与 `../mingzhu-facilities-31350/online-hospital.jpg`。

## 3.136.0 住宅装修、开放画库与异步贴图

**2026 年 12 月 14 日，[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 已从 3.135.0 更新到 3.136.0。** 画库放在游戏所属的 BookStark WebDAV。下方验收部分的装修对比图取自本地测试包，线上验证单独记录。

### 实现位置

- `src/buildings/home-kit.js` 与 `src/buildings/decor-styles.js` 先选户型和朝向，再用楼栋、单元、楼层和户号选择整户风格。八类街区各有六种候选风格。可单独替换硬装、沙发、茶几、灯具、床头、柜门、织物、地毯、五金、离线画和画框。参考案例见[城市规范](../../docs/mingzhu-walk-city-generation.md#31360-普通住宅装修和联网挂画)。
- `src/buildings/room-surfaces.js` 与 `src/buildings/interior-finishes.js` 共享木地板、柜面、墙漆、瓷砖和织物图集。窗光按第一道隔墙收束，室内日夜更替时更新照度。靠垫、被面及沙发共用圆角网格。卫生间镜子和窗景使用本地绘制的近似效果。
- `src/buildings/decor-details.js`、`src/buildings/interior-parts.js`、`src/buildings/room-furniture.js` 负责沙发墙、离线画、吊灯、家具、厨卫和床具。保持坐下和活动站位。医院、学校、酒店、商场、工业楼和办公楼不从住宅库取画，华地润园 201 室等专项场景沿用原模型。
- `src/landmarks/venues/museum-art.js` 与 `src/buildings/city-rooms.js` 先画本地版画，在实际进入房间后从游戏 WebDAV 取一至两张图。不发送门牌、登录信息或来源页。首批 51 幅名作优先约占四分之一的抽取机会，另外的选择来自全部 640 幅。餐边柜和沙发背景画去重。保留作品原比例，横竖框分别选画。出门时取消请求。跨域失败、超时、网络错误、格式错误、尺寸不符和解码失败均保留本地画。
- `src/rendering/texture-image.js` 统一处理异步改变像素尺寸的图集。实测道路灌木占位图从 1×1 变成 1254×1254，叶片从 4×4 变成 960×960，原来在 WebGL2 已分配的纹理上直接上传会触发 1281。现先释放旧分配，再写入真图并标记更新。远景角色和广电中心表面使用相同的更新函数。三张室外贴图故意推迟到首帧后再返回，错误从 1281 降为 0。日志见 `delayed.log` 与 `delayed-fixed.log`。

### 画库和后续扩充

- 资源目录为 `/games/mingzhu-walk/paintings/nga-640-d2d73030c47b/`。读地址使用 [BookStark 的静态资源入口，示例为梵高《自画像》](https://cloud.vs2010wy.top/dav-public/admin/games/mingzhu-walk/paintings/nga-640-d2d73030c47b/106382.jpg)。只公开此版本的 640 张 JPEG。WebDAV 登录资料、清单和发布程序均不随游戏分发。
- 图源为 [National Gallery of Art, Washington 开放图像](https://www.nga.gov/artworks/free-images-and-open-access)，选取元数据见[美术馆数据集](https://github.com/NationalGalleryOfArt/opendata)。`qa-auto/nga-ids.txt` 记录游戏选用的作品号，`qa-auto/nga-catalog.py` 读取 `objects.csv` 和 `published_images.csv`，只接受 `openaccess=1` 的绘画主图。四个作品号有多张同为主图的扫描件，固定选择一张。
- 更新时从游戏目录执行 `python3 qa-auto/nga-catalog.py /path/to/opendata/data /path/to/new-artifacts`，使用空目录生成新版本，核对图片、短题、来源与清单。按内容摘要分目录，用项目 WebDAV 素材发布器仅上传 `collection/` 下的 JPEG，公共路径与存储路径一致。保留旧版目录，以便既有客户端继续用图。同步更新脚本中的基准数量与验收产物路径。
- 本期原始预览最长边为 640 像素。640 张共 54,645,796 字节，单张 39,729 到 199,605 字节，竖幅 243 张，横幅及方形 397 张。340 个不同的馆方署名含画派及待考归属。加载时只需本地作品清单与单张图片，首屏不请求画作。
- 已核对线上版的 640 个不同摘要。在浏览器沙箱中不带凭据读回所有资源，响应类型、尺寸、画布像素和 SHA-256 核验记录见 `../mingzhu-interiors-31360/nga-webdav.log` 和 `collection.json`。本期图片总量未进入游戏包。

### 验收

运行目录为 `artifacts/mingzhu-walk-v3/`，日志和样本放在 [mingzhu-interiors-31360](../mingzhu-interiors-31360/)。

```sh
python3 build_v3.py
node --max-old-space-size=4096 qa-auto/decor-rules.mjs
node --max-old-space-size=4096 qa-auto/estate-rules.mjs
node --max-old-space-size=4096 qa-auto/facility-rules.mjs
node qa-auto/interior-plan.mjs
node qa-auto/district-mods.mjs
node infill/verify.mjs
node qa-auto/gallery-recovery.mjs
node qa-auto/nga-browser.mjs
MZ_LATE_TEXTURES=1 MZ_STYLES=1 MZ_ROOMS=after MZ_FLEET_SEED=194 node tests/qa_auto.mjs estates,suites,facility-visits
MZ_ROOMS=after MZ_FLEET_SEED=194 node tests/qa_auto.mjs estates,suites,facility-visits mobile
node ../mingzhu-interiors-31360/preview.mjs
unzip -tq bookstark-mingzhu-walk-3.136.0.zip
```

1. 按实装数据枚举 55,671 栋普通住宅的 888,070 个门牌。核心区 337,037 户，外围 551,033 户。12 种风格都有 18 种户型和全部 640 个主画编号。全区实际枚举出 36,787 种装修参数组合。该数量包含未必能在特定户型看到的模块，不等于独立户型或人工走访数。抽查 13,255 户的重复选择、候选部件、横竖方向和两处挂画去重。
2. 360 组家具通行与互动检查、152 组专用设施房间检查均未发现阻断。保留 508 条专项记录、65 个小区、华地润园 29 段道路及原图 3,420 个轮廓。对比上一版 ZIP，地图、照片还原室内、游戏贴图等全部 `assets/` 资源无变更。
3. 模拟不进入房间、离线、503、HTML 错页、JPEG 损坏、跨域失败、出门取消、超时和在线替换。只有正常图像改变画布，连续 30 帧未重复发起图片请求。
4. 本地压缩包 `bookstark-mingzhu-walk-3.136.0.zip` 含 256 个文件，16,582,770 字节，比上一版 3.135.0 增加 25,698 字节。ZIP 与 release 目录逐个文件比对通过，权限不变。SHA-256 为 `b3d291dadd967b495a7401d968f81594524a44a166e23805ca47a51819079707`。
5. Chromium 桌面键盘与 390×800 触屏模拟通过普通住宅进出、走动、沙发起坐、楼层切换和六类公共设施抽查。桌面端另抽 12 种客厅，20 个画框从线上 WebDAV 加载成功，结果见 `desktop.log`、`mobile-verified.log` 和 `gallery.json`。首轮触屏截图任务结束时进程收到终止信号，另跑完整触屏回归，退出码为 0。未作真机或逐户人工走访。
6. [可搜索画库、同户离线与联网截图、装修前后对比](../mingzhu-interiors-31360/rooms.html)已通过桌面和手机宽度检查。预览页内嵌游戏实测截图，选中单张作品时才读取 WebDAV。画作来自 [National Gallery of Art, Washington](https://www.nga.gov/artworks/free-images-and-open-access)。

### 3.136.0 发布记录

- 线上版本编号为 `61d8dc34e7617aa2eef6c84d0f442a4b0b1abd18c83303d151fe24caf3d77012`。原工具编号、标题、访问范围与权限保持不变。浏览器打开工具市场详情页，确认版本与更新说明。上一版 3.135.0 的版本清单仍可读取。
- 工具详情与版本清单一致。用新版本号从市场逐项下载全部 256 个文件，共 34,709,238 字节，各文件的 SHA-256 均与发布包相符。画库单独校验 640 幅，共 54,645,796 字节。检查记录见 [online.json](../mingzhu-interiors-31360/online.json)、[market-check.log](../mingzhu-interiors-31360/market-check.log) 和 [nga-webdav.log](../mingzhu-interiors-31360/nga-webdav.log)。
- 在 Chromium 沙箱中读取线上包，从地图搜索“支路 住宅 394”，选择 `block-955845293`，用键盘从街道进入 1 单元门厅，走到 102 室并进屋。门厅未发起画作请求，进屋后 `46623.jpg` 与 `61357.jpg` 均返回 200 并分别更新两张画布。回门厅后将浏览器设为离线，再次进屋显示本地画，新增画作请求为零，可以按 F 回走廊。对比[联网](../mingzhu-interiors-31360/online-102.jpg)和[断网](../mingzhu-interiors-31360/offline-102.jpg)。本项覆盖已加载游戏后断网。
- [线上抽查日志](../mingzhu-interiors-31360/online-browser.log)记录 239 个按需加载的包内文件，零资源失败、零游戏脚本错误。跨域框架的两次自动聚焦限制单列。首次脚本限时 26 秒，在软件渲染环境走到房门前超时。按实际门牌提示等待后通过，未改发布包。750×470 视口的长地址会遮到顶部地标计数，后续可优化。触屏回归来自本地同版模拟设备。
- 在游戏目录复验线上版本可用 `node ../mingzhu-interiors-31360/public-smoke.mjs 61d8dc34e7617aa2eef6c84d0f442a4b0b1abd18c83303d151fe24caf3d77012`。脚本按工具市场当前版本核验。

<a id="v31370"></a>
## 3.137.0 街区生活与四季

2026 年 12 月 14 日完成五轮组合改造，随 3.138.0 发布。城市场景沿用原地理输入。查看[截图图册](../mingzhu-life-31370/index.html)、[验收记录](../mingzhu-life-31370/验收记录.md)和[包文件比对](../mingzhu-life-31370/package.json)。

### 按五轮查实现

1. 街区与相邻去重。先调用 `installDistricts` 注册用地、保护区及地表统计。`src/world/district-mods.js` 提供 11 类街区参数，按地块或实体编号、用途和部件取稳定种子。保留地点优先于随机结果。地图资产就绪后，`infill/retail-profiles.mjs --pack` 以游戏相同顺序遍历两类铺位，在构建机完成相邻店铺比对。原有商铺与专项建筑继续走原始配置。
2. 商业。商店目录在 `src/commerce/tenants.js` 和 `src/commerce/market-mix.js`。一类商店定义九组招牌、营业时间、陈列类型和五件商品，每店抽三件。新增商品编号写入可购买目录。街边店按两个字符读取类型及品牌，编号零沿用原配置。店名、招牌样式和选品由同一编号取得。渲染与互动见 `src/buildings/building-life.js`、`src/buildings/room-furniture.js` 和 `src/commerce/shop-counter.js`。新增普通商铺支持搜业态、店名和商品。
3. 居民。复用人物库和骨骼，在 `src/roads/street-details.js` 叠加背包、胸牌、围巾、伞、包裹与手机。`src/characters/behavior-mods.js` 按上学、等候接送、通勤、运动、工作、周末、夜间和雨天选择动作。脚本在经过净空检查的步行带内运行。`src/gameplay/street-life.js` 负责亲子、遛狗和购物归来的步频与时段。`src/buildings/city-rooms.js`、`src/buildings/interior-parts.js` 复用会客区和桌面锚点，普通家庭有六类爱好。家庭人数用于场景设定，近景只额外显示一位同住人。
4. 公共空间、建筑细节与停车。`src/roads/street-detail-plan.js` 和 `src/roads/street-detail-art.js` 在原有净空、视距及保护检查后生成设施和公告。广告共用图面，灯光随昼夜和季节调整。`src/landmarks/campus.js`、`src/rendering/ground-finishes.js` 组合树池、养护程度、修补和铺装。`src/buildings/facility-plan.js`、`src/buildings/facility-parts.js` 补充成对房间的镜像布局和设备款式。`src/buildings/facility-annex.js` 调整车库车身朝向与碰撞，并增加充电区与试算机。`src/world/infill.js` 绘制停车线，`src/transit/trip-legs.js` 读取相同的 `parkingRow` 计算导航落点。停车旧数 1,422，改后 1,253，变化来自场地内的间距约束。
5. 公园与动态环境。`src/world/regional-park.js` 在合适的普通园区安排花架、树下棋桌、林间阅读、岸边观鸟、芦苇花境、健身角、沙坑或攀爬架。`src/gameplay/daily-life.js` 驱动季节。街道、树冠、田地和飞行底图用统一材质参数，季节切换只重建含季节部件的可见小块。`src/core/integration.js` 连接季节按钮、活动查询及互动。`src/audio/regional-audio.js` 合成季节、时段、活动和街区声音，沿用音效开关。站厅、室内等继续用原有场景声。

### 打包与复核

打包顺序是生成地图、合并子模块、写入铺位表、合并场景、校验并压缩。独立游戏包仅用现有文件路径，无需部署新资源服务。用下列命令从游戏目录复核，浏览器测试按场次分开执行。

```sh
mkdir -p ../mingzhu-life-31370
python3 build_v3.py
node --no-warnings infill/verify.mjs
node --no-warnings infill/retail-profiles.mjs
for check in life simulation estate facility decor surface street finish cover visual
do
  node --max-old-space-size=4096 --no-warnings "qa-auto/$check-rules.mjs" || exit 1
done
MZ_FLEET_SEED=194 node tests/qa_auto.mjs life-perf,life,city
MZ_FLEET_SEED=194 MZ_NEW_SHOP=1 node tests/qa_auto.mjs life,bay-shop,life-sky
MZ_FLEET_SEED=194 ARCADE=1 MZ_NEW_SHOP=1 node tests/qa_auto.mjs bay-shop,estates mobile
MZ_FLEET_SEED=194 node tests/qa_auto.mjs life,life-sky mobile
MZ_FLEET_SEED=194 node tests/qa_auto.mjs bay-shop,facility-visits,estates
```

- 地图检查涵盖原 508 条专项记录、65 个小区保护范围以及既有地理、飞行和交通数据。42 个静态资源与 3.136.0 逐字节一致。
- 64,116 个铺位中保留原配置 523 个，其他 63,593 个用新组合。100 米内存在同名店的铺位由 36,134 降为 146，全部涉及保留铺位。该数量统计铺位，非同名店对数。
- 浏览器按地图遍历得到 121,069 个带宽度的设施位置，其中 56,324 个通过人物步行带检查。活动棚候选 10,061 个。在本次道路偏移和保护区中心点检查中冲突均为零。这里统计的是全图候选量，不代表同时可见或同时开放。
- 463 处园区中 394 处新增配景，69 处保持原布局。190 排地面停车区包含 142 排直列、35 排斜列和 13 排平行车位。地点名、活动内容与价格为模拟数据。打卡为游戏日内收集，收费与充电为展示。

<a id="v31380"></a>

## 3.138.0 街区辨识度与 P1

**2026 年 12 月 14 日，已上线。** 具体风格、来源限制与扩展约定见[城市规范](../../docs/mingzhu-walk-city-generation.md#31380-街区辨识度与基础部件)。开游戏后用「环境与设置 → 街区风格」查看所在地，或在地图「商铺」里输入风格名，例如「滨湖水岸」「翡翠书院」。[截图与分区统计](../mingzhu-districts-31380/index.html)

| 改动 | 实施位置 | 增加部件时的检查 |
| --- | --- | --- |
| 地域风格 | `src/buildings/precinct-kits.js` 固定影响区与用地候选，`src/world/district-mods.js` 安装地图时重置缓存 | 地名组合仅用于配置的影响区。新风格按表尾追加，保留编号。每种风格登记两个不同的海报标题。 |
| 沿街组合 | `src/buildings/frontage-plan.js` 保存同排中门，`src/buildings/building-life.js`、`src/roads/street-detail-art.js` 共用檐口和安装点，`src/ui/drive-map.js` 显示风格 | 不改变店铺目录，不给共享租户写入位置。换场景、切换营业状态、按风格找商铺时，门牌、颜色和檐口保持一致。 |
| 小区与附属构件 | `src/buildings/estate-kit.js`、`src/landmarks/campus.js`、`src/buildings/decor-styles.js`、`src/buildings/home-kit.js` | 12 套普通院落外观联动树池、地面嵌条、屋顶、门廊、上层格栅、晾晒架和空调外罩。住宅和非住宅的室内搭配表都要包含新增外观编号。 |
| 街道设施与标识 | `src/roads/street-detail-plan.js`、`src/roads/street-detail-art.js`、`src/rendering/street-lighting.js` | 固定站点按风格组合取件柜、门卫、棚架、健身器材和花池。48 款海报按主题共用画布。灯具保持既有杆位与照明范围。 |
| 地面车位和车库 | `src/world/infill.js`、`src/transit/trip-legs.js`、`src/buildings/facility-annex.js` | 原车位排线不变。新颜色、P 标识、序号等只在附近显现。地面车位名称有用途信息。通用 B1 分区和空位灯与停放车辆一致。标价和充电仍为模拟展示。 |
| 公共建筑 | `src/buildings/facility-parts.js`、`src/buildings/room-furniture.js` | 学校展示墙、医院导诊与隔帘、商场射灯、工业管线、办公吸音板、客房吊灯按房间设备区组合。复测过道、交互点、镜像与出入口。 |
| 公园 | `src/world/regional-park.js` | 18 类配景使用放射步道之间的原有空间。用底座边缘和中心的九个采样点对齐地形，坡地也要检查脚下净空。保留主题园与保护范围，不能偏移观光车路线。 |

### 复核方式

在游戏目录运行。截图目录使用相对于游戏目录的独立路径。先运行规则检查输出 `districts.json`，再使用同一份地图和安装包运行浏览器测试。

```sh
export MZ_REPORT=../mingzhu-districts-31380 MZ_FLEET_SEED=194
mkdir -p "$MZ_REPORT"
python3 build_v3.py
node infill/verify.mjs
node infill/retail-profiles.mjs
for name in district life estate facility simulation decor surface street visual finish cover
do
  node --max-old-space-size=4096 "qa-auto/$name-rules.mjs" || exit 1
done
MZ_WAIT_PLAN=1 MZ_UI_ONLY=1 node tests/qa_auto.mjs identity
node tests/qa_auto.mjs facility-visits,estates
MZ_NEW_SHOP=1 node tests/qa_auto.mjs life-perf,city,bay-shop
MZ_WAIT_PLAN=1 ARCADE=1 MZ_NEW_SHOP=1 node tests/qa_auto.mjs identity,bay-shop,estates mobile
MZ_VIEWS=arcade-0,arcade-2,shop-4,arcade-5,arcade-6,arcade-7,arcade-8,shop-9,arcade-1,arcade-3,arcade-20,arcade-21,arcade-22,arcade-23 node tests/qa_auto.mjs identity
MZ_VIEWS=board,advert,stop,rack,guard,bed,fitness,locker,arcade-2@20,arcade-3@9,arcade-3@20,shop-4@20,shop-9@12 node tests/qa_auto.mjs identity
MZ_VIEWS=音乐花台,月洞花墙,露天书架,风帆凉亭,星图广场,林间吊椅,音乐花台@3,lot,home-0,home-2,home-4,advert@4,advert@9,board@8,guard@9,stop@6,rack@10,fitness@7 node tests/qa_auto.mjs identity
```

### 本地检查记录

- 24 种街区风格均有实际可搜索的商铺。64,116 个沿街铺位保留 523 个，63,593 个普通铺位参与，40,902 对同排相邻普通铺位的风格差异为 0。14 种檐口和 18 类街边设施做了 4,752 次参数测试。两次独立场景遍历分别记录 121,069 和 121,081 个有占地宽度的街头设施点。第二次 165 个保留，120,916 个参与街区组合。运行时计数有小幅浮动，复核时按当前点位逐处检查净空。
- 74,641 个入口中，调用通用外观分配的有 71,860 个，含 55,671 个住宅入口。住宅可选 18 种户型及 12 套装修。普通院落覆盖 7,472 条道路与 40,634 个种植点。六类设施覆盖 11,339 个入口。户型和普通房间通行样例 360 组，公共场所通行样例 248 组。
- 地面停车排 190 排，其中 158 排增加识别标线，共 1,253 个可索引车位。公园 463 处，使用配景 394 处。逐处复核 5 × 5 个地面高度，38 处的底座抬升超过 12 厘米。实际覆盖量来自地图与游戏逻辑遍历，同时加载量由镜头附近的运行场景决定。
- ZIP 包 16,698,373 字节、256 项，较 3.137.0 增加 10,589 字节。42 个静态资源哈希一致。完整性与差异列表在[本地包校验](../mingzhu-districts-31380/package.json)。
- Chromium 桌面键鼠和模拟触屏验证了街区风格入口、按风格找店、路线预览、传送、购物与两处住宅。桌面另测六类设施、街头摊位与长椅。未实跑全部线路或使用手机真机。[验收记录](../mingzhu-districts-31380/验收记录.md)含三处渲染开销对比。

### 3.138.0 发布记录

2026 年 12 月 14 日 13 时 51 分，[工具 295](https://cloud.vs2010wy.top/shares?type=tool&selected=295) 已由 3.136.0 更新到 3.138.0，包含 3.137.0 的街区生活与四季。市场公开范围、工具身份、入口和权限不变，原版本清单可读取。

- [本次源码提交](https://github.com/yunwan1x/bookstark/commit/021e571bf9771e4daf92a8c5d5494ae9b4e8b9aa)包括基础版本、构建输入和街区实现。从 Git 导出构建文件、电视与收音机工具独立打包。包内 256 个文件与发布包逐字节相同。街区风格和生活规则检查通过，桌面浏览器可按风格预览路线并传送到店。
- 市场版本编号为 `5a243428a35055246eee2fdc42d9e5edbe073199f7b20c7eaac840d6d0a87cd2`。发布 ZIP 的 SHA-256 为 `441a4a1929261b93a3425a582e8f4198da9d0f119d849499d20151c0c0096f38`。线上逐个下载全部 256 个资源，共 34,907,231 字节，逐个 SHA-256 与发布包相符。
- 在 Chromium 内从市场读取公开版本，使用沙箱框架加载。按「翡翠书院」搜索，选中石门路的如初家纺，预览自驾 2.37 公里、下车后直线 13 米的路线。随后测试传送到店和 F 进店。按需读取的 241 个包内资源均有响应，未记录游戏脚本错误。未实跑整条路线。手机测试使用本地模拟触屏。
