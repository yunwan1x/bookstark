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

## 四季寻访

打开「街区手记 → 四季寻访」，选择明珠花市、南艳湖寻鹭或庐州灯市。开始会应用推荐的游戏季节和时段，之后可以在环境菜单调整。按导航依序到站；到终点按 P 开拍照模式，再按 Enter 拍照，印章和照片会写入本机手记。中途可结束路线，普通步行线和馆藏印章不受影响。

## 低配置电脑

打开游戏菜单，点「省资源 · 关」即可开启。省资源档只降低 3D 画布分辨率，不改变 HUD 大小；它关闭实时阴影，减少远处街景预构建，并降低复杂水面反射的刷新频率。设置会保存在当前浏览器。再次点击可退回流畅档，切换高画质也会退出省资源档。

「菜单 → 渲染状态」显示实际的渲染分辨率。1280 × 720 的画布在省资源档以 768 × 432 渲染；与原本同分辨率的渲染相比，像素量为 36%。这是渲染工作量指标，不是 FPS 或总内存测试结果。

回归测试：`node --test qa-auto/render-economy.mjs`。

## 构建输入

- `src/` 包含运行逻辑、界面、着色器和游戏素材。`infill/` 包含地理输入、生成规则、路网和增量地图。重新加工原始地理资料时参见[地图流程](infill/README.md)。
- `base` 提供游戏初始基线。`dist/assets` 保存模型优化的输入，`prebuilt/` 保存默认构建使用的五个精简模型、解码器和署名。`pack_tv.py` 引入 [电视直播](../live-tv) 和 [收音机](../radio) 工具。
- `qa-auto/building-survey.json` 是打包楼门所需的数据。其他测试脚本用到的旧版 ZIP、外部地理资料、现场截图等由本地工作区保存。历史文档中的 `artifacts/` 路径指向原工作区。
- 如同时维护原工作区，提交前同步 `artifacts/mingzhu-walk-v3` 中修改的源文件和数据到本目录。不要覆盖测试依赖路径、文档相对链接或把历史压缩包、个人参考照片加入仓库。

## 验证地图与街区

推荐在 Linux 安装 unzip 和 Playwright Chromium。测试会先从 ZIP 解压到临时目录并启动本地服务。测试用的定位接口只在该服务的响应中插入。

```sh
npm install --no-save --no-package-lock playwright@1.58.2
npx playwright install chromium
export MZ_REPORT=../mingzhu-districts-31380 MZ_FLEET_SEED=194
mkdir -p "$MZ_REPORT"
node --no-warnings qa-auto/district-rules.mjs
MZ_WAIT_PLAN=1 MZ_UI_ONLY=1 node qa_auto.mjs identity
MZ_WAIT_PLAN=1 ARCADE=1 MZ_NEW_SHOP=1 node qa_auto.mjs identity,bay-shop,estates mobile
```
