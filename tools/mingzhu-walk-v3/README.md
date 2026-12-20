# 明珠漫步 · 合肥开放街区

[游戏市场入口](https://cloud.vs2010wy.top/shares?type=tool&selected=295) · [城市生成规范](../../docs/mingzhu-walk-city-generation.md) · [专项保护名录](../../docs/mingzhu-walk-protected-sites.md) · [地图索引](../../docs/mingzhu-walk-site-index.md) · [模块与验收说明](CITY-GENERATION-PLAN.md)

从 BookStark 仓库根目录进入本目录。开发时使用 Python 3、Node.js 和 Bun。以下命令可使用随仓库提供的地图、模型和测绘结果构建游戏，无需下载历史发布包或重新采集地图。

```sh
cd tools/mingzhu-walk-v3
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install numpy scipy Pillow
python3 build_v3.py
node --no-warnings qa-auto/district-rules.mjs
node --no-warnings qa-auto/life-rules.mjs
```

构建生成 `release/` 和 `bookstark-mingzhu-walk-<版本>.zip`。工具市场使用 ZIP 安装，工具号为 295。版本与更新说明在 `build_v3.py` 维护。3.138.0 使用 Node.js 25、Bun 1.3.14、Python 3.8、NumPy 1.24.4、SciPy 1.10.1 和 Pillow 9.5.0 验证。不同版本的压缩器、编码器可能产生不同的字节。

## 经开街景样板：明珠广场站到正大广场

从明珠广场站 D1 沿繁华大道向西、穿过欧风东街到正大广场一号门。繁华大道和莲花路采用较密的双向地面车流，支路保留较稀疏的来车。新增车辆使用游戏现有道路方向、跟车和路口灯控；不在下穿隧道、高架或商场铺地上增加车流。近处复用原有车模，较远处按同一辆车的位置、颜色和灯态实例化显示。视野外补车，切进室内停画街景。人行道和店前增加分散客流，地铁口、商业前场有小动物。数量、行为和路线是游戏模拟，不代表实地调查的交通流量或动物活动。

局部规则：`node --test qa-auto/jingkai-fleet-rules.mjs qa-auto/footfall-pilot-rules.mjs qa-auto/jingkai-sidewalk-animals.mjs`。试点限本段，不改变其他片区的默认车流数量。

## 明珠广场站到华地润园

「街区手记 → 步行线 → 出地铁走到华地润园」依序指向现有的 D1 导览、繁华大道 × 莲花路现有过街的等候区、北海路华地润园南门。这不是新增斑马线：中途点只能从已有地面过街选位，须通过离开车道、净空与坡度检查。找不到合适点时不显示新路线，以免把玩家引到车道上。

补充地铁出口的铺装接缝和站牌、过街等候区的提示砖，以及南门通行区的铺装、雨水篦和社区阅读空间导览。构件和标牌是原创的游戏复原，不代表官方无障碍验收或默墨书房的真实入口与楼层。[合肥市图书馆资料（第 68 项）](https://www.hflib.org.cn/uploadfiles/2025/07/20250715094739076.pdf#page=7)仅用于核实书房与润园片区关联。

## 合肥街边设施

沿用合肥现有道路、地形、建筑和用地分类，在可用的街边候选位安放实物感更强的分类箱、配电箱、菜摊周转筐和非机动车停车标识。普通地点按街区类型和稳定种子组合，不覆盖有保护标记的原场景。新增服务站用虚构的「庐州路边服务站」标牌，布局从现有地面道路选位，不代表现实加油站的地址。可以在地点搜索输入「路边服务站」直达；站点是可见的场景设施，不扣油费、不模拟加油经营。

发布版默认全图按近处街格加载；`?streetscape=sample` 只做明珠片区样板。自制标牌绘制到共享的小图集，不增加资源文件。道路服务站的车道、立柱、泵岛和站房各自处理，让出两端出入口，不把整个院子当作碰撞墙。

校验：`node --test qa-auto/hefei-streetscape-rules.mjs`。构建后，安装同版 Playwright Chromium，运行 `node tests/qa_hefei_streets.mjs release qa-hefei sample`，再运行 `node tests/qa_hefei_streets.mjs release qa-hefei all` 检查全图统计。

## 四季寻访

打开「街区手记 → 四季寻访」，选择明珠花市、南艳湖寻鹭或庐州灯市。开始会应用推荐的游戏季节和时段，之后可以在环境菜单调整。按导航依序到站；到终点按 P 开拍照模式，再按 Enter 拍照，印章和照片会写入本机手记。中途可结束路线，普通步行线和馆藏印章不受影响。

## 低配置电脑

打开游戏菜单，点「省资源 · 关」即可开启。省资源档只降低 3D 画布分辨率，不改变 HUD 大小；它关闭实时阴影，减少远处街景预构建，并降低复杂水面反射的刷新频率。设置会保存在当前浏览器。再次点击可退回流畅档，切换高画质也会退出省资源档。

「菜单 → 渲染状态」显示实际的渲染分辨率。1280 × 720 的画布在省资源档以 768 × 432 渲染；与原本同分辨率的渲染相比，像素量为 36%。这是渲染工作量指标，不是 FPS 或总内存测试结果。

回归测试：`node --test qa-auto/render-economy.mjs`。

## 源码入口

- 游戏的旧引擎保留在 `base/engine.js`。主入口 `src/core/game.js.in` 保留原引擎作用域，通过 `/* @include 文件名 */` 引入片段。主循环在 `src/core/frame.js`，世界初始化在 `src/core/integration.js`，地点到达在 `src/world/arrival.js`，正大商场与扶梯在 `src/landmarks/zhengda-mall.js`。
- 新功能优先写独立 ES 模块，通过相对路径导入。构建时 `scripts/sources.py` 将模块映射到安装包顶层，模块文件名须全局唯一。资源 URL 按发布目录解析。只有需要共享旧引擎局部变量的代码才使用入口片段。
- 玩法入口为 `src/gameplay/gameplay.js.in`，页面入口为 `src/ui/index.html.in`。修改已有片段可以增量预览，修改模板、目录或构建脚本后须重新准备预览。
- `scripts/` 管理地图和打包，`tests/` 存放浏览器场景和打包检查，`qa-auto/` 存放规则检查、测绘输入和自动驾驶探针。命令均从工具目录调用。仓库构建依赖同级 `live-tv/web/` 和 `radio/web/`，请保留这两个目录。
- 标准构建使用随仓库提供的地图。手动重建旧城地图时，另需安装 Shapely，地图源文件与测绘资料的准备步骤见 [infill/README.md](infill/README.md)。
- 运行 `python3 -m unittest discover -s tests` 检查源码与发布路径，构建后运行 `python3 tests/qa-package.py bookstark-mingzhu-walk-3.138.176.zip` 验证安装包，版本号以本次输出为准。

## 构建输入

- `src/` 包含运行逻辑、界面、着色器和游戏素材。`infill/` 包含地理输入、生成规则、路网和增量地图。重新加工原始地理资料时参见[地图流程](infill/README.md)。
- `base/` 保存构建所需的引擎、清单模板、地图底表和第三方授权。`assets/models` 保存模型优化的输入，`prebuilt/` 保存默认构建使用的五个精简模型、解码器和署名。`scripts/pack_tv.py` 引入 [电视直播](../live-tv) 和 [收音机](../radio) 工具。
- `qa-auto/building-survey.json` 是打包楼门所需的数据。其他测试脚本用到的旧版 ZIP、外部地理资料、现场截图等由本地工作区保存。历史文档中的 `artifacts/` 路径指向原工作区。
- 如同时维护原工作区，提交前同步 `artifacts/mingzhu-walk-v3` 中修改的源文件和数据到本目录。不要覆盖测试依赖路径、文档相对链接或把历史压缩包、个人参考照片加入仓库。

## 验证地图与街区

完整构建后可运行下方的常规检查。地类检查、路网检查等脚本从工具目录读取构建结果。

```sh
node --test $(find qa-auto -name '*-rules.mjs' ! -name 'lane-rules.mjs')
```

`qa-auto/lane-rules.mjs` 专门核对 3.127.0 车道更新，要求地图底表与 3.126.0 逐字节相同。3.138.176 的底表已有后续变更。复验这次历史车道更新时，在单独的工作目录准备 3.102.0、3.126.0 和 3.127.0 三个原始 ZIP，保留 `bookstark-mingzhu-walk-<版本>.zip` 文件名。将 3.127.0 的 `tool.json` 解压到该目录的 `release/`，将 `infill/` 链接到源码中的同名目录，在该工作目录运行 `node /path/to/mingzhu-walk-v3/qa-auto/lane-rules.mjs`。旧 ZIP 无需提交。

地类检查优先读取新烘焙的 `qa-cover/bake.json`，干净副本使用 `tests/fixtures/cover-bake.json` 中的统计。

推荐在 Linux 安装 unzip 和 Playwright Chromium。测试会先从 ZIP 解压到临时目录并启动本地服务。测试用的定位接口只在该服务的响应中插入。

```sh
npm install --no-save --no-package-lock playwright@1.58.2
npx playwright install chromium
export MZ_REPORT=../mingzhu-districts-31380 MZ_FLEET_SEED=194
mkdir -p "$MZ_REPORT"
node --no-warnings qa-auto/district-rules.mjs
MZ_WAIT_PLAN=1 MZ_UI_ONLY=1 node tests/qa_auto.mjs identity
MZ_WAIT_PLAN=1 ARCADE=1 MZ_NEW_SHOP=1 node tests/qa_auto.mjs identity,bay-shop,estates mobile
```

## 本地开发预览（不打 ZIP）

在本目录运行，依赖与正式构建相同（Python、Node、Bun 及现有游戏资源）：

```sh
python3 build_v3.py --no-zip
python3 preview_v3.py --port 8008
```

打开 `http://127.0.0.1:8008/`。保存已有场景脚本或界面样式后刷新，预览只重编受影响部分；同规格的已有 WebP 也可热更新。第一次仍要准备游戏世界。地图、资源结构或构建规则变更时停止预览，重跑 `--no-zip` 再开服务。不要同时构建和预览同一目录；`.preview-v3/` 是本地缓存，不发布。正式发布仍用 `python3 build_v3.py`，保留 ZIP 完整性和实机验收。
