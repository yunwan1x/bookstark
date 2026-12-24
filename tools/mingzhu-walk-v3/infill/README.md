# 明珠散步 3.103.0 地图增量

常规打包只需在游戏目录执行 `python3 build_v3.py`。地面数据来自 ground.json、routes.json、transport.json，飞行时从 assets/hefei-air.bin 单独加载 flight.bin。原场景使用的建筑、道路和手工模型优先保留。桥面可达性和新增车道路由分别由 access 与 detached 控制。路网统计按线段累加，平行车道、轨道和辅路会分开计算。

## 复核与更新

执行以下历史流程前，按[保护名录](../../../docs/mingzhu-walk-protected-sites.md)和[专项地图索引](../../../docs/mingzhu-walk-site-index.md)核对当前版本。排除已确认建筑和小区的完整范围，保留单独比对照片的地点。旧包中没有的后续精修也需要保留，新增道路在外侧接原有入口。

使用 3.102.0 的旧包作为基准，避免重复补图。工作数据默认存放在 /tmp/mz3103。坐标统一为 EPSG 32650，东向减去 521002.63，北向从 3516162.91 中扣除。输入来自安徽 OSM 快照、合肥 CMAB 子集和现有 Sentinel-2 影像，具体署名和数据链接见发布包 THIRD-PARTY-LICENSES.txt。安徽 PBF 的 MD5 为 0d8fa8ab6d26f96a079ed3e870c15676。

1. 在游戏目录执行 `node infill/verify.mjs --baseline`，再用 `BASELINE=3.102.0 node tests/qa_auto.mjs baselineCity` 导出原场景保护范围。保留原压缩包。
2. 用 Python 3.12 安装 numpy、scipy、shapely 2.2、osmium、pyproj、pyshp 和 rasterio。将 anhui.osm.pbf、anhui/processed_hefei20220919_all.shp 及配套文件、裁剪至 3000 × 3000 像素的 mz3101-sentinel.tif 放入工作数据目录。
3. 依次执行 `python infill/extract.py houses ways`、`python infill/compile.py`、`python infill/transport.py`、`node infill/routes.mjs`、`python infill/audit.py`。conflicts.json 记录本版实测中与旧场景冲突的路径编号和坐标。若变更路网数据、处理顺序或场景，需清空旧编号映射，先构建一次，使用 infill 检查的 obstacles 重新筛查，再重跑编译与测试。
4. 打包后执行 `node infill/verify.mjs`。检查旧要素和新增图层与打包前逐条一致。用 `node tests/qa_auto.mjs infill,roads,altitude,flyover,closure` 检查浏览器，追加 mobile 参数模拟触屏。地图对照页由 `python3 infill/report.py` 生成，原有轮廓来自 qa-map-gaps/audit.html。更新数据后应同步刷新说明中的数量。

卫星影像分辨率为每像素 10 米。楼高、楼宇用途、桥高、桥墩位置、路名牌位置、水道宽度和交通运行均有估计成分。自动几何检查关注轮廓与中心线，无法保证每条车道边缘、每个出入口或每条虚拟路线与实景吻合。

## 3.115.0 全区重算

在游戏根目录执行 `GIS_DIR=/tmp/mz3115/gis GEO_PYTHON=/tmp/mz3103/venv/bin/python bash infill/rebuild.sh`，路径可替换为本地数据目录及安装上述依赖的 Python。需要上文的原始 GIS 和 base.json、3.102.0 及 3.114.1 基准包、已有楼门及院路数据、本目录上级的 `base/assets/site-map.json` 专项底图。该命令会重写生成文件和本地构建包。普通改程序只需 `python3 build_v3.py`。

3.102.0 用于几何去重，3.114.1 用于比较专项轮廓、小区数据、原门址与华地润园院路。当前基准检查只适合本批地图。以后调整实际门址或扩区，需要先审查差异并单独更新基准。

## 3.116.0 路牌与收费站

先用同一地理输入生成 ways.json，再执行 `GIS_DIR=/tmp/mz3115/gis /tmp/mz3103/venv/bin/python infill/guide-data.py`。该步骤已接入 rebuild.sh。单独改外观时可直接复用仓库里的 guide-data.json。每次新站点都需要核验收费点、方向、附近匝道的连通性及站棚净空。游戏测试流程和参照样本见[街区说明](../DISTRICT-GENERATION.md)。

## 3.117.0 地表覆盖与区域植被

生成使用与游戏空中底图相同的投影原点和 30 公里正方形范围，包含未开放驾驶的远景。输出 22,500 个 200 米网格，各含 400 个 10 米像元。输入下载到 COVER_DIR，默认 /tmp/mz3115/cover。原始栅格不进入游戏包。

| 本地文件 | 数据源和作用 |
|---|---|
| wc.tif | [ESA WorldCover 2021 v200 N30E117](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N30E117_Map.tif) 历史树木、草地、耕地、水面和建设用地。Zanaga 等，[DOI](https://doi.org/10.5281/zenodo.7254221)，CC BY 4.0 |
| dem.tif | [Copernicus GLO-30 N31E117](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N31_00_E117_00_DEM/Copernicus_DSM_COG_10_N31_00_E117_00_DEM.tif)，[数据说明和署名](https://registry.opendata.aws/copernicus-dem/)。地表高差会受楼顶、树冠影响 |
| item.json | [2025-10-09 Sentinel-2 L2A 场景记录](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_50SNA_20251009_0_L2A)，同日同瓦片 B04、B08、SCL 按记录的 red、nir、scl 资产地址保存为 B04.tif、B08.tif、SCL.tif。当前场景已应用偏移，不重复扣除 |
| mz3101-sentinel.tif | 前述 GIS_DIR 内的 10 米真彩底图。浏览器使用现有 src/assets/hefei-sentinel.webp |

### 从数据生成到游戏运行

常规打包可直接复用 `infill/cover.bin`。变更路网、地表或保护范围时，按前述全区重算流程运行 `infill/rebuild.sh`。先备好上表输入和既有底图。只重新生成地表时，从游戏根目录使用已安装地理处理依赖的 Python，并先打包当前地图用于导出实际道路。

```sh
export GIS_DIR=/tmp/mz3115/gis COVER_DIR=/tmp/mz3115/cover
geo=/tmp/mz3103/venv/bin/python
"$geo" infill/zones.py
node tests/qa_auto.mjs cover-roads
"$geo" infill/cover.py
python3 build_v3.py
node infill/verify.mjs
node qa-auto/cover-rules.mjs
node tests/qa_auto.mjs cover,cover-flight
node tests/qa_auto.mjs cover,cover-flight mobile
python3 infill/cover-report.py
node qa-cover/test.mjs
```

1. 将分类、波段、地表高程对准 EPSG 32650 的同一 10 米网格。原点为游戏坐标（−14002.63，−18837.09），向东、向南递增。历史覆盖取最近邻，红光和近红外计算 [NDVI](https://custom-scripts.sentinel-hub.com/custom-scripts/sentinel-2/ndvi/)。SCL 植被像元且 NDVI ≥ 0.42 才参与新增。没有近期证据的地块沿用原景，收割期的田块可能漏掉。
2. 扣除底图道路、室外实测实体、508 条专项用地、已确认小区、内部道路、收费区、轨道、水体及飞行远景路网和楼宇。`qa-cover/roads.json` 补充游戏运行时新增或改变走向的道路。按 OSM 地类消解冲突，公园和草甸不沿用历史农田。缺少相邻支持的小块降为低矮地被。
3. 通过筛选后，按地类内部的 NDVI 四分位数分四档。本批林地的切分值为 0.640、0.710、0.758，耕地为 0.555、0.639、0.711，草地为 0.534、0.607、0.675。植被指数仅表征当期长势。行向按连通耕地的植被纹理估算，至少 30 个像元且方向一致性超过 0.33 时采用。10,267 个连通片中 1,510 个达到条件，其余用固定种子选择方向。同一片跨格共用方向。程序田垄间距 0.8 米，作物与农田分隔纹理为示意。
4. 以 gzip 封装 `MZC2`。24 字节头部为标记、边长、步长及双精度原点。900 万个字节低四位分别表示保留原景 0、林地 1 至 4、农田 5 至 8、草地 9 至 12。高四位在林地中表示植被组合，在农田中表示方向编号。末尾 22,500 字节为 200 米格内平滑高程第 95 与第 5 百分位之差。地表高程含树冠和建筑，本版用来帮助判断林地类型，原有山体与道路高程保持不变。
5. 游戏读取 `assets/hefei-cover.bin`。在 `src/world/land-cover.js` 中按 100 米块加载树木与地表，按 20 米块加载近景草丛和作物，离开后释放实例。用地图像元编号和树木序号确定位置，不依赖访问顺序。街道图以 20 米分辨率合并相邻像元，低空飞行借用地面场景，高空与机载图在原卫星底图上混合相同分类。离线对照图 `qa-cover/hefei-cover.html` 核对同一数据，图中点位示意不参与运行。
6. 校验 `qa-cover/bake.json` 的地类与分区统计、游戏包内字节一致性、跨块田垄连续性和道路退让。浏览器测试检查实际实例、重访位置、飞机低空与高空切换。地面面积按像元中心落在 `infill/extent.py` 的地面范围计算，包含受保护的既有区域。新增地表面积只计非零分类。

### 合肥树种的依据和模拟边界

- [合肥市林业和园林规划](https://www.hfyaohai.gov.cn/group1/M00/28/8F/wKgEHmEcvUaAcBwaAEGgeC3bjG0055.pdf#page=33)列出的基调树种为香樟、广玉兰、悬铃木、黄山栾树，城市绿地组合另含银杏。既有行道树继续按道路配置选种。
- 丘陵林参考[大蜀山及紫蓬山植被调查](https://cnki.istiz.org.cn/kcms/detail/detail.aspx?dbcode=CDFD&dbname=CDFD2021&filename=1016004788.nh)和[大蜀山林木资料](https://news.yuanlin.com/detail/201115/75385.htm)，选用麻栎、马尾松、枫香、乌桕。平地林混用麻栎、香樟、杨树、乌桕和枫香。
- 近水林参考[国家林草局记录的董铺水库水杉林](https://www.forestry.gov.cn/main/6227/20221014/152225227977310.html)和[合肥滨湖国家森林公园群落调查](https://www.ahnxtb.cn/CN/10.16377/j.cnki.issn1007-7731.2025.03.016)，从水杉、杨树、垂柳和枫杨中选取。

地类判断优先识别距水面约 50 米内的林地。非公园地块若局部高差至少 11 米、历史建设用地占比不超过 15%、历史树木覆盖至少 28%，使用丘陵组合。公园或周边建设用地较多的普通绿地用城市组合，其余为平地混交。阈值、组内权重、密度、株高和姿态属于游戏参数。13 种树使用已有枝叶、树皮和树冠组件组合，不能据此推断实地树种清单、每棵树的位置或当前季节。

运行桌面版 `node tests/qa_auto.mjs cover,cover-flight` 后，执行 `python3 infill/cover-shots.py`。打开 `qa-cover/compare.html` 拖动分界线，比较同一镜头开关地表层的游戏截图，也可切到水岸、丘陵、城市和低空样本。

## 3.118.0 街道环境与运行模拟

在生成 `cover.bin` 和地表统计后运行 `GIS_DIR=/tmp/mz3115/gis COVER_DIR=/tmp/mz3115/cover /tmp/mz3103/venv/bin/python infill/street_context.py`。此步骤已接入 `rebuild.sh`。脚本读取相同版本的 `study.npz`、区域底图、社区和专项场地，输出 `infill/street-context.json`。游戏构建会将其合入区域包的 `infill.districts.context`，无需在首进时请求影像或地图服务。

- **环境网格**与地表层同原点、同方向，200 米一格。每格把建成区占比、植被占比、局部地表起伏和已识别农田分别压到 3 位。建成区使用 WorldCover 分类，植被使用已配准的 Sentinel-2 统计，清晰像素不足 55% 时回退到地类。起伏来自同一份地表高程数据，只用于控制街景密度。车道坡度由游戏地面、桥面的两端高差计算。
- **保护范围**按 10 米格保守栅格化，保存命中的水平区间。场地、小区、起降区域和既有地点周围留空。运行时在街段采样之后继续检查建筑门口、树木、标志视线、车道、步行通道和人物的活动空间。
- **用地补充**可用环境变量 `CITY_SURVEY_JSON` 指向已获授权、已配准的本地资料。数据包含 `frame` 为 `hefei-game-metres`、`redistribution` 为 `aggregate` 和 `points` 数组。每个点含 `x`、`z`、`zone`、`confidence`。同格同类至少两个点、置信度至少 0.8 且在保护区外才作为混合用地的补充。仅输出格号和用途。本次未输入高德或其他外部地点表。
- **稳定性**采用街段编号、起点、采样序号、朝向和用途作为组合依据。更换道路几何后须重扫街道。不得把模拟的摊位、客流、班次和拥堵写回来源底图。

地图替换后执行 `node infill/verify.mjs` 校验打包数据，`node qa-auto/simulation-rules.mjs` 校验用地和导航规则，`node tests/qa_auto.mjs city` 扫描实际路网，`node tests/qa_auto.mjs zone-mods` 抽查各类用地的加载、隐藏、恢复和碰撞。以上测试需要已构建对应版本游戏包。

## 3.119.0 铁路、港航和公园

地理数据的常规入口仍为 `infill/rebuild.sh`。脚本会在交通图之后读取安徽 OSM 快照，生成站场、河道、泊位、岛屿和公园原始记录，再在地表生成后判断净空和重叠。单独更新这部分时，先备好与本版道路、轨道、楼体、地表一致的输入。在游戏根目录执行以下命令。

```sh
export GIS_DIR=/tmp/mz3115/gis
geo=/tmp/mz3103/venv/bin/python
"$geo" infill/hub_map.py
"$geo" infill/hubs.py
"$geo" infill/verify-hubs.py
python3 build_v3.py
node infill/verify.mjs
node qa-auto/runway-rules.mjs
node qa-auto/flight-physics.mjs
node qa-auto/transport-forms.mjs
node tests/qa_auto.mjs hub-fleet,hub-places
node tests/qa_auto.mjs air-hub,flyover,rail-hub,port-hub,park-hub
node tests/qa_auto.mjs air-hub,flyover,rail-hub,port-hub,park-hub mobile
```

`hub_map.py` 生成的 `$GIS_DIR/hubs.json` 只用于离线处理。已有同一快照的缓存可以跳过第一步。后一步还依赖 `$GIS_DIR/district.json`、`infill/ground.json`、`infill/transport.json` 和 `infill/cover.bin`。日常打包直接使用 `infill/regional.json`，无需在玩家端载入 PBF 或联网找图。链路按有向序号引用轨道，轨道表排序改变后必须重新生成。水域保留多边形内孔，检验使用简化后实际打包的岸线。运行时新增的三维细节、合肥南站专用地图和骆岗机场布局见[枢纽与交通工具说明](../REGIONAL-HUBS.md)。

### 深圳路省儿童医院：主体补缺（外部模拟）

已载入的 `flight.bin` 只含该院地块内三座匿名辅助轮廓（3769–3771），原有三座游戏楼宇及其门口、F 交互、seed 和道路不作更改。新增两段合围的主体外壳只在三个原轮廓均完整匹配时启用；不插入原楼宇/入口表，不提供新进入、楼层、屋顶或就诊功能。轮廓及材质为独立 3D 拟合，不是测绘或医院真实通行指导。

- 地块：[OSM way 843208014](https://www.openstreetmap.org/way/843208014)（ODbL）；沿用本项目 EPSG 32650 局部米制坐标与已有、带署名的 10 米 Sentinel-2 平面底图（`src/assets/hefei-sentinel.webp`）。底图只用于主楼位置与大体轮廓拟合，不据此声称米级精度。保守拟合两壳均在地块内，距最近旧道路中心线 14.8 米、原 4.6 米道路边缘 12.5 米；不生成新道路、外部雨棚或未建证据的远塔，不覆写原地面。
- 外观依据：[人民日报海外版 2023-07-05 原照片](https://paper.people.com.cn/rmrbhwb/images/2023-07/05/03/rmrbhwb2023070503p29_b.jpg)、[中建八局一公司 2023-07-06 实际项目报道](https://www.cscec81.com/199/8239.html) 的[航拍照片](https://www.cscec81.com/images/2023/07/20230706091624825.jpg)、[《中装》2026-11-17 同址设计实践](https://www.thepaper.cn/newsDetail_forward_34358962) 的[建筑外观照片](https://imgpai.thepaper.cn/pph/newpai/image/20261029/bbe72506-7b26-4f0d-8a52-1a8cc8fb9769.jpg)（摄影苏圣亮、时浩）。上述照片只供观察参考，未复制入产品；识别连续怀抱式高层蓝玻璃及银白折面低裙房，避免把照片中的晚间照明当作墙体本色。
- 公开[人民日报 2022-01-11 施工报道](https://ah.people.com.cn/n2/2022/0111/c358325-35090788.html)提到地上 13 层。游戏设为 13 道可见窗带、46 米高主体和 16.5 米低裙，两者均为合理的外观高度估算。低裙折面向内凹陷，无凸出候选轮廓的实体；共享弧边处只画外部可见部分，避免重合墙面。街景、航空外形、碰撞及地图共用该组轮廓，玻璃和金属沿用现有材质系统。
- 旧版普通界面实拍只验证原 3 号楼的 F 提示及原南院路的真实落脚和邻近开放地面；南路选点吸附至同一原院路、距计划点约 60 米，不能据旧图宣称新主体全范围经过现场步行或实测。待新包独立复核。
