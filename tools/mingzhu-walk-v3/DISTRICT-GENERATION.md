# 楼群、院内道路与绿化

设计和数据冲突处理遵循[城市生成设计与实施规范](../../docs/mingzhu-walk-city-generation.md)。其他子系统的代码位置、发布前检查和版本记录见[游戏实施入口](CITY-GENERATION-PLAN.md)。

地图保留已有建筑轮廓、道路、专属场馆和入口。未实测的支路、门廊、植物与室内属于游戏设计。华地润园以已收录的楼栋轮廓、楼号和用户指定的 3 栋北向入口为依据。路形和路面材质按游戏通行条件推定。

## 新增街区

先核对[保护名录](../../docs/mingzhu-walk-protected-sites.md)与[专项地图索引](../../docs/mingzhu-walk-site-index.md)。以下步骤只对普通范围采用生成结果。已确认建筑和小区沿用原有整处设计，排除自动门址、场馆候选、院路与绿化重排。写回前比对新旧数据，若保护范围出现非指定变化，保留原记录并调整生成范围。后续单独核图的地点同步登记。

1. 更新底图后，构建一次游戏。运行 `node tests/qa_auto.mjs building-survey` 对照碰撞场景生成门址。检查缺失项，然后运行 `python3 build_v3.py` 更新楼栋数据。
2. `scripts/pack_buildings.py` 按楼名和用途匹配 `src/venue-catalog.json`。缺少的场馆从较大的无名商业建筑中选择，并标记为模拟。主题、立面、家具和互动分别在 `venue-style.js`、`venue-parts.js` 和 `venue-activities.js` 中组合。保留既有专属入口。
3. 运行 `node tests/qa_auto.mjs campus`。测试服务器临时停用上一版院内路网和植物。生成器在原场景中检查建筑、水面、树木、障碍和通道，按入口朝向尝试直路、折线、绕行及相邻落客点之间的连线。无法安全接入时保留原状。
4. 运行 `node qa-auto/check-planting.mjs qa-auto/campus.json`，检查重复道路和树木退距。确认结果后执行下列命令。

```sh
cp qa-auto/campus.json src/assets/campus.json
python3 build_v3.py
node tests/qa_auto.mjs campus-check
node tests/qa_auto.mjs runyuan
node tests/qa_auto.mjs yard-nav,approaches,clearance
node tests/qa_auto.mjs facilities
node tests/qa_auto.mjs facilities mobile
```

## 带大门和围墙的住宅区

华地润园使用 `src/assets/runyuan-wayfinding.json` 的楼门和 `src/assets/runyuan-lanes.json` 的道路控制点。坐标以米为单位，向北为负 Z。门前为步行区域，落客在车道上完成。普通楼宇支路生成器跳过这个区域，以免沿直线穿越围墙。

`zone` 按西、北、东、南排列。`cuts` 给出外部道路 ID 和接入位置。`lanes` 的每行保存连续路段的铺装类型和折线。相交车道必须使用坐标完全一致的公共节点。跨越高架或步道时不要添加车行连接。既有南门西侧人行闸保留步行用途，东侧为车道。新增同类小区时需补录大门、路网接点与中庭保护范围，并在生成脚本中注册。通用支路不需要手填折线。

## 扩充基础材料

`src/core/city-kit.js` 的 lanes 按用途选择连续路段的路面。asphalt 使用沥青纹理，concrete 使用大板伸缩缝，pavers 使用错缝砖。铺装不改变通行权限。指定路面优先于街区默认方案。

planting 定义树种、下层灌木、冠高范围与组团数量。相同 220 米网格和用途共享主树种，坐标种子控制局部差异。植栽点与新车道中心线至少相隔 4.05 米。道路和树池按分区合并网格，树木使用共享模型与远近分级。只改树种组合或材质时重新构建即可。道路、门址或障碍位置改变时重新生成并检查通行。

### 院路与全区路网的衔接

重算普通院路后运行 `node infill/fit-yards.mjs qa-auto/campus.json`。只对编号和原路径都匹配的普通院路应用已复核的控制点修正，保留共用节点，并去掉离新车道中心线不到 4.05 米的程序植栽点。运行 `node qa-auto/check-planting.mjs qa-auto/campus.json` 后才把数据合入 `src/assets/campus.json`。新场地仍需用 `node tests/qa_auto.mjs campus-check` 做整车净空检查。若检测失败，`node tests/qa_auto.mjs yard-clearance` 将候选路径写到测试目录供核对，不直接改地图。

## 地面路、高架和交通信号

1. 地理源变动时，先用 `infill/road_evidence.py` 将配准后的 OSM 属性、公交站、院路、路边设施、建筑轮廓与分幅关系写入离线索引。随后运行 `pack_streets.compile_sections`，一次处理精细区、外围、可导航桥隧。车道数按道路分幅计，机动车与两侧慢行空间分开计数。已有中心线不改。已有标注优先，按道路等级、用地和同向连续邻段补齐缺项。游戏采用每车道约 3.25 米作为普通道路的目标间距，缺少约 2.94 米可用宽度时减道，院路、小路与实测道路另行判断。保护区内保持原宽。卫星地表仅作区域环境线索，未从照片识别车道。
2. city-kit.js 的 streetProfile 以道路类型和名称选材，无名路使用稳定编号。扩充 tracks、灯具、树种和分隔设施时保留已有选项 ID。单中心线使用对向黄线，同向白线。只有独立双幅之间有净空时才建硬隔离。绿化、透空护栏和水泥护栏都由 road-gardens.js 生成，碰撞与可见宽度一致。street-sections.js 按 48 米网格加载，骑行道绕过共享停车位。临街店面继续使用原有商业数据。
3. 新增信号路口时，在对应区的 junctions 提供各进口停止线的 x、z、向外角、道路宽、进口宽、杆位横向偏移、相位轴、街名和标线位。轴 0 和 1 分时放行，标线位 1 为过街，2 为停止线和导向。仅真实相接的地面进口成组，高架投影交叉与普通路段不布灯。junctionExits 对出口方向和路面作两次检查，信号箭头、地面导向和指路牌复用结果。车型方向灯与非机动车灯复用轴相位，不表示单独左转放行。
4. 立交使用 transport.decks 的三维折线。只把校验过接地点的 access 项加入车行图。桥面方向和车道数量来自桥宽和地图属性。立交节点按 x、z 和高度去重，匝道落地再与普通道路衔接。
5. 构建后运行 node tests/qa_auto.mjs signals、node tests/qa_auto.mjs sections、node tests/qa_auto.mjs clearance、node tests/qa_auto.mjs campus-check 和 node tests/qa_auto.mjs runyuan，分别检查路口状态、骑行道与匝道、交通净空、院内通行和润园三门到 3 栋。街道设计预览见 qa-auto/street-design.html。

过街候行区和行人沿路缘折返的范围来自 intersection-life.js 的 reserveCrossings。修改过街槽位或过街时序时，检查 node tests/qa_auto.mjs clearance 输出中的 crossing 采样，确保两个方向的等灯、过街、靠边步行路径都留空。node tests/qa_auto.mjs wait-signal 测试自动前往等车灯后保持路线并起步。node qa-auto/street-rules.mjs 单独检查道路样式和不同高度的路网。

## 3.115.0 分区与商业

从游戏目录运行 `bash infill/rebuild.sh`。数据与依赖见 [补图说明](infill/README.md)。脚本先按冻结底图重算地面、远景与交通，再用不带上一轮院路的浏览器场景采集门址，最后重算院路和植物。禁止把已补图的版本当作原始几何重复叠加。

`infill/zones.py` 读取用地、停车用地、信号及站点候选。`infill/blocks.py` 汇合已知用地、道路和楼门，先剔除专项场地及小区，再输出分区、地面车位和路口配置。没有区域边界的小区按已有院路外包范围或入口周围 85 米保守避让。站点候选尚未自动接入公交班次。原始 GIS 和逐铺商品表均无需分发给浏览器。

`assets/blocks.json` 第 14 列可省略。绝对值为分区编号加一，负值还允许沿街商业。受保护门址保持原行。分区模块由 `district-mods.js` 提供，街道、楼门、绿化和车流共用。商铺用 `tenants.js` 生成。已有餐饮菜单、普通商品和玩具各保留对应购买逻辑。商品新增时沿用原有编号顺序，新增业态同步补入适用分区或商场楼层及陈列样式。

## 3.116.0 高架、高速和收费广场

输入由 infill/guide-data.py 从安徽 OSM 快照提取。445 条道路有编号、收费或限制字段。按道路类型统计已有车道数和限速标签，用中位数估计支架样式与预告距离。高速主路有车道数的样本 162 段，有限速值的仅 14 段。禁止把样本默认速度画成实测限速。通过有向匝道追溯分流，在路网切段处累计里程，遇另一处分流停止向上游延伸。标志颜色、支架与灯架从同一路廊的样式集合取值。预告距离参考[浙江城市快速路指路标志样例](https://gat.zj.gov.cn/module/download/downfile.jsp?classid=0&filename=8f37b0e36bce404a9c67c3b353744c60.pdf#page=46)，按可用距离逐级缩短，不能依照直线距离写预告牌。该样例用于游戏排布。

在原始路网上判断收费点连接高速的方向。区域内 14 个点对应 7 组站名，只有 6 个点能在 2.8 米内匹配已接入车行图的单向高速匝道。未匹配的点保留作核对。仅有 toll=yes 的路段不能单独生成收费设施。

| 站点 | 样本依据 | 游戏进 / 出 | 约束 |
|---|---|---|---|
| 金寨路 | [2020 年入口开放样本](https://ah.people.com.cn/n2/2020/0102/c358428-33681508.html)和[实拍](https://union.china.com.cn/zhuanti/txt/2020-02/24/content_41070178.html)。入口以客车 ETC、货车 ETC 和混合车道组合，出口 9 条为模拟值 | 6 / 9 | 沿用原有 107 米站棚轴线和接坡，调整柱位、岛宽和站名 |
| 包河大道 | [合肥绕城高速报道与实拍](https://union.china.com.cn/zhuanti/txt/2020-02/24/content_41070178.html)，按 8 / 12 试排 | 6 / 10 | 建筑紧邻入口一侧，两个方向共用中间余地，出站前还需避开相邻线路 |
| 集贤路 | [央广网 2018 年开通报道](https://www.cnr.cn/ah/news/20180305/t20180305_524153648.shtml)，分离式，8 / 12 | 8 / 9 | 出口两侧有建筑和并行匝道 |

- 参数参考[交通运输部公路线形资料](https://xxgk.mot.gov.cn/2020/jigou/glj/202006/P020230330590791909604.pdf#page=94)、[收费设施设计资料](https://xxgk.mot.gov.cn/jigou/glj/202006/P020240607561289002584.pdf#page=33)和[地方技术指南中的岛宽样例](https://jtj.cq.gov.cn/zwgk_240/zfxxgkml/gggs/tzgg/202501/W020250121648275913143.pdf#page=56)。游戏采用 3.5 米 ETC、3.2 米混合、4.5 米加宽通道、0.5 米路肩，收费岛按 2.2、2.0、1.8 米顺序试排。地形、安装位置和外观为近似表达。照片仅作造型参考。
- expressway-kit.js 的站点剖面间隔 3 米。连续渐变段按原道路折线投影，罩棚沿站名和站点编号复用样式。广场路面、标线、车道分配、分隔岛碰撞共用剖面。车流每车使用稳定的选道值，沿行程不重新抽签。自动驾驶在站内减速至约 19.4 公里每小时，手动油门不受这个模拟速度限制。
- QA 使用站前后真实路网，六个方向逐个自动驾驶。逐车道每 0.5 米纵向采样，另抽左、中、右各一条实驾。键盘、触屏用独立浏览器会话。测试仪表和分流路牌时检查三个气象时段。效果图由游戏相机直接渲染，TOLLS_ONLY=1 可单独导出站点正面与俯视图。新增站点要再查相邻桥梁、全幅净空和素材的时间，不得把本批车道数当作全国默认值。
