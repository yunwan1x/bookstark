# SSH 终端工具

独立静态工具包，不调用系统管理的 SSH 凭据或终端接口。复用 BookStark 已有 xterm、FitAddon、Font Awesome、公共工具函数和对话框。Rust WASM 在 Worker 内通过 `BookStark.sockets` 传输 SSH 原始字节，终端、SFTP 和 Docker 共用同一条 SSH 连接。

## 构建与安装

构建需要 Python 3、Rust 的 `wasm32-unknown-unknown` 目标和匹配 `rust-wasm/Cargo.lock` 的 `wasm-bindgen` CLI。下方本地 SSH 测试服务另需 Go。

```sh
python3 tools/ssh-terminal/build.py
```

产物在项目父目录 `artifacts/ssh-terminal/`，包括完整 `package/` 与按 `tool.json` 版本命名的 ZIP。无需外部 CDN；许可证随包保留。

在广场的工具发布页选择上传 ZIP，检查入口 `index.html` 后发布。登录的用户可安装。客户端本地提供 TCP 桥接；远端服务器还需在工具市场设置启用工具 TCP 代理。连接地址从 **TCP 代理所在服务器** 解析及访问，并非浏览器自己的内网地址。

## 3D 机房

从村庄的工具抽屉打开 SSH 终端，或在普通界面点击「3D」。连接后可随时切换 2D 和 3D，同一页中的终端会话与滚动记录会保留。

- 桌面端点击「分屏」同时使用终端和 SFTP，拖动中间的把手可调整比例。手机端通过顶部按钮在终端、文件和 Docker 之间切换。
- 点击文件柜的抽屉进入目录，勾选文件后点击底部「下载」。点击「…」打开单项操作。列表按钮可切换到带权限和时间的明细表。
- Docker 仓库按 Compose 项目和容器状态筛选。点击箱体查看对应日志、端口、CPU 和内存。启停、重启和删除仍需单独点击操作按钮。列表视图保留按栈分组功能。

## 操作与存储

- 桌面左侧列表可收缩为窄栏；手机从菜单展开，再点遮罩或菜单收起。
- 可选择账户默认 Shell、sh、bash、zsh、fish，或填写自定义绝对路径。指定程序在远端 PTY 中以登录 Shell 启动，路径支持空格及 Unicode，不把输入当作命令参数；程序必须已安装在目标服务器。
- 连接配置保存名称、主机、端口、用户名、认证方式、Shell 与是否记住凭据。勾选“记住登录凭据”后，密码、私钥和私钥口令通过 `BookStark.secrets` 加密保存，下次选择连接时自动填充；不勾选则只保留在本次会话内存中。取消勾选或删除连接会清除对应凭据。修改主机、端口、用户名或认证方式会清空自动填充的凭据，避免误用。
- 凭据按账号及工具数据目录隔离，使用 AES-256-GCM 加密存放在工具数据区 `.credentials/`；不进入 localStorage 或程序 ZIP。读写分别需要工具的“读取文件”“保存文件”权限。工作区密钥位于主数据库路径后追加 `.tool-secrets.key` 的文件中，文件权限为 0600；备份及迁移工作区时，应将此文件与主库、WebDAV 库一起保留，缺失或损坏会导致已有凭据无法解密。
- PEM/OpenSSH 私钥支持加密口令。首次主机密钥显示完整算法及 SHA256 指纹，需核对后选择仅此一次或保存信任；密钥变化会再次确认，取消不能建立 Shell。
- 支持最多 8 个同时连接的会话、真实 PTY、窗口尺寸同步、终端选区复制、手动粘贴回退、搜索、字号调节和手机辅助按键。
- 连接后点桌面或手机工具栏上的调色板图标。菜单在按钮下方展开，显示色板和当前选项。选中后立即应用到所有终端会话并收起菜单，选择保存在当前工具中。
- 除 BookStark 默认配色外，还有 5 套深色（Nord、Dracula、Gruvbox Dark、Atom One Dark、Solarized Dark）和 5 套浅色（Catppuccin Latte、Solarized Light、Rosé Pine Dawn、Ayu Light、GitHub Light Default）。配色来自 [iTerm2 自带方案](https://github.com/gnachman/iTerm2/blob/master/plists/ColorPresets.plist)、[iTerm2 Color Schemes](https://github.com/mbadolato/iTerm2-Color-Schemes)和 [Rosé Pine for iTerm2](https://github.com/rose-pine/iterm)。
- 输入严格按序并确认写入；输出等待 xterm 消费，避免持续输出无限积压。每次重连使用独立运行 ID，旧连接的异步结果不会覆盖新连接。
- 断线保留输出；已记住的凭据可自动填充后重新连接。刷新不会恢复原来的远端进程，也不会重放命令。
- 浏览器剪贴板仍受运行来源和浏览器授权限制，无法自动读取时弹出手动粘贴框。工具不提供端口转发或 SSH agent。

## 导出与重新安装

运行页右上角“更多 → 导出工具包”下载程序 ZIP；“导出数据”仍独立导出使用状态。ZIP 保留程序入口、完整静态资源和声明的权限，重新生成可移植 `tool.json`，移除当前安装的资源路径。用户文件、连接配置、信任记录、主站令牌与运行数据不进入程序包。只有当前账号自己的 ZIP 安装可以导出，并校验安装版本和实例；导出的工具默认要求登录，原来的成员名单不迁移。

再次上传该 ZIP 可发布为新工具并安装；恢复后的工具是新实例，不会自动带入凭据和旧会话。

## 验证

浏览器测试依赖 Node.js、Playwright、Chromium。构建后可在仓库根目录执行 `node tools/ssh-terminal/tests/theme-and-ui-test.cjs`，用模拟会话检查主题、3D 控件、文件操作、容器选择与手机布局，无需连接外部主机。

要测试真实 SSH 连接，先通过项目根目录 `./build.py --run` 启动隔离测试服务。设置独立 `DB_PATH`、`WEBDAV_DB_PATH`、`PORT=18281` 与 `ADMIN_PASSWORD=admin`，不要指向生产数据库。

```sh
python3 tools/ssh-terminal/build.py
# 另一个终端启动仅监听 127.0.0.1:18222 的一次性 SSH 测试服务。
cd tools/ssh-terminal
go run ./testserver ../../../artifacts/ssh-terminal
```

测试服务临时生成 SSH 密钥，账号 `tester` / 密码 `terminal-test-only`，仅作本地夹具，不能部署到公网。服务也生成加密私钥夹具 `test-key-encrypted`，测试口令为 `test-key-passphrase`。

```sh
# 从仓库根目录执行，NODE_PATH 仅在 Playwright 未安装到本项目时需要设置。
node tools/ssh-terminal/tests/browser-test.cjs
node tools/ssh-terminal/tests/remember-browser.cjs
node tools/ssh-terminal/tests/resilience.cjs
node tools/ssh-terminal/tests/edge-test.cjs
# 设置下述真实SSH环境变量后，验证选择的程序和自定义路径。
node tools/ssh-terminal/tests/shell-browser.cjs
GOMAXPROCS=2 GOMEMLIMIT=350MiB go test -p=1 ./controllers -run TestInstalledToolZIPExport -count=1
```

可用 `BOOKSTARK_TEST_ORIGIN` 与 `BOOKSTARK_SSH_ARTIFACTS` 改测试地址和产物目录。edge 测试默认不访问真实服务器；只有显式设置 `BOOKSTARK_SSH_REAL_HOST`、`BOOKSTARK_SSH_REAL_USER`、`BOOKSTARK_SSH_REAL_KEY` 才执行远端 PTY / Ctrl+C 验证，可选 `BOOKSTARK_SSH_REAL_PORT`。它通过已信任的 SSH CLI 读取远端公开主机密钥指纹进行比对，私钥只通过浏览器本地文件选择读取，不上传到工具发布包或日志。

Shell 程序边界另有嵌套模块测试：`cd tools/ssh-terminal && go test ./internal/...`，验证默认请求、各预设、绝对路径以及单引号/空格/Unicode路径的安全转义。CI 同时执行此测试。

远端未配置独立运行来源时使用 opaque iframe；本地回归可把 `BOOKSTARK_TEST_ORIGIN` 指向 `http://127.0.0.2:18281` 强制使用同样的沙箱，验证公共脚本、Worker、认证及资源加载。共享工具函数会处理 `navigator.serviceWorker` 属性 getter 被沙箱拒绝的情况，不为此扩大 iframe 权限。
