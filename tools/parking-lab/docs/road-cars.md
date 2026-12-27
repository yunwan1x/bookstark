# 道路车辆的外形依据

5.23.0 加入秦 PLUS DM-i、元 PLUS 和海鸥，5.24.0 加入宋 PLUS DM-i。每辆车用独立的截面曲线生成三维网格，轮胎、灯光、号牌和碰撞尺寸跟随车型。近处渲染四只独立车轮，远处把同款车辆合批。这四款车没有单独标定驾驶舱、动力或驾驶视点，供路上观察、会车与停车练习使用。

| 车型 | 长 × 宽 × 高（毫米） | 轴距 | 前 / 后轮距 | 前 / 后悬 | 轮胎 |
| --- | --- | --- | --- | --- | --- |
| 秦 PLUS DM-i | 4765 × 1837 × 1495 | 2718 | 1580 / 1590 | 982 / 1065 | 215/55 R17 |
| 元 PLUS | 4455 × 1875 × 1615 | 2720 | 1575 / 1580 | 888 / 847 | 215/55 R18 |
| 海鸥 | 3780 × 1715 × 1540 | 2500 | 1500 / 1500 | 655 / 625 | 175/55 R16 |
| 宋 PLUS DM-i | 4775 × 1890 × 1670 | 2765 | 1630 / 1630 | 1010 / 1000 | 235/50 R19 |
| 大众迈腾 2020 | 4865 × 1832 × 1471 | 2871 | 1586 / 1572 | 904 / 1090 | 215/55 R17 |
| 宝马 325Li 2024 | 4838 × 1827 × 1454 | 2961 | 1583 / 1599 | 798 / 1079 | 225/45 R18 |
| 日产奇骏 2020 | 4675 × 1820 × 1722 | 2706 | 1575 / 1570 | 963 / 1006 | 225/60 R18 |

## 5.26.0 道路车辆

- 迈腾参照 [2020 款尺寸与轮胎](https://www.17vin.com/model/ahvws.html)、[车头](https://newcar.xcar.com.cn/photo/s12093_1_c1959/5079858.htm)和[车身实拍](https://www.autohome.com.cn/cars/imgs-496-43267-1-6466/5415295.html)，重点还原横向格栅、车窗轮廓和尾灯。
- 宝马参照 [325Li 长轴距版](https://www.17vin.com/model/2tky0.html)、[前部](https://www.autohome.com.cn/cars/imgs-66-64900-1-x/9912692.html)和[尾部](https://www.autohome.com.cn/cars/imgs-66-64900-1-x/9912694.html)，区分较长的发动机舱、双肾格栅及折角尾灯。
- 奇骏参照 [2020 款 2.5 L 车型参数](https://www.17vin.com/model/3exw2.html)和[同代外观照片](https://www.sohu.com/a/400565336_115333)，采用独立的车顶、行李架、轮眉和尾门曲线。三款车型的前后悬分配按侧面比例估算。
- 长途大巴参照 [宇通 ZK6122H9 参数](https://cn.auto-che.com/v/zk/zk6122h9-247-yutong.html)和[同系列外观照片](https://zhengzhoumaomaoqimao.en.made-in-china.com/product/tpxYslRGRJhK/China-Used-Bus-Second-Hand-Yutong-Zk6122-Model-Coach-Bus-Used-Yutong-Bus.html)。长 12 米、宽 2.55 米、高 3.83 米，轴距 6.05 米。近处有弧面前挡、司机、座椅、窗帘、行李舱盖和后置发动机散热格栅。
- 四轴高栏货车参照 [解放 J6P 轴距](https://www.chinatruck.org/product/truck/201886.html)、[轮距资料](https://www.kacheren.com/product/22_19181_2.html)和[仓栅式货车照片](https://chejiahao.autohome.com.cn/info/24326963)。车长 11.99 米，轴间距依次为 2.1、4.5 和 1.35 米。前两轴按各自转弯半径转向，后两轴为双胎。

大车采用独立轮组和碰撞外廓，沿用现有重型车跟车规则。整备和载荷合计分别按 15.4 和 22.6 吨估算，用于高速碰撞响应。车身、涂装、乘员和灯具是游戏中的近似表现。高栏车的驾驶室侧面和上风挡复用项目已有货车材质。大巴和高栏货车使用两张专用 AI 生成材质，车身曲面、车窗、货厢、轮组等由程序构建。参考照片只用于对照，未打包分发。

### 5.26.1 近景和中景

黄牌的前后版式参照 [GA 36—2014 表 1](https://upload.wikimedia.org/wikipedia/commons/c/cb/GA_36-2014.pdf#page=6)。前牌按 440 × 140 毫米单行显示，后牌按 440 × 220 毫米分两行显示。号码由游戏生成。

近景长途大巴和四轴高栏车的挡风玻璃独立绘制，使用车辆所在路段的亮度。已有的城市人物系统负责驾驶员骨骼和握盘，司机随车身坡度和侧倾移动。在距离车心 34 米以内且人物资源加载后显示，停车位车辆和远处简化车型省去驾驶员。侧窗里部分乘客仍是贴图。收费站车道采用道路展开曲线的切线和曲率计算车头朝向与转向桥角度。中景用轮心局部坐标采样轮毂材质，保留轮孔和轮圈，独立轮组仅用于近景。

### 5.27.0 玩家驾驶

长途客车和四轴高栏货车现在也能在自由行驶中接管。玩家车辆使用[独立的驾驶室、可变载荷和运营任务](heavy-driving.md)。上面的固定质量和距离分级说明适用于车流。

## 外形与测量资料

- 秦 PLUS DM-i 采用 [BYD7152WT6HEVC 公告数据](https://www.17vin.com/gonggao/40333/BYD7152WT6HEVC.html)。按[冠军版前脸](https://www.sohu.com/a/676891876_347781)和[后侧照片](https://www.garage-italia.com/en/hub/articles/chinese-cars-you-need-to-know-about)调整梯形格栅、透镜、后三角窗与尾灯。
- 元 PLUS 采用 [BYD7003BEVA3 公告数据](https://www.17vin.com/gonggao/40112/BYD7003BEVA3.html)，并参照[比亚迪 ATTO 3 尺寸图](https://www.byd.com/content/dam/byd-site/hk/product/new-atto3/pc/SPECS-en.pdf#page=2)。按[元 PLUS 试驾图片](https://www.pcauto.com.cn/hj/article/1186372.html)和[尾部实拍](https://www.autohome.com.cn/cars/imgs-6298-55071-1-9685/7587356.html)调整前饰条、轮眉、车顶行李架、后柱和下护板。
- 海鸥采用 [BYD7001BEVA3 公告数据](https://en.17vin.com/gonggao/447205/BYD7001BEVA3.html)。按[正侧实拍](https://www.sohu.com/a/679008941_121648089)、[车头照片](https://www.sohu.com/a/706921218_121636001)和[车尾照片](https://autopapo.com.br/curta/byd-seagull-eletrico-57-mil/)调整短悬、上扬窗线、下门板分色和尾翼。
- 宋 PLUS DM-i 采用 [BYD6483ST6HEV7 公告数据](https://www.17vin.com/gonggao/39969/BYD6483ST6HEV7.html)，参照[冠军版 19 英寸轮胎配置](https://www.17vin.com/model/wnadm.html)。结合[前保险杠及灯组实拍](https://info.xcar.com.cn/202407/news_2077038_1.html)和[后侧与尾门照片](https://sglauto.com/products/song-plus-dm-i-2024-model-dm-i-glory-edition-71km-luxury-version)调整横向进气槽、轮眉、后柱、尾翼和下护板。

图像只用来观察外形。包内没有上述照片或下载的比亚迪网格。不同年款的饰条、尾标、轮辐、漆色和灯具细节有差别。本工具用近似造型和虚构号牌，不代表车厂认可。车型出现比例为游戏设定，不代表实际市场占有率。
