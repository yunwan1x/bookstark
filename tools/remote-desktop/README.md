# 远程桌面（RDP + VNC + Android）— BookStark 工具

三协议一体化浏览器内远程控制工作台，原生支持 **Windows / xrdp RDP（Rust IronRDP WASM）**、**Linux / macOS / PVE VNC（noVNC）** 与 **Android 手机（Tango ADB + Scrcpy v3.3.3 + WebCodecs 60fps 硬件解码）**，支持 **直连**、**SOCKS5 代理（无认证 / 用户名密码）** 与 **SSH 跳板隧道（`direct-tcpip`）** 三种网络通道，全部直接复用 BookStark `BookStark.sockets` 裸 TCP 能力，零网关、零手机端 App。

## 核心能力
- **三协议 × 三通道灵活接入**：
  - **RDP（默认 3389）**：基于 Rust `ironrdp-connector` + `ironrdp-session` + `ironrdp-graphics` + 纯 Rust TLS（`rustls` + `rustls-rustcrypto`）编译为 WASM 运行于 Web Worker，支持 TLS 1.2/1.3 与 NLA/CredSSP（NTLMv2）。
  - **VNC（默认 5900）**：内嵌 `noVNC` RFB 协议层直连 `BookStark.sockets`，支持 Tight / ZRLE / Raw 编码与画质/只读模式。
  - **Android 手机（默认 5555）**：基于 `@yume-chan/adb` + `@yume-chan/adb-scrcpy` + `@yume-chan/scrcpy-decoder-webcodecs` + 内置 `scrcpy-server` v3.3.3（89 KB），浏览器端 RSA 密钥（`BookStark.secrets` 加密托管）直连无线 ADB，60fps H.264 硬件解码、RAW PCM 音频回传、触摸/滑动/滚轮/实体导航栏（返回/主页/多任务/音量/旋转/通知栏/电源）、ADB 目录浏览推拉文件与拖拽自动 `pm install` 安装 APK。
  - **三种网络通道**：支持 TCP **直连**、**SOCKS5 代理**（RFC 1928 / RFC 1929，兼容 `ssh -D` 动态端口转发与企业内网代理）、以及 **SSH 跳板隧道**（内置 Rust `russh` WASM `direct-tcpip` 端口转发，支持密码/私钥认证与 TOFU 主机指纹核对），穿透内网隔离无需在远端暴露端口。
- **多主机管理与多会话标签**：设备首页支持最近连接、收藏、按协议筛选、搜索、同时保持多个 RDP/VNC 会话并随时切换。
- **安全机制**：
  - 登录密码通过 `BookStark.secrets`（AES-256-GCM）加密托管；
  - RDP 首次连接展示服务器证书主体与 `SHA-256` 指纹（TOFU），指纹变化时弹窗告警。
- **专业虚拟键盘与手机触控板**：
  - 精简粘滞修饰键条（`Ctrl` / `Alt` / `Shift` / `Win` 点一下锁定，再按任意键自动合成组合键后释放）；
  - 完整 6 行 PC 悬浮虚拟键盘 + 本机输入法中文直传（Unicode Scancode / Keysym）；
  - 手机端虚拟触控板（单指移指针不遮挡视线、轻点左键、双指轻点右键、双指滚动 + 左键和右键）。
- **RDP 音频回传 & 双向文件传输**：
  - `ironrdp-rdpsnd`（静态通道 + `AUDIO_PLAYBACK_DVC`）PCM 音频经 Web Audio `AudioWorklet` 环形队列低延迟播放，带立体声电平表与 40/80/160ms 缓冲切换；
  - `ironrdp-cliprdr` 双向剪贴板（文本 + 拖拽/Ctrl+C/V 文件延迟传输）；

## 构建与测试
```bash
# 重新打包 noVNC 经典 IIFE 产物（仅升级 noVNC 时需要）
(cd novnc-vendor && node build.mjs)

# 编译 Rust IronRDP WASM 并打包 BookStark ZIP
python3 build.py

# 运行 Rust 原生单元测试（含 localhost:3389 xrdp 实时握手测试）
(cd rdp-wasm && cargo test -- --nocapture)

# 安装 Playwright 和 Chromium 后运行界面测试
BOOKSTARK_REMOTE_DESKTOP_TEST_DIR="$PWD/../../../artifacts/remote-desktop/package" node --test tests/pip-browser.cjs

# 本地 RDP 3389、VNC 5901、Android ADB 15555。用 ANDROID_PORT 指定其他端口，SKIP_ANDROID=1 可跳过 Android
node tests/e2e-localhost.mjs
```
