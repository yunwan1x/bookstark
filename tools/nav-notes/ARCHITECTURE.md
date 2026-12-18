# 极简导航 & 随记 · 阳光书桌 v2.0.3

原型位于项目根目录的 `artifacts/nav-notes-styles/03-desk.png` 和 `artifacts/nav-notes-sunlit/`。实测截图位于 `artifacts/nav-notes/desk-*.png`。

## 运行结构

`web/index.html` 只加载外部样式和 `main.js`，提供应用、弹层与提示信息挂载点。使用浏览器 ES Modules。原有单文件脚本与样式已拆分。以下路径以 `web/` 为起点。

| 目录 | 责任 |
| --- | --- |
| app | mount 组装静态模板，shell 处理快捷键，layout 管理视图，store 管理业务数据、偏好和临时状态，defaults 提供新安装示例 |
| features/navigation | board 渲染网址键帽，groups 管理分组选择、横向滚动与分组菜单，links 解析地址，quick-menu 处理临时直开，form 与 link-editor 管理编辑表单和图标 |
| features/environments | switch 处理拨杆与选择，manager 处理新增、修改、排序和删除 |
| features/notes | tags 统计标签，commands 识别命令、路径与清单，notebook 展示速记，editor 在弹窗内修改、置顶、归档和删除，composer 处理新建输入 |
| features/search | palette 管理全局搜索、环境入口与复制操作 |
| features/settings | drawer 管理视图和主题，backup 处理导入、导出、快照与清空确认 |
| platform | storage、snapshots、clipboard、icons、brands 封装浏览器和宿主能力 |
| scene | stage 管理正交相机、画布、光照与资源释放，keyboard 生成键帽网格和按压动画，lever 生成防滑槽纹理 |
| ui、styles、assets | edit-mode 统一处理整条点击、键盘、右键和长按，confirm-delete 提供二次确认。另含时钟、通用控件、主题、布局和独立材质。功能样式随各自模块存放 |

## 渲染与交互

DOM 决定排版、点击区域、链接和焦点。原生控件直接处理表单与中文输入。键盘面板中的透明 WebGL 画布穿透指针事件。场景仅根据控件尺寸和状态绘制可见的键帽和拨杆，复用几何体与纹理。木桌、树影、金属环纸本和便签由独立贴图与 CSS 呈现。灯光效果包括贴图中的静态明暗。网页不加载原型截图。

先渲染 CSS 层，再动态导入场景。WebGL 不可用、资源加载失败或上下文丢失时保留 CSS 控件和输入状态。静止时停止绘制。拖动拨杆只预览，松开后更新全局环境。单键菜单直接使用对应网址。网址解析优先使用当前环境的有效地址，再尝试默认地址和其他有效地址。只接受 HTTP 和 HTTPS。

## 数据兼容

| 范围 | 沿用的键或路径 | 约定 |
| --- | --- | --- |
| 业务数据 | `bookstark_nav_notes_v1` | 保留 localStorage 中现有 JSON、ID、扩展字段和时间戳 |
| 环境与主题 | `bookstark_nav_notes_device_env`、`bookstark_nav_notes_theme` | 沿用 sessionStorage 优先、localStorage 回退 |
| 视图 | `bookstark_nav_notes_view_prefs_v1` | 保留模块开关、默认页、上次视图。新安装默认打开网址。旧版混合视图改为记住上次，缺少有效记录时打开网址 |
| 工作区快照 | `backups/nav-notes-snapshot.json` | 最新文件保持原格式，上一份保存到 `backups/nav-notes-previous.json`，脱离宿主时提示不可用 |
| 临时状态 | 仅内存 | 搜索词、弹层、拖动、焦点与未提交草稿不进入工作区数据 |

导入和恢复共用校验，先解析、校验、确认，再持久化并替换内存状态。失败时保留原数据。界面分别显示本地保存与宿主确认的结果。图 10 的多版本快照列表属于扩展设想，首轮继续使用单快照。星标与置顶先共用现有置顶语义。

## 构建与验收

`build.py` 递归打包，保留相对路径。从仓库的 `static/vendor/three/0.185.1/` 复制模块、核心文件和 LICENSE，同时复制字体与许可证。按[工具包规范](../../docs/tool-package-format.md)核对文件上限与入口。

`tests/package_test.py` 比对 ZIP 内外文件路径和字节，解压后运行浏览器测试。`tests/nav_notes_e2e.cjs` 使用 v1 示例数据覆盖旧版操作。`tests/desk.cjs` 在禁用外站请求的页面中检查新桌面、拨杆、搜索、工作区文件桥接模拟、WebGL 降级和小屏弹窗。`tests/edit_mode.cjs` 覆盖触摸长按、记录编辑、取消、置顶、归档恢复及删除确认。真实宿主中的安装升级、同步与工作区权限仍需独立验收。
