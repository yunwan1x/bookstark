# 驾驶技巧课堂

在同一条时间轴上看讲解、找镜中参照物、切俯视和环绕，再比较三条路线。方向盘、车轮、踏板、挡位和反射画面共用运动记录。按需求省略驾驶员和手部模型。

| 课程 | 时长 | 练习 |
| --- | --- | --- |
| 地下车库右侧倒车入库 | 38 秒 | 在右镜找白线内角，比较起打早晚与左前角外摆 |
| 双柱窄位 | 30 秒 | 找柱脚黄条，比较基准、不修正与修过头，分别看左右外镜和车身净距 |

## 本地运行

使用 Node.js 22 及以上版本，在本目录执行以下命令。

```sh
npm ci
npm test
npm run build
npm run play
```

打开[本地课堂](http://127.0.0.1:4196/dist/)，从左上角切课。空格播放或暂停，左右键逐帧，Shift 配合左右键跨五秒。模型、纹理、成片与混音均在 `assets/`，安装依赖后可离线构建。实时三维需要 WebGL 2，无法使用时提供俯视和镜面示意。

装有 Python 3 时运行 `npm run package` 可同时生成 BookStark ZIP 与独立 HTML，写入仓库下的 `artifacts/driving-classroom/downloads/`。该命令只在本地生成文件。

## 内容边界

第一课在源帧 159 至 602 使用 1920 × 1080、30 fps 的 Cycles 镜头，共 14.8 秒。其余时段、第二课和自由观察采用 Three.js。调整眼点、镜片或路径后，浏览器按当前参数重算。间隙来自教学模型，实车要结合车型、坐姿和现场判断，倒车前确认车后和周边安全。

查看[车型几何](docs/vehicle.md)、[参考依据](docs/references.md)和[素材与署名](docs/ATTRIBUTION.md)。[任务书](TASK.md)列出后续课题和验收范围。本版提供上表两课。

## 工程结构

- `src/model/` 负责运动学、镜面光学、障碍净距与事件同步。
- `src/courses/` 定义动作、场景、镜头、字幕、对照分支与观察目标。
- `src/scene/` 负责车辆与车库、实时镜面、材质、避障相机和示意图。
- `src/ui/` 负责交互、答题、字幕、辅助标记、回放与故障恢复。
- `scripts/` 负责制作、导出、校验和打包。默认构建会核验 `assets/lessons.json` 的摘要。可用 `CLASSROOM_LIVE_ONLY=1 npm run build` 测试纯实时路径。
- `tests/` 包含 Node 单元测试、浏览器实操和三角网格复核。浏览器测试可用 `CHROMIUM_PATH` 指定本地 Chromium。

Blender 制作脚本另需制作目录 `artifacts/driving-classroom/{production,sources}` 和对应软件。原始音色、录音中间文件、渲染帧和审查截图不随源码分发。更新原片时，以 `CLASSROOM_PREVIEW` 指定已校验的剪辑执行构建，复验通过后用相同变量运行 `node scripts/runtime.mjs --retain` 更新打包素材。
