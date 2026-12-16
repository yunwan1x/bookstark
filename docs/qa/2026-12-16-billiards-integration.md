# 3D 台球：六项与静音合流复验 · 2026-12-16

工作分支从 1731de2ab1a75090d8a6b032ccd79d5aeecf99d0 起步。源桥、六项、独立静音的原始候选和各自的校验记录保留，见 [分支验收记录](2026-12-16-billiards.md)。本轮把两项改动合在同一个源桥上，未从备份分支整枝合并。

- 六项 stable patch-id 为 53e52dd1c5af807803dec05ae6977db9769bf709；静音为 7ca38873e738c2651e8fb50ecdb78361707837be。两者分别与原独立候选一致，无合并冲突。
- 合流后的 HTML、CSS、台呢聚光模块与原六项候选逐字相同。合流 app.js 的 SHA-256 为 1477d42e4e0f51b0e3ca1d9fea471afd9f0b680ff3b8bb001711aa99ccead299。
- 两个 ES 模块语法检查通过，git diff --check 无问题。未修改版本号、资源、打包脚本、主程序或工作流。

实际运行 Chromium 152.0.7977.0、WebGL2 / SwiftShader，以移动视口可信触控事件按真实网页入口串行复验，不打包。

| 复验 | 结果 |
|---|---|
| 触控、撤销、AI | 正常击球、触控取消后不击球，撤销将对手罚分 4 恢复到 0；撤销后 AI 再启动并进入 strike。 |
| 玩法、计时、相机 | 两种玩法切换正常；八球自然倒数 25s → 23s，超时转给玩家 2 自由球并切俯视；模拟到期后切 AI，正确先结算玩家 1 自由球。视角按钮状态同步，六组小屏横向尺寸的斯诺克比分与工具栏之间保留间隙。 |
| WebAudio | 第一次出杆建立输出总线，静音断开总线，静音中出杆无新声源，恢复开关不重连旧总线；恢复后首次出杆走新总线。 |
| 输入与计时上限回归 | 触控从按钮左缘内 3 px 向外移 10 px，浏览器收到可信 pointerup 和兼容 click，但未出杆。计时模拟提前 8s 时，连续六次均显示 25s；恢复后自然降至 23s。桌面鼠标按下后移出释放不出杆，正常点击和键盘 Enter 可出杆。 |

三轮均无页面错误。保留本地原始截图和 JSON 日志，未将它们提交进源码。画面遮挡不在本次合流范围；未验实体手机、硬件 GPU、扬声器或冷安装。未生成或发布安装包。


在仓库根目录复跑。先准备 Python Playwright 和可用的 Chromium，设置 CHROMIUM 为可执行文件路径，输出目录必须不存在。

~~~sh
Q=tools/billiards-3d/tests
python3 "$Q/browser_checkpoint.py" six . ./qa-integrated-six --chromium "$CHROMIUM"
python3 "$Q/browser_checkpoint.py" mute . ./qa-integrated-mute --chromium "$CHROMIUM"
python3 "$Q/browser_integrated_regression.py" . ./qa-integrated-regression --chromium "$CHROMIUM"
~~~
