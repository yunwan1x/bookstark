# 模拟飞行 · 数据与素材

- Three.js 0.185.1，MIT。随包附完整许可。
- 本项目的可口可乐主题 747-8 为非官方概念涂装。[Coca-Cola 字标矢量文件](https://commons.wikimedia.org/wiki/File:Coca-Cola_logo.svg)取自 Wikimedia Commons，字标及商标归 The Coca-Cola Company 所有。本项目与该公司无合作关系。
- [Airline Pilot Character](https://mint.gg/free-3d-models/airline-pilot-character) 来自 Mint，页面标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。随包内嵌原始机长 GLB，含服装、帽子、色彩、法线和材质纹理。人物由 AI 生成，骨骼、蒙皮、行走、待机和踏步动画由本项目在加载后计算。
- `interior-finishes.webp` 由内置 ImageGen 生成，包含毛织物、皮革、地毯与胡桃木四种表面。法线、粗糙度和环境遮蔽来自纹理亮度的近似计算，金属拉丝与塑料细纹由程序生成。
- 客舱座椅织物、椅背娱乐屏与小桌板、地毯、厨房、行李架、顶灯、舷窗内框、木饰面、候机厅地砖与顶棚、隔断、海岸天空、塔台、廊桥、远机尾翼和车辆表面使用 ImageGen 生成的纹理。机体与地面设施几何、机长运动和镜头由程序渲染。
- 菜单背景、机长视角面框、双座座舱内饰、机库内墙、采光屋顶、环氧地坪、天空环境、云层、香港低空远山、机身漆面、拉丝金属、机翼蒙皮、玻璃幕墙、住宅墙面、屋顶、街区、林地、草地和铺装纹理由内置 ImageGen 生成，转换为 WebP。双座视图取第 04 张设计图作座舱内衬，风挡处显示三维场景，操纵件用 Three.js 建模，主仪表使用实时读数。飞机网格、主仪表、标线、楼群和声效由本项目生成。
- [EOxCloudless](https://cloudless.eox.at) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 使用 [2016 图层](https://eox.at/2017/08/sentinel-2-global-cloudless-mosaic) 的 s2cloudless_3857 瓦片，局部拼接投影并叠加三维机场。历史底图可能缺少新增设施。建筑、街区与植被由程序和纹理补足，没有逐栋对应实景。
- [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). SRTM and GMTED2010 data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data from NOAA. [数据来源说明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。局部重采样，修正孤立的高程尖峰。近岸结合底图估计水陆边界，在机场周围压平地表，并将地景边缘过渡到海面。高程与底图的采集时期不同。
- 机体外形比例参考 [Boeing 747-8 机场规划手册](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/747-8_Rev_D.pdf) 和 [747-8I 概览](https://www.boeing.com/content/dam/boeing/boeingdotcom/company/about_bca/startup/pdf/historical/747-8I_-_passenger.pdf)。机模根据轮廓和参数自行构造。推力曲线、质量、惯量、舵效、气动系数均为模拟估计。
- 香港跑道与坐标参考[香港民航处 AIP AD 2.12–13](https://www.ais.gov.hk/eaip_20261126/2026-11-26-000000/html/eAIP/VH-AD-2-VHHH-en-US.html)。羽田 A 跑道尺寸参考[日本国土交通省](https://www.mlit.go.jp/english/civil_aviation/kuko03.html)，坐标取自 [OurAirports](https://ourairports.com/data/)。只重现示范跑道，航站楼、建筑、跨海桥、船舶、助航设施及灯位为示意。

本工具仅供模拟体验，不能用于现实飞行、训练认证或导航。
