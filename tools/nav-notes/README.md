# 极简导航 & 随记

面向 BookStark 工具市场的极简「多环境网址大盘 + 标签随手记」工具包，完全纯前端、零外部 CDN 依赖，支持 PWA 离线运行与工作区同步。

## 阳光书桌 v2.0.0

新安装默认显示「全部」，左侧为多环境键盘，右侧为随记本。已有数据沿用原视图偏好。切换到「导航」可管理网址、分组和环境。宽屏「全部」视图点击时钟也能展开这些工具。右键或长按键帽可临时选择网址。点击随记本右侧的绿色书签筛选标签，橙色书签进入便签。输入 `- [ ] 任务` 可生成勾选项。顶栏输入框即时筛选，按 Enter 或 Ctrl/⌘ + K 打开全局搜索面板。

[工程结构与测试](ARCHITECTURE.md) 记录模块边界和兼容方式。Three.js、字体和本地材质随包分发。开发预览使用解压目录的 HTTP 服务。

## 核心能力

- **多环境网址大盘**：默认预置「公网 / 内网 / 测试」，支持自由增删自定义环境（如生产、Tailscale、办公室）；普通网站只填默认网址自动兜底，多环境网站支持全局一键切换与单卡临时直开其他环境。
- **网站 Favicon + FontAwesome Hash 智能回退 & 自选图标**：默认常用站点提供内置标志，其余站点优先加载网站真实 Favicon，加载失败或离线时自动按域名 Hash 降级为稳定的 FontAwesome 图标，同时内置 48 款 FontAwesome 图标选择器供手动挑选或随机切换。
- **按设备记忆环境**：电脑端可停留「内网」、手机端可停留「公网」，工作区同步数据时互不覆盖。
- **Flomo 风格标签随手记**：输入 `#服务器`、`#模型`、`#下载`、`#定时任务`、`#临时` 等任意 `#标签` 自动归类；支持左侧按标签筛选、置顶、归档、内联编辑与 `⌘K` 全局检索。
- **路径与命令智能一键复制**：自动识别反引号、代码块以及常见 Linux/Windows 路径、SSH/Docker/Cron 命令行并生成一键复制条。
- **备份与同步**：默认通过 BookStark 工作区 KV 同步并支持离线编辑，同时提供 JSON 导出/导入与最近两份工作区快照（`backups/nav-notes-snapshot.json` 和 `backups/nav-notes-previous.json`）。

## 打包命令

```bash
python3 source/tools/nav-notes/build.py
```


构建产物在 `artifacts/nav-notes/`。从项目根目录运行以下命令校验 ZIP 并在临时目录解压测试。需要 Node.js、Playwright 和 Chromium，可通过 `PLAYWRIGHT_PATH`、`CHROMIUM_PATH` 指定本地路径。

```sh
python3 -B source/tools/nav-notes/tests/package_test.py
```
