# BookStark 网页控件约定

同一种操作应有相同的名称、字体层级、反馈和键盘行为。先判断控件做什么，再选样式。紧凑工具条和常规表单不必等高。本文只约定站点界面，不覆盖编辑内容、嵌入工具或游戏的内部排版。

## 选对控件

|意图|标记与行为|站内例子|
|---|---|---|
|去另一地址|用有真实 `href` 的 `a`，保留筛选、回链、复制链接和新标签页。导航当前位置用 `aria-current="page"`。不要用空链接执行动作。|书架封面与紧凑列表、顶部子菜单、广场上一页/下一页|
|执行或确认操作|用 `button type="button"`，真正的表单提交才用 `submit`。弹窗动作加 `.bs-btn`，主操作加 `.bs-btn-primary`，取消加 `.bs-btn-cancel`。危险操作保留明确动词和确认。|新建、编辑书籍|
|筛选同一份结果|按钮用 `aria-pressed` 与选中外观同步。相关筛选可放在带可访问名称的 `role="group"` 中。单次清除是动作，不是选中状态。|搜索结果类别、笔记「含代码」|
|在同一页切换面板|使用下文的成对标签与面板。刷新、菜单、筛选放在标签列表外。|笔记、个人设置、管理页|
|翻页|有总页数用共用页码；有独立 URL 用真实链接；只知道还有下一批就不要推算总页数。|书签、广场、首页未归档|

### 页内标签

- `role="tablist" data-panel-tabs` 容器有可访问名称。每个 `button[role=tab]` 有唯一 `id`，`aria-controls` 指向真实 `role=tabpanel`；面板以 `aria-labelledby` 指回按钮。
- 只让当前标签进入 Tab 顺序。切换时调用 `BookStarkTabs.setSelected(button, active)` 同步 `.active`、`aria-selected`、`tabIndex`；原页面负责面板显隐、请求和 URL，保留不相关的查询项与锚点。
- `static/js/tab-url.js` 只接管显式加入的组。左右键循环，Home/End 到首末，移动焦点即激活；Enter、空格保留原生按钮行为。跳过不可见、禁用、嵌套组和组合键；窄屏让当前项滚进视野。已有独立键盘逻辑的工具不要再绑定一次。

### 分页

`static/js/pagination.js` 的 `renderPagination(containerId, currentPage, totalPages, onPageClick, opts)` 使用从 1 开始的页码，回调仍归页面。紧凑版 `{ compact: true }` 默认 3 个数字，普通版 5 个。当前项唯一且不消失；如共 20 页时，第 3、18 页都必须显示自身。边界按钮禁用，省略号不聚焦。更新列表后优先保留原翻页方向的焦点，不抢走用户已移走的焦点或页面明确安排的结果焦点。

广场和首页未归档只复用 `.bs-pager` / `.page-btn` 的呈现，不强套数字分页。前者用原服务端地址；后者以 `has_more` 为准，加载期间阻止重复触发，失败给重试入口。连续加载和「加载更多」不是页码控件。

## 尺寸和状态

颜色、圆角、间距来自现有 `static/css/variables.css` 与主题。通用控件在 `static/css/components.css` 维护，页面只声明特有布局。默认主色与背景仍为 `#2563eb`、`#f9fafb`，业务页面不要把这两个值写死。字体统一取 `--ui-font`，跟随 `--theme-font`，无配置时回落系统无衬线字体。

|用途|字号与字重|尺寸和间距|
|---|---|---|
|页面标题 `.page-title`|20–24px，700，行高 1.35|与工具栏、列表留出分组间距|
|搜索、对话框输入|14px，行高 1.4|搜索按钮至少 40px，输入区可收缩，不挤出页面|
|普通按钮、标签、页码|13px，行高 1.4；常规 500，主操作 600，当前页 700|常规最小高度 36px；桌面紧凑页码 28px|
|计数、辅助说明|12px|间距档 `xs/sm/md/lg/xl` = 4/8/12/16/24px，页码间 4px，弹窗动作间 8px|

- ≤768px 时通用按钮、已迁移的标签和页码最小高度 40px，隐藏辅助页数与省略号；≤379px 的数字分页只显示前页、当前页、后页。横向标签条可单独滚动，页面本身不应横向溢出。
- 仅可用项在支持悬停的设备显示 hover。键盘 `:focus-visible` 使用主题焦点色，不能仅靠颜色表示选择；支持减少动态效果。不可操作的原生按钮用 `disabled`，仅写 `aria-disabled` 不会阻断点击。
- 请求中同步禁用重复操作和 `aria-busy`，结束后恢复。错误输入用 `aria-invalid`、文字说明与焦点，修正后清除错误。打开对话框前保存触发器；取消或 Esc 返回它。书架改名后如果列表已重建，回到书架搜索；新建成功保持原编辑器跳转。
- 书签页使用吸顶标题前的 `data-sticky-anchor` 作为固定测量点。手机滑动操作区收起时不抢焦点、仍可量宽；侧滑时才露出。

## 当前覆盖与待核对项

按 `templates/` 模板名分组。共享样式生效不等于每一页、每一种权限都已做端到端测试。

|模板|已覆盖或保留|仍需单独复核|
|---|---|---|
|`base`、`index`、`editor_common`、`bookmarks`、`home`|共用操作样式；书架链接和对话框、书签分页与吸顶、未归档翻页|独立编辑弹窗、批量编辑、离线错误态|
|`notes`、`search`、`profile`|面板、筛选、键盘与 URL|全部保存动作、长译文|
|`admin_system`、`admin_news`、`admin_assets`、`admin_dashboard`|管理页标签和子标签、新闻及日志等页码|真实远程资源、Docker、各级权限；日志分页仅核接入|
|`public_feed`、`tool_market`、`tool_publish_select`|广场真实翻页、市场和发布来源复用数字分页；发布来源文章/工具包使用共享标签|真实市场数据、上传和完整发布链路|
|`images`、`labels`、`trash`、`topics`|沿用数字分页；话题详情保留独立键盘处理|局部操作组、动态标签及双语长文案|
|`editor`、`book_setting`、`notes_public`、`share_note_reader`、`share_view`|保留内容区与阅读器专有操作|编辑工具栏、目录导航、分享权限|
|`login`、`forgot_password`、`register`、`reset_password`|登录、注册使用原生表单提交，复用错误定位和等待状态；找回与重置保留独立流程|真机密码管理器、邮件与恢复流程|
|`assistant`、`resource_create`、`webdav`、`public_calculator`、`public_widgets`|保留各自导航、专用输入与快捷键|多步骤表单、弹层回焦|
|`local_tools`、`tool_market_settings`、`tool_permissions`、`tool_publish`、`tool_runtime`|不改独立工具、运行壳和权限语义|单项导航、授权操作与嵌入环境|

## 如何验收

在仓库根目录执行。Node 测试检查实际组件函数、窄范围键盘行为、模板关联与复用；Go 检查既有 UI 约定。它们不代替实际浏览器。

```sh
node --test tests/browser/pagination_test.cjs tests/browser/design_language_test.cjs
go test -count=1 ./tests/ui -run 'TestNotesCodeFilterChipWiresHasCodeQuery|TestProfileUsesTabbedPanelsAndIncludesPWAStatus|TestAdminSystemTabsAreHorizontallyScrollable|TestGlobalSearchIncludesTopicsTabAndJumpTarget|TestBookmarkMobileSwipeActionsUI|TestSearchResultTabsAreHorizontallyScrollableOnMobile|TestPageStickyHeaderAccountsForMobileSystemHeader|TestStickySearchToolbarsPaintOnlyWhenStuck'
```

用本地测试账号和足够翻两页的示例数据，分别验 1280px 与 320px：

1. 从 `/bookmarks` 用 Tab、Enter 翻到第二页，保持滚动位置缩窄窗口。搜索行应遮住滚过的文字，不透明、不重字；页面不横滚。左滑再右滑，确认操作区可打开与收起。
2. 从 `/books?keep=1` 打开新建，空提交看输入错误，取消及 Esc 应回原按钮。切换紧凑视图，链接仍携带 `from`。只对测试书做改名，检查保存中状态和列表重建后的焦点。
3. 从 `/notes`、`/profile?keep=1#testing` 和有权限的 `/admin/system`、`/admin/assets` 切换标签，确认焦点、选中项、可见面板和地址一致。笔记「含代码」按空格应发送 `has_code=1`；`/search` 切换类别应更新按下状态而非跳入新面板。
4. 打开 `/shares?type=bookmark&keyword=设计&sort=updated&page=2`，点上一页后检查查询保留。测试工具市场时注明使用真实数据还是模拟数据。首页未归档另验等待、失败重试和主动移焦。
5. 使用本地演示环境的 `/login` 和 `/register`，检查 Enter 可提交，空字段、邀请码（若启用）和确认密码错误均有文字且焦点落在对应输入。密码可见按钮不能触发提交。模拟慢响应时快速按两次 Enter，只允许发出一次请求；不要对外部地址实际发送注册或恢复请求。
6. 在 `/market/publish?source=package&sort=name#testing` 用左右键和 Home/End 切换来源，确认只有当前面板显示，排序和锚点保留。无需上传或发布。
7. 轮换 light、apple、nvidia、glass、hud、hud-light，核对当前页、焦点、字体、窄屏换行。此轮本地 Chromium 只对分页取了六套主题计算样式；市场使用示例响应，触摸为浏览器模拟，不代表真机或线上验收。
