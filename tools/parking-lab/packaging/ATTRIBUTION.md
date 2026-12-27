# 停车练习室 · 车模署名与许可

本工具包使用三份改编后的汽车网格，文末另列城市人物和街景素材。独立 HTML 将它们内嵌，分包版从 assets 目录读取。下文所述的原始 GLB、网格路径和核验文件指制作时的资料。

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

## 道路车流

秦 PLUS DM-i、元 PLUS、海鸥和宋 PLUS DM-i 由程序按车辆截面生成，外观为近似。尺寸参考 [秦 PLUS DM-i](https://www.17vin.com/gonggao/40333/BYD7152WT6HEVC.html)、[元 PLUS](https://www.17vin.com/gonggao/40112/BYD7003BEVA3.html)、[海鸥](https://en.17vin.com/gonggao/447205/BYD7001BEVA3.html)、[宋 PLUS DM-i](https://www.17vin.com/gonggao/39969/BYD6483ST6HEV7.html)的车辆公告资料。实车照片用于对照车身比例，未随游戏分发。轮组沿用工具的轮胎与轮辋系统。

5.26.0 的大众迈腾、宝马 325Li、日产奇骏、长途客车和四轴高栏货车采用程序生成的近似车体。长途客车及高栏货车的两张专用车身材质由 OpenAI 图像生成工具制作，包含模拟的漆面、玻璃、灯具、锁扣和磨损细节，转换为 WebP 后内嵌。车型名称和外观标识用于辨识。未使用车厂提供的工程模型。

## 高速场景

天空使用 Greg Zaal 原摄、Jarod Guest 处理的 [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)。已转为 WebP，依 [CC0](https://polyhaven.com/license) 内嵌。

### 沿途设施与服务大厅

云栖服务区、青岚收费站、站内商品、仪表和导视为虚构练习场景。车流和停车位按上文车型生成，简化网格沿用原车许可。服务区和收费站共用下文的 Microsoft Rocketbox 及 tevy 人物与道具。加油员使用 tevy 的 road-worker（[CC0 1.0](https://tevy.dev/models/)），重新定位、调整骨骼动作与交互点。

木格栅、石材台面与地坪使用 Poly Haven 的 [Teak Veneer](https://polyhaven.com/a/teak_veneer)（Jenelle van Heerden）、[Marble Tiles 02](https://polyhaven.com/a/marble_tiles_02)（Amal Kumar）和 [Marble 01](https://polyhaven.com/a/marble_01)（Rob Tuytel）。源材质采用 [CC0](https://polyhaven.com/license)。本作缩放、转换为 WebP，合并木纹亮度、粗糙度与法线通道，在着色器中调整铺设方向和反光。

站名立体字取自 [Ma Shan Zheng](https://fonts.google.com/specimen/Ma+Shan+Zheng) 的字形轮廓，转为固定文字图形，未附字体文件。版权与许可全文见文末。

建筑和设备造型参考[国道收费站](https://www.360che.com/news/250902/198187.html)、[嘉绍大桥服务区](https://tidenews.com.cn/news.html?id=2821120&source=1)、[汨罗高速服务中心](https://www.gooood.cn/miluo-highway-service-center-china-by-hunan-provincial-communications-planning-survey-design-institute-co-ltd.htm)、[太湖服务区司机之家](https://tidenews.com.cn/news.html?id=3433194)、[湖南高速加油站](https://www.hunantoday.cn/news/xhn/202102/14127836.html)和[广西高速充电站](https://www.meiligaosu.com/h-nd-2851.html)的公开图片。图片仅供造型参考，未打入安装包。

## 车内与街景

停车和高速场景采用 40 张由 ImageGen 生成的材质和纹理，包含座舱内饰、方向盘、车灯、轮毂、混凝土、沥青、绿植与沿街建筑。场景、灯光和驾驶位实时渲染。车辆名称用于辨认模拟车型，本工具未经车辆制造商标定。

## 城市综合训练

「下班接人」沿用上述网格与许可。城市车流的中远景网格源自原车外观。公交车、骑行车辆、备用人物模型、道路、信号灯与部分沿街设施由程序建模。街道构件、店铺、住宅、玻璃幕墙和公交细节使用为此场景生成的五张 ImageGen 材质图集。

交通标志图集取材于[北京市公安局公安交通管理局《图解交通标志线》](https://jtgl.beijing.gov.cn/jgj/lszt/659722/10860935/index.html)，按场景裁切、排版并压缩为 WebP，另绘数字限速牌和路面图例。标志与标线参考[道路交通标志和标线第 2 部分](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=15B1FC09EE1AE92F1A9EC97BA3C9E451)和[道路交通标志和标线第 3 部分](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A9BE85F3DDD0EC531B98C84B3312E240)。路口造型参考合肥的[分向信号灯](https://www.thepaper.cn/newsDetail_forward_34328268)和[可变车道](https://m.thepaper.cn/newsDetail_forward_9266700)，包内未收录报道照片。虚构路线中的路牌尺寸、信号时序、路况与反馈仅供模拟练习。

## 语音教练

本场景的 74 条普通话提示用 Qwen3-TTS-12Hz-1.7B-VoiceDesign 本地合成，采用虚构的语音角色。对白经裁剪、响度调整和压缩后合为单声道 MP3。游戏按时间索引播放，运行时无需语音合成服务。

## 城市驾驶的人物与街道

- Mei、Kenji 及待机、行走和挥手动作来自 Microsoft Rocketbox，经 Rohit Biradar 的 Avatar Studio 整理。本版精简服装、贴图与关键帧，将步行动作转为原地循环并按角色位移播放。
  https://github.com/microsoft/Microsoft-Rocketbox
  https://github.com/memoriesrohit/avatar-studio/tree/main/models
- Microsoft Rocketbox（MIT）另提供 Male_Child_01、Female_Child_01、Male_Adult_10、Female_Adult_05、Female_Adult_08、Security_Male_01、Construction_Male_07、Dog_Beagle_01。转换为 glTF，重命名关节，量化模型和压缩贴图。人物按各自骨架比例共用上述动作。牵犬步态、车门交互和骑姿在本项目中计算。
  https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets
- 驾驶员的身体、发型与服装来自 Mint 的 Chinese Man in Casual Clothes 和 Chinese Woman in Casual Clothes（CC0 1.0）。本项目重建双手与分指网格，修整衣物接缝、法线和材质，制作 21 根骨骼的蒙皮，烘焙环境遮蔽并压缩网格和贴图。上下车、行走、呼吸、转头和车内操作动作由本项目实时计算。车内沿用这两套驾驶员，另做握盘与触键手部、动态安全带和鞋面细节。
  https://mint.gg/free-3d-models/chinese-man-in-casual-clothes
  https://mint.gg/free-3d-models/chinese-woman-in-casual-clothes
  https://creativecommons.org/publicdomain/zero/1.0/
- 驾驶员的头颈网格、成人脸型及闭眼形变来自 MakeHuman Community 的 MPFB 资源（CC0 1.0）。皮肤、眼球、棕色虹膜和眉毛取自 MakeHuman 系统素材包（CC0 1.0）。本项目调整五官、发际线与领口，投射眉毛并合并贴图，将左右眼睑合为 Blink 形态键，按时间控制眨眼。
  https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data
  https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md
  https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
- 街边新增 tevy v1（CC0 1.0）的 a-frame-chalkboard-sign、bakers-awning-stall、potted-red-geranium、step-through-shopping-bicycle、takeaway-coffee-cup 和 parking-pay-station。使用简化层级，合并网格、量化并压缩贴图，调整材质，自制中文菜单和缴费界面。
- tevy（CC0 1.0）提供人物和道具。采用 v1 的 casual-walker、dog-walker、hiker、drink-vending-machine-red、blue-hydrangea、street-food-stall-cart、park-bench、crate-of-apples、bentwood-cafe-chair、round-steel-street-table 和 fire-hydrant 的 LOD1，以及 delivery-scooter、street-gully-grate、anti-slip-manhole-cover、black-steel-street-bollard、traffic-cone 和 street-recycling-bin 的 LOD2。转换网格和贴图，合并静态构件。开发用的 road-worker 保留在源目录。
  https://tevy.dev/docs
  https://tevy.dev/models/
- 本项目重制了售货机的机身、中文标识、立体饮料陈列与价签。配送车使用半透明挡风板，缴费机使用独立屏幕和边框，三种模型均无需折射渲染。
- 远景人群使用上述 Rocketbox 和 tevy 模型的简化网格、共用贴图及动作采样。骑行人物使用 Rocketbox 成人网格与自行车、电动车几何尺寸生成的踏行、停稳和转头姿势。
- 施工路障由 Grab3D 的 Urban Street Kit（CC0 1.0）缩小贴图、简化材质并量化网格。
  https://grab3d.com/kits/urban-street/
- 公交内饰塑料使用 ambientCG 的 [Plastic 004](https://ambientcg.com/view?id=Plastic004)（CC0 1.0）。从 1K JPG 版提取 OpenGL 法线的 X、Y 分量和粗糙度，缩至 384 × 384，按 RGB 顺序打包为 city-polymer.webp。原始底色未使用。
- 公交座椅和地板纹理采用 Poly Haven 的 [Scuba Suede](https://polyhaven.com/a/scuba_suede)（colormass 摄影，Rico Cilliers 处理）与 [Rubber Tiles](https://polyhaven.com/a/rubber_tiles)（Amal Kumar），均为 CC0 1.0。两者经过灰度归一化并压缩到共用的材质纹理。车身与驾驶区造型参考[宇通 U12](https://dk.yutong.com/products/U12.shtml)，未分发厂商图片。
- 沥青纹理来自 Poly Haven（CC0 1.0）。Aerial Asphalt 01（Rob Tuytel）提供 512 像素的修补路面底色，另与 Asphalt 04（Sergej Majboroda 摄影、Jenelle van Heerden 处理）、Road Damaged（Dimitrios Savva）分别转成灰度，合并为一张 768 像素的三通道磨损贴图。两张贴图都转为 WebP。
  https://polyhaven.com/a/aerial_asphalt_01
  https://polyhaven.com/a/asphalt_04
  https://polyhaven.com/a/road_damaged
- 道路边缘的树叶、碎石和沥青表面来自 Amal Kumar 的 [Worn Asphalt](https://polyhaven.com/a/worn_asphalt)，由 Poly Haven 以 CC0 1.0 发布。漫反射纹理以 1024 × 1024 WebP 收录，按路缘距离与原路面混合。
  https://polyhaven.com/license
  https://creativecommons.org/publicdomain/zero/1.0/

## Avatar Studio

MIT License

Copyright (c) 2026 Rohit Biradar

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

# Third-party notices

## Microsoft Rocketbox Avatar Library

The characters in `models/` and their animations are derived from the Microsoft Rocketbox Avatar Library (https://github.com/microsoft/Microsoft-Rocketbox), used under the MIT licence:

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

## Ma Shan Zheng

Copyright 2018 The Ma Shan Zheng Project Authors (https://github.com/googlefonts/mashanzheng)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
