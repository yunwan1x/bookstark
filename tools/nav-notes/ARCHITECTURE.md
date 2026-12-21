# 极简导航 & 随记 · v2.6.2

## 运行结构

`web/index.html` 只加载外部样式和 `main.js`，提供应用、弹层与提示信息挂载点。使用浏览器 ES Modules。原有单文件脚本与样式已拆分。以下路径以 `web/` 为起点。

| 目录 | 责任 |
| --- | --- |
| app | mount 组装静态模板，shell 处理快捷键，layout 管理视图，store 管理业务数据、偏好和临时状态，defaults 提供新安装示例 |
| features/navigation | board 渲染网址网格和列表，groups 管理分组栏，batch 管理可见网址的批量选择、移动和删除，organize 处理排序、移动和分组合并，links 解析地址，link-menu 提供临时直开、快捷操作和关联速记，form 与 link-editor 管理编辑表单和图标 |
| features/environments | switch 处理环境下拉列表、自定义环境管理和键盘操作 |
| features/notes | syntax 识别标签、命令与路径，tags 统计标签，tag-picker 处理筛选和多选，tag-manager 处理改名、合并与移除。commands 渲染正文和清单，notebook 展示速记，actions 管理手势和批量操作，editor、composer 和 drafts 负责编辑、新建与草稿。insert 处理工具栏和快捷键，format 处理 Markdown 选区变换 |
| features/search | palette 管理全局搜索、环境入口与复制操作 |
| features/settings | drawer 管理视图和主题，backup 处理导入、导出与恢复预览，merge 合并数据，history 调度与展示快照，trash 管理删除和恢复 |
| platform | storage、snapshots、clipboard、icons、brands 封装浏览器和宿主能力 |
| ui、styles | edit-mode 统一处理整条点击、键盘、右键和长按，confirm-delete 提供二次确认。另含通用控件、主题、布局。功能样式随各自模块存放 |

## 渲染与交互

DOM 决定排版、点击区域、链接和焦点。原生控件直接处理表单与中文输入。网址由原生链接和独立菜单按钮组成。默认网格在桌面显示五列，平板和普通手机四列，360 像素以下三列。列表在桌面显示两列，940 像素及以下单列。紧凑模式自动调整列数。轻量模式减少阴影并关闭动画。

从环境下拉菜单选择后更新全局环境、网址和关联速记。长按或右键可查看完整简介和可用地址。只接受 HTTP 和 HTTPS。

加载和恢复时，`ensureNetworks` 匹配公网和内网，补齐缺失环境。`networkUrls` 按环境 ID 解析地址。只有一个地址时所有环境共用。每个网址的可选 `description` 字段参与顶栏筛选、全局搜索和导入去重。

## 数据兼容

| 范围 | 沿用的键或路径 | 约定 |
| --- | --- | --- |
| 业务数据 | `bookstark_nav_notes_v1` | 保留 localStorage 中现有 JSON、ID、扩展字段和时间戳 |
| 环境与主题 | `bookstark_nav_notes_device_env`、`bookstark_nav_notes_theme` | 沿用 sessionStorage 优先、localStorage 回退 |
| 视图 | `bookstark_nav_notes_view_prefs_v1` | 保留模块开关、默认页、上次视图和 linkLayout 网格或列表偏好。新安装默认打开网址。旧版混合视图改为记住上次，缺少有效记录时打开网址 |
| 工作区快照 | `backups/nav-notes-snapshot.json` | 上一份手动快照保存到 `backups/nav-notes-previous.json`。自动快照使用 `backups/nav-notes-auto-0.json` 到 `backups/nav-notes-auto-4.json`，优先使用空位，然后替换最早的自动快照 |
| 正文草稿 | `bookstark_nav_notes_draft_` 前缀 | 独立的 localStorage 键，编辑已有速记时仅在原文未变的前提下恢复。草稿不进入 JSON 和快照 |
| 临时状态 | sessionStorage 或内存 | 最近访问和搜索历史保留在当前会话中。当前筛选、弹层、拖动与焦点只在内存中 |

旧版数据可以缺少 `groupOrder`、`trash`、网址置顶标记和速记的 `linkId`。导入和恢复共用校验和预览，合并时保留当前记录，处理环境和网址 ID 冲突后同步调整引用。覆盖恢复需单独确认。本地写入失败时保留原数据。保存提示仅反映浏览器存储写入结果，工作区同步由宿主异步处理。

工具打开并连接工作区文件接口时，`desk-saved` 事件触发自动快照调度。距上次自动快照至少 30 分钟才会再次写入。待处理标记跨刷新保留，写入期间有新更改会继续排队。手动和自动快照独立轮换。

## 构建与验收

标签仍保存在速记正文里。批量整理按完整标签匹配，保留速记 ID、时间戳、置顶、归档和扩展字段。`tests/notes_tags.cjs` 覆盖 320 和 390 像素触屏、同名标签合并、仅含标签的记录、代码和网址保护、存储失败回滚与刷新后的持久化。

`build.py` 递归打包，保留相对路径。从仓库复制图标字体与许可证。按[工具包规范](../../docs/tool-package-format.md)核对文件上限与入口。

`tests/package_test.py` 比对 ZIP 内外文件路径和字节，解压后运行浏览器测试。`tests/nav_notes_e2e.cjs` 使用 v1 示例数据覆盖旧版操作。`tests/desk.cjs` 检查桌面、分段开关、搜索、工作区文件桥接模拟、轻量模式和小屏弹窗。`tests/edit_mode.cjs` 覆盖编辑、取消和删除确认。

`tests/workflows.cjs` 检查小屏环境切换、分组、关联、待办、批量操作、回收站、搜索定位、备份轮换、异常导入与编号冲突合并。`tests/gestures.cjs` 检查触屏环境菜单、跨组移动、滑动和撤销。真实宿主的安装升级、同步与工作区权限需独立验收。

`tests/modern.cjs` 覆盖 1440、390、320 像素下的列表偏好、长简介、快捷菜单和速记插入工具。

已有速记在原条目位置挂载编辑表单，切换记录、重绘列表时将表单移回宿主。网址菜单新建关联速记仍使用弹窗。正文以纯文本存储，预览和保存后的正文共用受限 Markdown 渲染器。

`tests/unified.cjs` 覆盖网址表单、批量操作、分类恢复和多尺寸布局。`tests/inline.cjs` 覆盖原地编辑、快捷键、草稿恢复、触屏工具栏和表格后的待办位置。

## 速记编辑器

`features/notes/live-markdown.js` 使用 CodeMirror 6 的行样式、区间标记和复选框显示 Markdown。原始文本及选区同步到表单字段，标签、草稿、正文预览和保存沿用已有逻辑。切换 MD 模式只改变显示，打开另一条速记时会重置撤销历史。

`web/vendor/` 中包含编辑器运行库和许可证。常规打包依旧使用 `python3 build.py`。需要更新运行库时，在 `editor/` 执行 `npm ci` 和 `node bundle.js`，再从工具目录执行 `python3 tests/package_test.py`。其中 `tests/live.cjs` 检查排版、源码往返、勾选和撤销。

`features/notes/blocks.js` 统一解析表格和代码围栏。编辑区按原文位置标记单元格，预览和卡片输出 HTML 表格。`highlight.js` 将 Prism 的分词转换为文本区间，编辑区用 CodeMirror 标记，静态视图转义后输出。单段超过 50,000 个字符时跳过分词。语言清单与离线构建在 `editor/bundle.js`。

图标清单来自 npm 包 `@fortawesome/fontawesome-free@6.5.1`，可用 `python3 editor/fontawesome.py /path/to/package/metadata/icon-families.json` 重新生成 `web/platform/fa-index.js`。更新时须同步核对项目 CSS 和三种 woff2 字体。实心图标保留原名称，常规和品牌图标分别以 `regular:`、`brands:` 为前缀。彩色标志沿用 `brand-`。自动匹配仍使用原常用图标池，避免已有网址的默认图标变化。
