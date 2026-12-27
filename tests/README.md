# 测试目录

运行 `bash tests/build_limits_test.sh` 可检查不同核数和内存下的 50% 限额、Go 并发、swap 设置和校验失败时的退出行为。测试使用模拟命令，无需 Docker。

## 分层

- `ui/`：Go 编写的模板、样式、交互约束测试。测试入口自动定位仓库根目录，原有模板和静态资源引用保持不变。
- `browser/`：JavaScript 单元测试与 Playwright 浏览器回归。`repo-root.cjs` 统一定位资源路径，支持从仓库根目录或其他目录调用。
- 根目录的 `browser_integration_test.go`：使用主程序 `EmbedFS` 的端到端测试入口，继续与 `main` 包同目录，保证测试的仍是生产嵌入资源。
- `models/`、`controllers/`、`middleware/` 等包中的 Go 测试继续与对应代码放在一起。
- `tools/ssh-terminal/` 是独立的 Go 模块，带有 WASM 构建、一次性本地 SSH 夹具和 `tests/*.cjs` 浏览器验证。根目录的 `go test ./...` 不跨入该模块；构建、测试顺序与可选真实服务器验证见 [SSH 工具说明](../tools/ssh-terminal/README.md#验证)。常规 CI 另行构建该工具，并执行安装 ZIP 导出回归。

## Go 测试

```bash
# 全部包，包括 tests/ui
GOMAXPROCS=2 GOMEMLIMIT=400MiB go test -p=1 ./...

# 仅 UI 约束
GOMAXPROCS=2 GOMEMLIMIT=400MiB go test ./tests/ui

# 编译全部测试但不执行，适合先检查移动后的包与引用
go test -run '^$' ./...
```

## JavaScript 与浏览器测试

先准备 Node.js、Playwright 及 Chromium。脚本对浏览器路径、测试服务、HTML 快照或媒体样本的要求各不相同，运行前查看对应文件。旧测试中的 `/tmp/*.html` 快照不是仓库提供的固定夹具。

用 `node tests/browser/tools_interactions_test.cjs` 可以串行验证 16 款工具的 100 个交互场景。测试在浏览器中拦截请求并读取仓库文件，无需账号或服务端。分组运行方式和各轮预期见[第 1–50 轮](../docs/tool-interactions-regression.md)和[第 51–100 轮](../docs/tool-interactions-rounds-51-100.md)。

另有 50 轮深入检查，覆盖 10 款工具。每轮包含正常操作、断网和恢复后的验证，每个尺寸都从新的浏览器上下文开始。运行前让 Node 能解析 `playwright` 和 `pngjs`，安装 Playwright Chromium 或通过 `CHROMIUM_PATH` 指向本机 Chromium。需要中文字体。运行时无需登录，浏览器拦截请求，从仓库读取已安装工具的资源。此方式不覆盖线上 Service Worker 安装、升级或缓存淘汰。不要和镜像构建或其他测试并行。

```bash
# 可选参数是轮次或区间，例如 1-5 12 41-50。无参数跑全部 150 次。
node tests/browser/deep/run.cjs
# 每个尺寸保存一张截图，并按运行顺序追加逐步记录。
mkdir -p ./evidence
BOOKSTARK_EVIDENCE=./evidence BOOKSTARK_RUN_LOG=./evidence/runs.jsonl node tests/browser/deep/run.cjs 41-45
```

| 轮次 | 场景和处理记录 |
| --- | --- |
| 1–10 | [二维码物料工作台、二维码工坊](../docs/deep-qr.md) |
| 11–25 | [简历、知识卡片、手写工坊](../docs/deep-documents.md) |
| 26–40 | [图片效果、摄像头、证件照](../docs/deep-visual.md) |
| 41–50 | [收音机和眠声](../docs/deep-audio.md) |

```bash
# 无浏览器的客户端逻辑测试
node --test tests/browser/csrf_client_test.cjs tests/browser/editor_error_test.cjs

# 接入完整 Go 服务与嵌入资源的隔离浏览器测试
# Node 需可解析 playwright；可使用 NODE_PATH 指向本机依赖目录。
BOOKSTARK_BROWSER_TEST=1 go test . -run '^TestHomeBrowser$' -count=1

# HUD 两套主题的独立浏览器回归
node tests/browser/hud_theme_browser_test.cjs
HUD_VARIANT=hud-light node tests/browser/hud_theme_browser_test.cjs
```

只运行根目录的 `go test .` 不再包含 UI 约束测试；主程序的 Go 回归应运行 `go test ./...`，独立 SSH 工具还需按上述说明单独验证。

### 方块村庄与已安装工具房间

`TestWorldBrowser` 验证 WebGL 场景、资源交互、工具坊和降级地图。`TestWorldBuiltinsBrowser` 用空白账号验证三个内置工具，并用本地音频验证收音机播放、选台和 2D/3D 切换。这两组测试可直接运行。`TestWorldRoomsBrowser` 另需构建四个 ZIP，在临时工作区中发布、安装并打开它们，验证内置入口能复用已安装实例和加密数据。测试无需真实 SSH 账号或外部直播源。

```sh
export BOOKSTARK_WORLD_PACKAGES="$PWD/../artifacts/bookstark-3d-mode/packages"
python3 tools/radio/build.py --output "$BOOKSTARK_WORLD_PACKAGES/radio"
python3 tools/vault-2fa/build.py --output "$BOOKSTARK_WORLD_PACKAGES/vault"
python3 tools/ssh-terminal/build.py --output "$BOOKSTARK_WORLD_PACKAGES/ssh"
python3 tools/live-tv/build.py --output "$BOOKSTARK_WORLD_PACKAGES/tv"
BOOKSTARK_BROWSER_TEST=1 go test -count=1 -v . -run '^TestWorld(Rooms|Builtins)?Browser$'
```

可选：设置 `BOOKSTARK_WORLD_SHOTS` 为截图输出目录；设置 `BOOKSTARK_WORLD_HLS` 为本地 HLS 样片目录（`travel.m3u8` 引用同目录 `part0.ts` 等分片）以额外验证视频解码。未提供样片时仍测试频道、遥控器和节目单交互。

### 广场工具 AJAX 回归

```sh
BOOKSTARK_BROWSER_TEST=1 NODE_PATH=/path/to/playwright/node_modules \
  go test -p=1 . -run 'TestPublicToolsAJAXBrowser|TestClientToolsMarketNavigationBrowser' -count=1
```

使用隔离的临时工作区与真实页面片段，验证工具和其他标签切换保留右侧栏/播放器、历史筛选恢复、迟到请求和会话隔离、弹窗与事件清理、BFCache 重新挂载，以及原生客户端的本地安装入口。市场目录使用固定测试数据，原市场发布、安装、更新和资源操作另由 `TestToolMarketBrowser` 回归。
