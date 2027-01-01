# 模拟飞行 · 数据与素材

- `dusk-horizon.webp` 来自 Poly Haven [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky)，Sergej Majboroda 摄影，Jarod Guest 处理纯天空版本，依照 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 使用。保留上半球，调整方位，分离日轮并将 4K 辐射度图转换为离线 WebP。天空和机场方位是场景设定。
- Three.js 0.185.1，MIT。随包附完整许可。
- `home-a380.webp` 是本项目机库内 A380-800 默认涂装的离线渲染图。首页用它预览机型和涂装，实际机场、时刻与天气由飞行计划决定。
- `shuttle-detail.webp` 由内置 ImageGen 为远机位摆渡车原创生成并转换为 WebP。图集包含轮胎与钢轮圈、灯组、检修门和防滑踏板。车漆颜色、粗糙度、板缝和雨珠由程序生成。
- 0.5.10 的 `landside-facades.webp` 是使用内置 ImageGen 原创的机场建筑立面图集，含酒店、办公楼、停车楼和玻璃幕墙。行李提取厅的梁、灯槽和地面分区参考[香港机场旅行实拍](https://note.com/ao_hauoli2525/n/nda4f81b8c32c)及[行李转盘照片](https://www.aeropuertos.net/aeropuerto-de-hong-kong/)，这两张照片未打包。航站楼为虚构布局。
- 0.5.9 的 `vehicle-optics.webp` 与 `street-trees.webp` 由内置 ImageGen 生成，分别用于灯具、车轮与格栅，以及护墙外树带。车辆为程序建模，外观参考[香港的士照片](https://commons.wikimedia.org/wiki/File:HK_Toyota_Comfort_Red_Taxi.jpg)，未嵌入参考照片。车牌和线路为模拟数据。
- 0.5.8 的 `terminal-finishes.webp` 与 `terminal-displays.webp` 由内置 ImageGen 生成，分别用于橡木、磨石、织物、拉丝钢的表面采样，以及商品、餐牌、目的地与绿植灯箱。货品和风景属于模拟画面。旅客流程参考[香港机场入境指引](https://www.hongkongairport.com/en/passenger-guide/arrivals/)与[羽田机场交通指引](https://www.tokyo-haneda.com/en/access/train/index.html)，示范楼的平面布局由项目自行设计。
- 0.5.7 新增的 `terminal-stone.webp` 为 ImageGen 生成的浅色水磨石纹理。楼体造型参考 [Foster + Partners 的香港国际机场项目](https://www.fosterandpartners.com/projects/hong-kong-international-airport/)和[香港国际机场相片库](https://www.hongkongairport.com/en/media-centre/gallery/photos.page)。这些建筑照片仅用于观察，未收入素材。香港与羽田的登机厅均为模拟器自行设计的示范空间。
- 空客机体外形与起落架尺寸参考 [Airbus A380](https://www.airbus.com/en/products-services/commercial-aircraft/passenger-aircraft/a380) 和 [A380 机场规划手册](https://www.airbus.com/sites/default/files/2021-11/Airbus-Aircraft-AC-A380.pdf)，涉及 2-2-0、2-5-0 与 7-2-0 等章节。模型在 Three.js 中自行构造，动力、控制律、驾驶舱、舱门站位、客舱设施和行走路径经过简化。模拟器沿用通用飞管与操纵逻辑。
- 品牌涂装由模拟器组合图形、文字和色带，属于非官方创意方案。37 个矢量图形源自 [Simple Icons v16.41.0](https://github.com/simple-icons/simple-icons/tree/16.41.0/icons) 的同名 SVG，依据 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 使用。已转为 Canvas 路径，用于机身、尾翼、发动机及菜单，部分图形裁切或重新配色。另有品牌采用系统字体排印名称。所有品牌与商标的权利归原权利人，未声称得到品牌方或制造商认可、授权或赞助。
- 本项目的可口可乐主题飞机 为非官方概念涂装。[Coca-Cola 字标矢量文件](https://commons.wikimedia.org/wiki/File:Coca-Cola_logo.svg)取自 Wikimedia Commons，字标及商标归 The Coca-Cola Company 所有。本项目与该公司无合作关系。
- [Airline Pilot Character](https://mint.gg/free-3d-models/airline-pilot-character) 来自 Mint，页面标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。原始机长 GLB 随源码提供。离线工具使用保留全部三角形的压缩网格与 WebP 色彩、法线和材质贴图。
- 其余八个模型同样来自 [Mint 人物库](https://mint.gg/free-3d-everyday-people-models)，页面标注 CC0 1.0。原始模型分别为[chinese-woman-in-casual-clothes](https://mint.gg/free-3d-models/chinese-woman-in-casual-clothes)、[realistic-young-asian-man](https://mint.gg/free-3d-models/realistic-young-asian-man)、[realistic-bearded-man](https://mint.gg/free-3d-models/realistic-bearded-man)、[realistic-middle-aged-woman](https://mint.gg/free-3d-models/realistic-middle-aged-woman)、[chinese-man-in-casual-clothes](https://mint.gg/free-3d-models/chinese-man-in-casual-clothes)、[woman-in-casual-clothes](https://mint.gg/free-3d-models/woman-in-casual-clothes)、[man-in-business-suit](https://mint.gg/free-3d-models/man-in-business-suit)、[realistic-woman](https://mint.gg/free-3d-models/realistic-woman)。人物为 AI 生成的静态模型。项目另外实现了蒙皮、动作、行李和登机牌。人物面部细节贴图由 ImageGen 根据这些模型的正交视图生成，固定在各自头部的表面。
- 航站楼参考[香港国际机场候机厅](https://commons.wikimedia.org/wiki/File:Hong_Kong_Airport_boarding_area.jpg)、[羽田机场 3 号航站楼](https://commons.wikimedia.org/wiki/File:202309_Boarding_Area_of_Haneda_Airport_T3.jpg)、[TIANYI 廊桥](https://www.tianyi-gse.com/passenger-boarding-bridge-telescope-tunnel.html)和[中集天达登机桥](https://www.cimc-tianda.com/Business/info_itemid_53_lcid_22.html)。采用自行设计的示范登机区与登机路线。咖啡厅和免税店深处的内景贴图由内置 ImageGen 生成，店面、柜台、座椅和廊桥为三维模型。
- `interior-finishes.webp` 由内置 ImageGen 生成，包含毛织物、皮革、地毯与胡桃木四种表面。法线、粗糙度和环境遮蔽来自纹理亮度的近似计算，金属拉丝与塑料细纹由程序生成。
- 客舱座椅织物、椅背娱乐屏与小桌板、地毯、厨房、行李架、顶灯、舷窗内框、木饰面、候机厅地砖与顶棚、隔断、海岸天空、塔台、廊桥、远机尾翼和车辆表面使用 ImageGen 生成的纹理。机体与地面设施几何、机长运动和镜头由程序渲染。
- 菜单背景、机长视角面框、双座座舱内饰、机库内墙、维修柜与工位（workshop.webp）、采光屋顶、环氧地坪、天空环境、云层、香港低空远山、机身漆面、拉丝金属、机翼蒙皮、玻璃幕墙、住宅墙面、屋顶、街区、林地、草地和铺装纹理由内置 ImageGen 生成，转换为 WebP。双座视图取第 04 张设计图作座舱内衬，风挡处显示三维场景，操纵件用 Three.js 建模，主仪表使用实时读数。飞机网格、主仪表、标线、楼群和声效由本项目生成。
- [EOxCloudless](https://cloudless.eox.at) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 使用 [2016 图层](https://eox.at/2017/08/sentinel-2-global-cloudless-mosaic) 的 s2cloudless_3857 瓦片，局部拼接投影并叠加三维机场。历史底图可能缺少新增设施。建筑、街区与植被由程序和纹理补足，没有逐栋对应实景。
- [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). SRTM and GMTED2010 data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data from NOAA. [数据来源说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。局部重采样，修正孤立的高程尖峰。近岸结合底图估计水陆边界，在机场周围压平地表，并将地景边缘过渡到海面。高程与底图的采集时期不同。
- 机体外形比例参考 [Boeing 747-8 机场规划手册](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/747-8_Rev_D.pdf) 和 [747-8I 概览](https://www.boeing.com/content/dam/boeing/boeingdotcom/company/about_bca/startup/pdf/historical/747-8I_-_passenger.pdf)。机模根据轮廓和参数自行构造。推力曲线、质量、惯量、舵效、气动系数均为模拟估计。
- 香港跑道与坐标参考[香港民航处 AIP AD 2.12–13](https://www.ais.gov.hk/eaip_20261126/2026-11-26-000000/html/eAIP/VH-AD-2-VHHH-en-US.html)。羽田 A 跑道尺寸参考[日本国土交通省](https://www.mlit.go.jp/english/civil_aviation/kuko03.html)，坐标取自 [OurAirports](https://ourairports.com/data/)。只重现示范跑道，航站楼、建筑、跨海桥、船舶、助航设施及灯位为示意。

本工具仅供模拟体验，不能用于现实飞行、训练认证或导航。

## 0.6.4 世界视角素材

- 地表来自 NASA Earth Observatory 的 [Blue Marble Next Generation with Topography](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/) 2004 年 7 月合成图。Blue Marble data courtesy of Reto Stöckli (NASA/GSFC). 影像经过重采样与 WebP 转码。海洋颜色、大气散射和高光由着色器计算。
- 夜间灯光强度取自 NASA Earth Observatory 的 [Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) 全球合成图。NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. 仅保留亮度参考通道，近景灯点为模拟效果。
- 云层由 [NASA/Goddard Space Flight Center Scientific Visualization Studio](https://svs.gsfc.nasa.gov/3615/) 匹配的有云、无云全球图估算。Blue Marble data courtesy of Reto Stöckli (NASA/GSFC) and NASA’s Earth Observatory. 这些历史合成图不代表实时天气。
- 珠江口及九座城市的局部图集使用下列 EOxCloudless 2016 影像，按地理坐标裁剪、拼接并转码为 WebP。城市快捷位置为近似中心，供模拟观察使用。

## 全球地景

- 影像来自 [EOX 地图服务](https://maps.eox.at/) 的 [EOxCloudless](https://cloudless.eox.at/) 2016 图层，署名与 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可见上文。离线瓦片已转码为 WebP。
- 高程来自 [AWS 托管的 Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)，采用 Terrarium 编码。[各地区来源与许可](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)随瓦片覆盖范围而异。模拟器将负高程置零，离线包还对高程取区域均值并按平方根量化为 8 位。地形只适合远景展示，不能用于导航。
- 美国 3DEP（原 NED）及全球 GMTED2010、SRTM 数据由美国地质调查局（USGS）提供。全球 ETOPO1 来自美国商务部国家海洋和大气管理局（DOC/NOAA/NESDIS/NCEI）。这些美国政府资料在美国境内不受版权保护。对数据的处理与模拟结果不代表这些机构的认可。
- ArcticDEM 使用 DigitalGlobe, Inc. 的影像制作，获美国国家科学基金会项目 1043681、1559691、1542736 资助。加拿大数据依据 Open Government Licence – Canada 授权。墨西哥数据来自 INEGI，Continental relief，2016。
- 欧洲 EU-DEM 使用欧盟资助的 Copernicus 数据和信息制作。奥地利数据 © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich。挪威数据 © Kartverket。英国数据 © Environment Agency，2015 年版权及／或数据库权利，保留所有权利。
- 澳大利亚数据 © Commonwealth of Australia (Geoscience Australia) 2017。新西兰数据 © 2011 Crown copyright，Land Information New Zealand 与新西兰政府，保留所有权利。
