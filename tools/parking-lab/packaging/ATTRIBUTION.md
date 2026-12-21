# 停车练习室 · 车模署名与许可

本工具包使用三份改编后的网格。独立 HTML 将它们内嵌，分包版从 assets 目录读取。下文所述的原始 GLB、网格路径和核验文件指制作时的资料。

## 大众与日产原始车模

制作时使用的两份 GLB 源自 [AllenAI Objaverse](https://huggingface.co/datasets/allenai/objaverse) 保存的 Sketchfab 文件，未改动。GLB 内嵌署名和 Sketchfab 作品记录均标注 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。分发时请保留作品与作者署名、来源和许可链接，说明实际改动。品牌与型号仅用于识别，不代表车厂或作者认可本工具。

## 大众高尔夫 8

[GOLF](https://sketchfab.com/3d-models/golf-ed0c8161a9704f33b600993925610da0)，作者 [Itz_Henry](https://sketchfab.com/Itz_Henry)（现 [Velocita / Velocita245](https://sketchfab.com/Velocita245)），[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[存档原件](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-121/ed0c8161a9704f33b600993925610da0.glb)

原作者介绍写明 MK8，未指定具体年款。车头朝 GLB −Z。含镜外包尺寸按长、宽、高依次为 15.2923、7.5401、5.1847 个模型单位。原始几何 232,364 个三角形，235,221 条法线。

## 日产 Sentra B17

[Nissan Sentra B17](https://sketchfab.com/3d-models/nissan-sentra-b17-4e261bd2d93a438ebdabf8cc6b41cf58)，作者 [Davidson](https://sketchfab.com/a0930582398)（现 [Davidson741](https://sketchfab.com/Davidson741)），[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[存档原件](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-071/4e261bd2d93a438ebdabf8cc6b41cf58.glb)

原作品标注 B17，未指定具体年款。车头朝 GLB −X。含镜外包尺寸按长、宽、高依次为 4.5910、2.0253、1.4685 个模型单位。原始几何 311,211 个三角形，181,382 条法线。

## 核验记录

两车均已在 Blender 中导入并渲染。两个模型均未发现缺少 NORMAL 的图元、非有限法线或长度偏离 1 超过 0.001 的法线。每件原始文件配套的 .meta.json 包含 SHA-256、内嵌署名和几何检查数据，.txt 包含 Blender 坐标系中的零件外包尺寸，.png 为预览。原始模型量测仅供图形适配，车辆行驶使用独立的实车尺寸与转向参数。

## 小米 SU7 Max

[2024 Xiaomi SU7 Max](https://sketchfab.com/3d-models/2024-xiaomi-su7-max-db30dd1e254243b4ba002c6ce65df052) 由 [Ddiaz Design](https://sketchfab.com/ddiaz-design) 提供。保留 GLB 中的 CC BY-NC-SA 4.0 署名，适用[署名、非商业使用、相同方式共享 4.0 国际许可](https://creativecommons.org/licenses/by-nc-sa/4.0/)。[GLB 文件来源](https://github.com/jiaxiantao/3d-car-viewing/blob/main/public/models/market/2024_xiaomi_su7_max.glb)。车头朝 GLB +Z。

## 程序内使用的网格

本项目按原作对应许可发布三份改编网格。mods/su7.bin 采用 CC BY-NC-SA 4.0，mods/b17.bin 与 mods/golf.bin 采用 CC BY 4.0。已做尺寸归一、车身减面、删除原轮组、简化内饰与部分装饰、重设表面材质与车色，并配上适用于模拟的可转向轮组和虚构车牌。三辆车的外观均非厂家工程模型。小米模型仅供非商业用途。使用作品时保留作者、作品链接、改编说明及相应许可。上述许可未表示车辆制造商认可本项目。

## 高速场景

天空使用 Greg Zaal 原摄、Jarod Guest 处理的 [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)。已转为 WebP，依 [CC0](https://polyhaven.com/license) 内嵌。

## 车内与街景

停车和高速场景采用 40 张由 ImageGen 生成的材质和纹理，包含座舱内饰、方向盘、车灯、轮毂、混凝土、沥青、绿植与沿街建筑。场景、灯光和驾驶位实时渲染。车辆名称用于辨认模拟车型，本工具未经车辆制造商标定。

## 城市综合训练

「下班接人」沿用上述网格与许可。城市车流使用原车外观，并由相同几何生成中远景网格。独立 HTML 将资源内嵌，分包 ZIP 将相同资源存于 assets 目录。公交车、道路、信号灯与沿街设施由程序建模。街道构件、店铺、住宅、玻璃幕墙、行人面部和公交细节使用为此场景生成的六张 ImageGen 材质图集。

交通标志图集取材于[北京市公安局公安交通管理局《图解交通标志线》](https://jtgl.beijing.gov.cn/jgj/lszt/659722/10860935/index.html)，按场景裁切、排版并压缩为 WebP，另绘数字限速牌和路面图例。标志与标线参考[道路交通标志和标线第 2 部分](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=15B1FC09EE1AE92F1A9EC97BA3C9E451)和[道路交通标志和标线第 3 部分](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A9BE85F3DDD0EC531B98C84B3312E240)。路口造型参考合肥的[分向信号灯](https://www.thepaper.cn/newsDetail_forward_34328268)和[可变车道](https://m.thepaper.cn/newsDetail_forward_9266700)，包内未收录报道照片。虚构路线中的路牌尺寸、信号时序、路况与反馈仅供模拟练习。

## 语音教练

本场景的 74 条普通话提示用 Qwen3-TTS-12Hz-1.7B-VoiceDesign 本地合成，采用虚构的语音角色。对白经裁剪、响度调整和压缩后合为单声道 MP3。游戏按时间索引播放，运行时无需语音合成服务。
