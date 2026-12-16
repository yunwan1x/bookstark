# 3D 台球：本地候选验收 · 2026-12-16

结论：六项和静音已从同一基准分别恢复，指定的主要浏览器操作可用。两份候选未相互合并，尚有画面遮挡要处理。没有推送、打包、部署，也没有做实体手机或扬声器验收。

## 1 · 来源与本地分支

初始验证目录没有 Git 仓库。本轮未检查或改动其他未连接的工作副本。新建独立 Git 仓库，先查空仓库状态；仅 fetch 两个指定分支，不含 tags 或子模块。

| 对象 | 提交 | 用途 |
|---|---|---|
| origin/main | 1731de2ab1a75090d8a6b032ccd79d5aeecf99d0 | R3b 正式视觉和本地规则，不含后续六项或静音 |
| origin/backup/bookstark-checkpoint-20261216-1106 | 6ee0ac4a5691cfcad797027d00472433505571ca | 父提交为上述 main；只读进度、校验清单与补丁，未整枝合入 |
| 源桥输入 | 45069ed6764d77fe65f013f6856a1d84d540625e | 从已抓取历史读 app.js、index.html、styles.css，无额外 fetch |
| dev/billiards-main-check-20261216 | 1ef77a0 → aadd95e | 仅增加恢复和 QA 工具；正式 web 没改 |
| dev/billiards-bridge-20261216 | 6077883c0be1db276af70fcb3ddf0f0adb91068f | 在 1ef77a0 之上恢复源桥并补齐同版依赖 |
| dev/billiards-six-20261216 | b816068d6711005f73fef47dde9af725f52b05db | 从 6077883 独立分叉，仅改 app.js、index.html、styles.css |
| dev/billiards-mute-20261216 | 53614ace1d55da6b56061927ad8029a1aa298edb | 从 6077883 独立分叉，仅改 app.js |

按备份清单核对七个补丁：三份桥、三份六项、一份静音。逐文件在临时目录校验输入、补丁、输出三种 SHA-256，反向还原后与输入逐字节一致。没有将候选直接套用到 main。源桥与 main 的 HTML/CSS 相同；app.js 不同，增加台呢画布缓存和斯诺克台呢聚光依赖。

| app.js | SHA-256 |
|---|---|
| 正式版 | 064148f2785cdf9cb5313023a23425e360069d1bdec4e95b4f5c6c8db8020268 |
| 源桥 | 2218d3130ab6df06ed4cbae5c7bfc8fd41a7371fcca21f185acf4570e1bfe51d |
| 六项 | b1b2a4fcf758fdfcafb2e9cc97528dd2f3a82f6a41fee6f6c353c3f416f1747d |
| 独立静音 | 1d4b10b5e04ea65fc53406ef217b19b37b14d47f16e18f83a7974581f33e7adc |

两条远端分支都缺少 snooker-cloth-spot.js。用于本次校验的 bookstark-billiards-3d-1.0.11.zip CRC 完整，三个源码成员与桥输出逐字相同，其他预览所需文件与构建映射核对相符；只从该包取缺失的模块。压缩包 SHA-256 为 c66e0e2177552175b5fbe755a07417f54e8c08d252d1b768bdde026e0beb5780，模块 SHA-256 为 d635d53709798ae91ba9c879854166c51aab89ef38bc15d2f7bc0eb94bd9ed0c。后两项为实测值，备份不提供相应的独立参考散列。

## 2 · 浏览器实测

入口为原始 index.html，按 build.py 的映射在内存提供 vendor、字体、样式，未生成安装包。Playwright 驱动 Chromium 152.0.7977.0、WebGL2 / SwiftShader、移动视口、模拟触控，浏览器发出可信触控事件。不等同于实体触屏或实际 GPU 性能。正式版首轮、六项完整重跑、静音各自日志均无页面错误。一次云电脑重连中断了早期并行测试，未将中断当作通过，后续使用串行复测。

| 项目 | 观察与结论 |
|---|---|
| 触控出杆 | 双人模式、触控调至 5%、点出杆。浏览器产生可信 pointerdown / pointerup；球动时按钮锁定，停止后切到玩家 2 并判 4 分。取消和大幅拖出时收到 pointercancel，均未误击。独立复核还在按钮左边界 x=585 处由 x=588 移至 x=578，实际收到 pointerup 和兼容 click，未出杆。 |
| 撤销与 AI | 触控撤销后，分数从 4 回到 0、轮次回到玩家 1。双人两次出杆后改为大师 AI 再撤销，观察到 AI 从 walk 进入 strike，而非卡在玩家 2。未覆盖终局拒绝撤回的边界。 |
| 切换与超时 | 斯诺克 → 经典 15 子 → 斯诺克。八球双人从 25s 自然倒数至 23s，超时换到玩家 2 的自由球、锁定俯视，重置为 25s。切回斯诺克后解锁并回战术视角。 |
| 到期后切 AI | 仅对一次对手切换事件模拟单调时钟前移 26 秒，在下一次轮询前切为职业 AI，正确判为玩家 1 自由球、无 AI 动作。此项为延迟注入，不是第二次自然超时。 |
| 显示上限 | 独立复核模拟时钟早 8 秒，多次取样仍为 25s；恢复后自然降至 23s。 |
| 相机 | 贴杆、俯视、战术触控及 V 键切换时，唯一激活项与 aria-pressed 相符；自动自由球视角也一致。 |
| 横屏比分 | 667×375 正式版工具栏与比分框重叠 23.99 CSS px，六项候选留 6.02 px。621、667、740、812、844、900 六个宽度下，丢弃重叠风险后实际最小间隙为 6.015625 px。此项只验两个 HUD 元素间距，不代表球桌完全无遮挡。 |
| 静音单独验证 | 在独立 53614ac 上，以浏览器真实 WebAudio 记录节点连接：首次出杆连接总线 1 并创建声源；静音断开 1，重新开局出杆无新声源；恢复开关本身未接回旧总线，下次击球新建总线 3 和声源。独立复核也通过。未验实际扬声器音量、尾音和系统静音。 |

## 3 · 仍需处理

- 战术视角的小屏横屏中，比分板仍遮住远端球堆；正式与六项的 667×375 对照图均可见。应另开分支优化取景或 HUD，保留本次逐字恢复的两份候选。
- 八球超时进入俯视后，截屏出现深色长条遮住部分球桌，外形与场景灯罩吻合。需固定场景验证具体物体及视角遮挡，再单独处理；尚未断定原因。画面未整体验收。
- 未测实体手机、其他浏览器、设备扬声器、冷安装、新离线包、网络异常、长期运行或帧率。无发布结论，不可把六项和静音直接叠加。

## 4 · 复跑

在 dev/billiards-main-check-20261216 所在目录运行。需要 Python 3、Git、Python Playwright 和本机可用的 Chromium。三个 worktree 路径按现有布局示例；输出目录必须不存在。

~~~sh
Q=tools/billiards-3d/tests
python3 "$Q/recover_checkpoint.py" ../billiards-verified-new
python3 "$Q/browser_checkpoint.py" baseline . ../billiards-baseline-new --chromium "$CHROMIUM"
python3 "$Q/browser_checkpoint.py" six ../billiards-first-native-six ../billiards-six-new --chromium "$CHROMIUM"
python3 "$Q/browser_checkpoint.py" mute ../billiards-standalone-mute ../billiards-mute-new --chromium "$CHROMIUM"
~~~

恢复工具只产生经核对的源码快照，不自动写入工作树。浏览器测试逐个运行，日志和 PNG 在各自输出目录，不进入游戏包。baseline 是对照记录而非正式版通过声明。edge 是补充诊断入口，先前并行试跑中断；本报告的小幅出界和显示上限数据来自独立复核而非那次中断。
