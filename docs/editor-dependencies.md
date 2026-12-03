# 编辑器依赖与 BookStark 改动

升级时以表中的版本或提交为上游基线。把适配代码和补丁保存在可读源码里。编辑器的浏览器产物关闭 minify 并随代码提交，正式构建生成资源哈希，服务器按客户端支持情况用 Brotli 或 gzip 传输文本资源。

| 编辑器 | 上游基线 | 产物来源 |
| --- | --- | --- |
| 富文档 | [Canvas Editor 1.3.0](https://github.com/Hufe921/canvas-editor/tree/1f9f3e62b2d0e39cd5babbab120cf507da3683cf) | `tools/build-canvas-editor.sh` 从固定源码构建 UMD |
| 电子表格 | [Univer 1.6.2](https://github.com/dream-num/univer/releases/tag/v1.6.2) | `cd tools/univer && bun install --frozen-lockfile && bun run build` |
| 脑图 | [Mind Elixir 5.15.1](https://github.com/SSShooter/mind-elixir-core/releases/tag/v5.15.1) | `tools/build-mind-elixir.sh` 从上游源码构建 IIFE 和 CSS |
| 画板 | [Excalidraw 0.18.1](https://github.com/excalidraw/excalidraw/releases/tag/v0.18.1) | `static/js/excalidraw/` 下的本地分块和字体 |
| 演示文稿 | [PPTist f3b5780](https://github.com/pipipi-pikachu/PPTist/commit/f3b57809f553d80782357639e292a475fe71a9ca) | `tools/build-pptist.sh` 从固定提交应用补丁并构建 |
| Markdown | [Cherry Markdown 0.11.14](https://github.com/Tencent/cherry-markdown/releases/tag/cherry-markdown%400.11.14) | `tools/build-cherry-markdown.sh` 取出官方包内未 minify 的 UMD 和 CSS，并应用字体回退改动 |

## 富文档

升级前的 0.9.137 UMD 与同版本 npm 发布包逐字节相同。当前 UMD 从固定的 1.3.0 源码使用官方 Vite 库配置生成。BookStark 工具栏、菜单、页面配置、评论和文档外层 JSON 在 `static/js/richdoc-editor.js`。服务端图片通过上传接口保存 URL，本机草稿使用本地内嵌数据。`static/css/richdoc-editor.css` 用站点主题控制工具栏、工作区和面板。纸张颜色来自文档设置。旧文档沿用 `schema_version: 1`，`editor_version` 记录生成它的库版本。

## 电子表格

`tools/univer/entry.js` 注册表格预设和中英文资源，并在绘图预设覆盖 `IImageIoService`。图片走 BookStark 的上传与哈希去重，工作簿保存图片 URL，Base64 仅供插入预览。1.6.2 把图片服务令牌和枚举移到了 `@univerjs/core`。`static/js/univer-adapter.js` 负责旧工作簿、只读模式、脏状态与本机草稿，并用 `univerAPI.toggleDarkMode` 在原工作簿上切换深浅色。

## 脑图

旧 5.11.0 的 JS 与同版本上游 IIFE 对比有两处 Tab 补丁，CSS 字节相同。编辑节点文字时插入制表符并保留焦点，编辑连线或概要标签时保留焦点。从 5.15.1 起，这两个行为由 `static/js/editor-common.js` 捕获处理，库文件直接从上游源码构建。节点工具栏、图标、Markdown 渲染、主题和分享页的只读工具由同一适配层与 `static/css/mindmap-reset.css` 提供。

此轮选 5.15.1 保留内置 PNG、SVG 导出和现有 DOM。迁移到 6.x 时需要为导出找到对应实现，并更新节点选择器和事件适配。

## 画板

当前 0.18.1 自托管包使用已展开的本地模块，入口是 `static/js/excalidraw/excalidraw-entry.js`。旧主模块末段的 BookStark 代码已移到 `static/js/excalidraw/bookstark-adapter.js`。主模块保留字体分块接口，并为适配层导出组件和图元转换器。适配层负责挂载、只读预览、图片上传与去重、保存场景 URL、离线图片内嵌、AI 图元、缩放和主题切换。画板使用站点的深浅色，导出继续使用场景自身的背景和导出选项。升级时核对本地字体、语言模块和其他分块之间的引用。

## 演示文稿

`tools/pptist-bookstark.patch` 可以直接应用到固定上游提交。它修改 `App.vue` 的同源初始化、只读预览、JSON 快照和嵌入时的退出行为，修改 `utils/image.ts` 的上传入口，并调整 `EditorHeader/index.vue` 的菜单和嵌入外观。`tools/generate-pptist-academic-templates.py` 生成 BookStark 的学术模板。`static/js/pptist-adapter.js` 同步当前站点主题到 iframe，`static/css/pptist-embed-theme.css` 给工具栏、面板和编辑工作区着色。幻灯片内容和导出保留文稿自身主题。21 个字体文件与上一版的 SHA-256 一致，复用已有 WebDAV 字体目录。构建和字体路径见 [PPTist 集成说明](../static/pptist/BOOKSTARK-INTEGRATION.md)。

## Markdown

`static/js/editor-common.js` 和 Cherry 专用样式文件包含桌面双栏、移动工具栏、Emoji、主题同步、图片上传、MathJax、AI 菜单和撤销恢复等适配。BookStark 的独立编辑页还接入了预览搜索和草稿恢复。分享页面接入只读预览及授权编辑。Mermaid 来自上游 UMD。

仓库最早的 Cherry 文件来自 `a4b8a31`，提交时已经压缩。可用官方 npm 0.11.0 包中未压缩的 `dist/cherry-markdown.js` 复核 JS 基线。用 Terser 5.46.0 以默认压缩和变量混淆选项生成产物后，Acorn 对仓库版本和上游生成版本解析出的 2,028,391 个 token 的原始值逐一相同，文件差异在注释和空白。

CSS 与官方 0.11.0 对照只有 `ch-icon` 的一个字体源声明有差异。BookStark 从回退列表去掉了 `ch-icon.eot?#iefix` 和 `ch-icon.svg#ch-icon`，保留 WOFF2、WOFF、TTF。0.11.14 的构建脚本重放这两个删除项，并更新本地字体。升级时回归编辑页、分享页、主题、上传和公式图表。
