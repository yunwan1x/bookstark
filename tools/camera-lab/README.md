# 摄像头实验室

维护源码是 `web/index.html`。不依赖第三方库、不需要打包；在浏览器的安全上下文（HTTPS 或 localhost）预览，页面使用浏览器原有摄像权限，画面由 Canvas 在本地处理。

## 正式发布来源

此源码对应 BookStark 已有市场工具 **#150**（文章来源，原公开文章 `/shares/blog-98251937aed4e3d3`）。
版本 **1.0.0** 的公开修订为 `778205e7fae682c6810d3ede8ef08c36e328dfca631765e6784750a7d574f6d8`。
从 `GET /api/tool-market/150` 取得该版本的 `content` UTF-8 原文共 54,654 字节，SHA-256
`57868e1d483ffc6da5bbed55231b185e7a0b3112fbd67f25ba6c6ea03aa2da78`。
仓库原有 `docs/screenshots/extension-public-150.png` 仅是截图，不是源码。

维护版本 **1.0.4** 的发布文件仍是同一份 HTML。更新原文章来源与原市场条目，按正常审核将原条目版本递增至 1.0.4，不创建新条目或另传 ZIP，不改变原属性和权限。发布后复查 #150 的公开版本、文章来源及附件数为零，并将返回的 `content` SHA-256 与本文件逐字节核对。

绿幕页点击预览选取当前已显示帧的原始像素，与棋盘格或纯色替换无关；尚无有效帧时保留原关键色。

支持取消摄像头开启，断连或离开页面时释放设备并清除预览。改善小屏和键盘切换，首帧前禁用截屏。

## 1.0.4 更新（待发布）

独立页面和使用独立域名的已安装工具仍直接调用浏览器摄像头。默认远端沙箱和离线缓存页需要同时更新 BookStark 的 `tool-runner.js`、`tool-runtime.css` 和本工具 HTML。旧版宿主缺少实时接口时，页面会提示更新或独立打开。

入口中的 `<meta name="bookstark-camera" content="live">` 配合已有的 `camera` 权限启用 `BookStark.watchCamera`。用户点击开启并在宿主确认本次使用后，宿主仅请求视频，按工具处理速度逐帧传入 640 × 480 画面。停止、关闭页面或切到后台会释放摄像头，再次开启需重新确认。

安装 Playwright 和 Chromium 后，在仓库根目录执行 `node --test tools/camera-lab/tests/camera.cjs`，可用 `CHROMIUM_PATH` 指定浏览器。测试使用 Chromium 模拟摄像头，覆盖真实沙箱、独立域名和本地 HTML。

## 1.0.3 更新

修复切换绿幕背景时可能截取旧画面的问题。改进截图失败后的重试、动作计数重置和停止采集后的清理。
