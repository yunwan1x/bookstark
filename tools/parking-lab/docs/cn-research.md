# 停车练习室 · 六款中国车型的参数依据

尺寸单位为 mm，转弯半径单位为 m。宽度按车型参数表的车身宽度，外后视镜另计。各车采用所列年款的标配轮胎。前后悬均可与轴距相加，复算出表中车长。17VIN 是车辆公告信息的第三方转载库，下面列出的型号用于核对几何尺寸，不能据此确定某辆实车的具体配置。

| 车型与配置 | 长 × 宽 × 高 | 轴距 | 前 / 后轮距 | 前 / 后悬 | 前后胎规格 | 公开的最小转弯半径 | 公开转向比 | 单侧限位 |
|---|---:|---:|---:|---:|---|---|---|---|
| 小米 SU7 Max 2024 款 四驱超长续航高阶智驾版 | 4997 × 1963 × 1440 | 3000 | 1693 / 1699 | 975 / 1022 | 245/45 R19 | 5.7 | 未核实 | 未核实 |
| 比亚迪 海豹 2025 款 650 智驾版 | 4800 × 1875 × 1460 | 2920 | 1620 / 1625 | 885 / 995 | 235/45 R19 | 5.7 | 未核实 | 未核实 |
| 比亚迪 海豹 DM-i 2023 款 1.5T 121 km 尊荣型 | 4980 × 1890 × 1495 | 2900 | 1640 / 1650 | 970 / 1110 | 225/50 R18 | 5.6 | 未核实 | 未核实 |
| 蔚来 ET5 2025 款 75 kWh 三厢版 | 4790 × 1960 × 1499 | 2888 | 1685 / 1685 | 897 / 1005 | 245/45 R19 | 国内该款未核实 | 未核实 | 未核实 |
| 理想 L6 2025 款 Pro 智能焕新版 | 4925 × 1960 × 1735 | 2920 | 1696 / 1704 | 960 / 1045 | 255/50 R20 | 5.9 | 未核实 | 未核实 |
| 小鹏 MONA M03 2024 款 620 超长续航版 | 4780 × 1896 × 1445 | 2815 | 1628 / 1628 | 916 / 1049 | 215/50 R18 | 5.3 | 14.2∶1 | 1.35 圈，即 486° |

## 使用与验收边界

公开参数页未标明半径的测量点。低速刚性无侧滑模型可假设半径测到外侧前轮接地点中心，此时后轴中点的半径为 `sqrt(公开半径² − 轴距²) − 前轮距/2`，各项统一用米。车角、轮胎外沿、后视镜的扫掠范围须分别计算。该假设适合教学估算，实车标定还需了解测试方法、轮胎状态和控制系统版本。

对小鹏，若把公开的 14.2∶1 简化为全程固定的方向盘角度与等效前轮角度之比，单侧打满时等效前轮角为 34.23°，算得外前轮中心半径约 5.70 m。该结果与公布的 5.3 m 有差异，不能同时把三个参数当成同一固定比模型的精确约束。对其余车辆，从半径及设定的方向盘行程反推的转向比仅为模拟值。

## 参数来源与外观参照

### 小米 SU7 Max

- [小米原厂配置表第 1 页](https://s1.xiaomiev.com/activity-outer-assets/0328/env/SU7%E5%8F%82%E6%95%B0%E9%85%8D%E7%BD%AE%E8%A1%A8328.pdf#page=1)列出车身尺寸、轴距及最小转弯半径。[第 3 页](https://s1.xiaomiev.com/activity-outer-assets/0328/env/SU7%E5%8F%82%E6%95%B0%E9%85%8D%E7%BD%AE%E8%A1%A8328.pdf#page=3)确认标配 19 英寸普利司通 TURANZA 6。选装 20 或 21 英寸时后胎宽度为 265 mm。
- [XMA7000MBEVA1 公告转载](https://www.17vin.com/gonggao/434466/XMA7000MBEVA1.html)核对前后悬、轮距和可选轮胎。[汽车之家车型页](https://car.autohome.com.cn/config/spec/65768.html)核对年款和配置。
- [快科技对同年 Max 创始版的测评](https://news.mydrivers.com/1/978/978363_5.htm)记录了方向盘从左限位到右限位约 2.4 圈。按左右对称折算单侧 432°，仅供同代车型参考。

### 比亚迪 海豹

- [中关村在线车型参数](https://detail.zol.com.cn/2121/2120153/param.shtml)核对 650 智驾版车身、轴距、轮距和半径。[BYD7006BEVA10 公告转载](https://www.17vin.com/gonggao/427066/BYD7006BEVA10.html)核对前后悬与轮距。[58 汽车](https://product.58che.com/compare/pic/278417.html)核对前后胎规格。
- [同款前脸](https://www.autohome.com.cn/cars/imgs-6394-69393-1-x/10301998.html)与[同年 650 智航版后视图](https://en.guazi.com/products/byd-seal-2025-00l-gray-11299km-at-5-seats-2mpw3m45lp.html)用于手工构建上挑式头灯、波纹灯带和点阵尾灯。

### 比亚迪 海豹 DM-i

- [尊荣型配置](https://detail.zol.com.cn/1966/1965620/param.shtml)与 [BYD7151YT6HEV 公告转载](https://www.17vin.com/gonggao/40300/BYD7151YT6HEV.html)用于核对尺寸、轮距、悬长、整备质量及轮胎。设定单侧转向行程 540°，将 5.6 m 视作外前轮中心半径。默认驾驶员眼高 1.18 m，可在座椅面板调整。
- 太平洋汽车同年款同配置的[亚特兰蒂斯灰前侧](https://price.pcauto.com.cn/cars/image/7945646-1-m124681-o1.html)、[正侧](https://price.pcauto.com.cn/cars/image/7945649-1-m124681-o1.html)、[后侧](https://price.pcauto.com.cn/cars/image/7945650-1-m124681-o1.html)、[尾部](https://price.pcauto.com.cn/cars/image/7945651-1-m124681-o1.html)与[轮毂](https://price.pcauto.com.cn/cars/image/7945680-1-m124681-o1.html)用于校对轮廓、灯具、开口和轮辐。根据[小型新能源汽车号牌式样](https://www.gov.cn/gbgl/96437cb5792e4663a586349eddb82c9b/files/dd59cd2ad92740669ce2d56d1d483c5f.pdf#page=23)将前后号牌设为 480 × 140 mm。
- 车顶外轮廓以同款灰车正侧照片（7945649）为参考：按前后轮心找正、等比缩放，分别比较前风挡上缘的抬升、顶点、后部落弧与侧窗上沿漆面留边，不把亮饰条的反光算作漆面。只调整车顶和窗框的曲面衔接，维持公称高度 1.495 m、固定前围和下车身。对应的投影回归见 `tests/sealdmi-roof.test.mjs`；照片只约束这个视角的可见比例，不能测得钣金厚度或别的视角精度。
- 后侧窗分别参照上述灰色正侧与同款[红色左侧](https://price.pcauto.com.cn/cars/image/7915437-1-m124681-o1.html)、[红色右侧](https://price.pcauto.com.cn/cars/image/7915433-1-m124681-o1.html)。用延续到后门缝的实线定位窗间斜分隔，不取玻璃里的反射线。三张照片一致支持下端应略向车头移；上端不直接取易受反光干扰的角点。沿三张实拍的真实闭合斜缝在三个固定高度取水平截线，按共同范围把外饰缝上段略向车尾修正。新修正在窗脚处平滑收敛，不动窗脚、窗台、后窗尖或已标定的车顶。同款灰右、红左侧拍的玻璃上只见一道窄暗缝；红右侧中部受反光遮盖，下段仍可见，灰色右后斜拍也未见宽的外置黑柱。仅收窄外部装饰，不挖掉玻璃；这是成像外观校对，不是车门截面尺寸。
- 窗下沿另按黑框到门漆的实体交界复核：对齐两轮中心，统一到 500 像素轴距后，从前轴后 40% 到后轴的 11 个站位，原可见边缘比三张实拍的中值低约 7–10 像素。改窗玻璃的下沿、下亮饰、相接的上门皮和后门接缝，不动顶弧、原前围、下车身或镜头；两头向原窗角收敛。
- 前挡上沿参照[灰车前侧 7945646](https://price.pcauto.com.cn/cars/image/7945646-1-m124681-o1.html)及同配置[魅影红前侧 9004834](https://www.autohome.com.cn/cars/imgs-6394-64470-1-x/9004834.html)：玻璃和天窗之间能看见一道与车漆相接的横框，摄像头黑罩则在风挡背后。漆面卷边连续接到后方原有的不透明边，恢复正前与前斜能看到的车漆带；暗边材料、外侧接缝的前后位置、内天窗与前挡玻璃不改。这里的可见宽度以约定的展厅视角比较，不是实车钣金尺寸。
- [红棕与米白座舱](https://price.pcauto.com.cn/cars/image/7772700-1-m124681-o1.html)、[方向盘](https://price.pcauto.com.cn/cars/image/7772703-1-m124681-o1.html)、[仪表](https://price.pcauto.com.cn/cars/image/7772710-1-m124681-o1.html)、[换挡区](https://price.pcauto.com.cn/cars/image/7772741-1-m124681-o1.html)、[车门按键](https://price.pcauto.com.cn/cars/image/7772770-1-m124681-o1.html)和[后排头枕](https://price.pcauto.com.cn/cars/image/7772754-1-m124681-o1.html)用于调整驾驶视角和内饰。训练界面保留转角读数和辅助图，轮端功率依据 1890 kg 整备质量、行驶坡度、车速和加速度估算。

### 蔚来 ET5

- [太平洋汽车 75 kWh 车型页](https://price.pcauto.com.cn/m134743/config.html)核对车身、轴距、轮距及胎型。[NAL7002BSEVC2 公告转载](https://www.17vin.com/gonggao/425455/NAL7002BSEVC2.html)核对前后悬和轮距。
- [蔚来德国版 ET5 规格第 12 页](https://www.nio.com/cdn-static/luban/nextjs/images/default-large-files/NIO_ET5_Preisliste#page=12)列出 Wendekreis 为 11.8 m，按转弯直径折算为半径 5.9 m，仅作跨市场参考。[国内软件更新报道](https://www.autohome.com.cn/news/202511/1310769.html)提到 2025 款 ET5 的辅助转弯功能可使转弯直径减少 30–50 cm。模拟未复现该控制策略。
- [同款前脸](https://www.autohome.com.cn/cars/imgs-6453-73013-1-x/11517301.html)与[初代 ET5 背面](https://futurride.com/2021/12/20/mid-size-et5-smart-electric-sedan-headlines-nio-day-2021/)用于参考车顶传感器布局、分体头灯和贯穿式尾灯。

### 理想 L6

- [汽车之家车型页](https://car.autohome.com.cn/config/spec/72753.html)和[懂车帝参数页](https://www.dongchedi.com/auto/params-carIds-247736)核对 2025 年款、车身、轴距、轮距、胎型与半径。[LXA6493SHEVX01 公告转载](https://www.17vin.com/gonggao/441688/LXA6493SHEVX01.html)核对前后悬和轮距。
- [澎湃新闻的换代报道](https://m.thepaper.cn/newsDetail_forward_33634133)提到上一代方向盘总行程 2.9 圈。按左右对称折算为单侧 522°，仅供参考。
- [同款前部](https://www.autohome.com.cn/cars/imgs-6950-72753-12-x/12802907.html)与[同款尾部](https://www.autohome.com.cn/cars/imgs-6950-72753-12-x/12802905.html)用于参考连续灯带、竖向灯组、大面积尾窗和高位刹车灯。

### 小鹏 MONA M03

- [小鹏首发稿](https://www.xiaopeng.com/news/company_news/5357.html?forcePlat=pc)公布转向传动比、打满圈数和转弯半径。[太平洋汽车 620 超长续航版参数](https://price.pcauto.com.cn/m125321/config.html)和[懂车帝三款车型对照](https://www.dongchedi.com/auto/params-carIds-110307-100960-239719)核对年款、尺寸与胎型。[NHQ7000BEVLA 公告转载](https://www.17vin.com/gonggao/431809/NHQ7000BEVLA.html)核对前后悬及轮距。
- [2024 款 620 外观](https://en.guazi.com/products/xpeng-mona-m03-2024-00l-white-19500km-at-2wd-5-seats-x3x4xhjug7.html)和[同代灯组特写](https://photo.yiche.com/photo/show_10903_12973615/)用于参考前后 T 形灯组、下进气口和掀背轮廓。

五款程序化车身使用独立网格生成。公开照片用于校对透视和外观，没有打入安装包。车身尺寸、轴距和轮距用于几何约束。灯具、立柱、玻璃曲面、传感器包络和内饰仍属近似表现。
