# 3D 台球：斯诺克自选彩球后的母球落袋罚分 · 2026-12-16

基准 `9677fb6`，候选运行源码 `4957428`。只补斯诺克**已经用首碰确定自选彩球**时，母球落袋的罚分下限；没有改碰撞、落袋、复位、回合或 AI 计划。

## 复现与改动

先合法进一红得 1 分。下一杆在中袋旁薄碰黑球，黑球留在台面，只有母球进袋。旧版虽判犯规，却总从 4 分起算，显示 1:4；新版用自选球的分值计算，黑球是 7，比分 1:7。首碰蓝、粉、黑分别罚 5、6、7；黄、绿、棕仍罚 4。同杆如果另有犯规只取较高罚分，不叠加。

[WPBSA 2024–25 第 3 节第 11(a)(vii) 款](https://wpbsa.com/wp-content/uploads/2198_WPBSA-Rulebook-2024-25.pdf#page=30)和[第 10(g) 款](https://wpbsa.com/wp-content/uploads/2198_WPBSA-Rulebook-2024-25.pdf#page=29)规定母球落袋以目标球分值罚分（最低 4），同杆多项犯规取最高罚分。这里沿用游戏「首碰彩球即隐式选择」的约定，不是正式报色。没有首碰时不猜哪颗是目标；固定顺序清彩罚分、自由球、裁判判决、母球的复位方式和八球保持原状。

## 数值对照

18 组 × 4 向 × 30/60/120/240 Hz，分别跑新旧两版真实出杆、碰撞、落袋和计分。288 对中 112 对只调整罚分；其余 176 对仍完全相同。全部物理轨迹、碰撞/音效事件和复位后位置逐值相同。覆盖刚进最后一红或仍有红球、六颗自选彩球、未碰目标、合法蓝球单独入袋、蓝球与母球同落袋、固定清彩和红球要求的原判罚。另重跑 C11 原 288 对自选彩球错落袋、合法进球、末黑等对照，均保留原结果；C10 八球碰库判定的 268 组也保持预期。

## Chromium 实测

Chromium 152 / WebGL2 中，新旧各 56 组定步长的两杆对照，共 112 杆的首碰、落袋、碰撞记录、结算前和复位后球位一致，24 组高值球的比分按预期变化。另用真实触屏连续打两杆：12% 进红后，22% 薄碰黑球、母球独入，新版显示「母球落袋犯规 · 对手获罚分 +7」，旧版为 +4。两版均换手并照旧复位母球；撤销都回到 1:0 和自选彩球阶段。原 C11 的 16 组及真实两杆和撤销均通过。无 JS 错误；没有在实体球台或物理手机上实测。

## Chromium 复跑

需要 Python Playwright 和已安装的 Chromium，用原网页直接预览，无须打包。测试仅摆一次静止球位，真实两杆之间不移动球、不注入进球。

~~~sh
Q=tools/billiards-3d/tests
python3 "$Q/browser_snooker_chosen_color.py" . ./qa-scratch-before --scratch --reference-app 9677fb65df6b317d509f9655b8384967188909aa --chromium "$CHROMIUM"
python3 "$Q/browser_snooker_chosen_color.py" . ./qa-scratch-after --scratch --require-ruling --chromium "$CHROMIUM"
python3 "$Q/browser_snooker_chosen_color.py" . ./qa-chosen-regression --require-ruling --chromium "$CHROMIUM"
~~~
