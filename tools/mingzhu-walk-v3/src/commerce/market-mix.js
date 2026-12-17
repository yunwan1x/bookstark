// Simulation-only lines. Preserve the old stock IDs and surveyed storefronts.
// kind / sign suffix / display / hours / product list, prices in yuan.
const rows=`
breakfast 早点铺 steam 5-12 豆浆3 小笼包9 油条2 茶叶蛋2 粢饭团6
noodle 面馆 bowl 6-21 牛肉面18 阳春面10 鸡丝面16 炸酱面15 盖浇面15
rice 盖饭 bowl 10-21 卤肉饭19 鸡排饭20 番茄饭14 香菇饭15 咖喱饭21
dumpling 水饺 steam 7-21 白菜饺15 鲜虾饺23 煎饺13 素蒸饺12 馄饨14
local 徽味馆 bowl 10-22 肥西老母鸡汤28 庐州烤鸭32 吴山贡鹅36 徽州毛豆腐16 桃酥8
porridge 粥铺 bowl 5-14 小米粥5 皮蛋粥9 红枣粥7 鲜肉粥10 花卷3
grill 烤串 grill 16-25 烤玉米6 烤豆皮5 鸡翅9 烤面筋4 烤香菇5
cold 凉皮 bowl 9-21 凉皮10 擀面皮11 酸辣粉12 凉面11 卤蛋3
soy 豆坊 bottle 6-18 豆腐脑4 五香干6 嫩豆腐5 豆皮6 黑豆浆4
soup 汤馆 bowl 8-21 牛肉汤14 羊肉汤18 鸭血汤12 排骨汤21 烧饼3
cakes 蛋糕房 cake 8-21 芒果慕斯22 芝士蛋糕25 奶油泡芙10 纸杯蛋糕9 榛子卷15
sweet 甜品 dessert 10-22 红豆沙12 双皮奶15 芋圆16 酒酿圆子10 酸梅汤8
ice 冰品 dessert 10-22 绿豆沙8 香草冰激凌10 蜜桃冰14 葡萄冰12 甜筒6
juice 果汁吧 bottle 8-22 西瓜汁12 鲜橙汁15 柠檬汁10 苹果汁13 葡萄汁16
fruit 水果铺 fruit 7-22 砀山梨6 草莓22 西瓜15 苹果8 砂糖橘12
veg 菜篮子 greens 6-20 青菜3 西红柿5 胡萝卜4 黄瓜3 香菇8
grain 粮油 bag 7-20 香米26 面粉16 菜籽油42 玉米糁10 红豆9
dairy 鲜奶 bottle 6-20 巴氏奶8 鲜酸奶7 奶酪条9 巧克力奶8 燕麦奶8
snacks 零食社 bag 9-23 薯片6 话梅8 海苔9 曲奇10 牛肉干23
nuts 炒货 bag 8-21 瓜子9 花生6 糖炒栗子15 开心果28 山核桃30
leaves 茶庄 tin 8-20 六安瓜片46 黄山毛峰58 太平猴魁68 祁门红茶42 菊花茶23
special 安徽特产 bag 8-21 麻饼10 烘糕12 白切15 寸金18 三河羽扇39
stationery 文具 pen 7-21 中性笔3 铅笔2 直尺4 圆规9 便签纸5
print 图文 paper 8-21 文件夹6 牛皮纸袋2 相纸12 复印纸22 装订夹7
art 画材 pen 9-20 水彩笔18 画板33 素描本14 炭笔4 调色盘9
photo 摄影器材 camera 9-20 胶卷58 镜头布9 相机背带29 读卡器24 三脚架89
music 乐器 guitar 10-20 吉他弦29 口琴45 节拍器48 乐谱22 拨片4
crafts 手作 vase 10-21 陶杯26 手织包38 软陶14 编织线9 木雕45
gifts 礼品铺 box 9-21 贺卡4 香包12 礼物盒8 风铃23 书签5
comics 漫画屋 book 10-22 漫画单册19 画集35 徽章9 贴纸5 收藏册24
puzzle 桌游屋 box 10-23 棋盘32 扑克5 象棋24 围棋59 数独册12
model 模型社 car 10-21 工程车模型49 建筑模型59 火车模型39 帆船模型42 模型漆8
pet 宠物用品 bag 9-21 猫砂24 狗粮35 牵引绳18 鱼粮12 逗猫棒9
plants 绿植馆 pot 8-19 文竹22 绿萝12 多肉9 龟背竹32 薄荷8
house 家居馆 lamp 9-20 台灯69 窗帘扣16 收纳盒24 相框22 抱枕32
linen 家纺 roll 9-20 枕套18 毛毯69 床单59 被套89 浴巾29
kitchen 厨具 pot 9-20 砂锅48 饭勺6 菜篮14 蒸架16 调味罐9
ceramic 瓷器 vase 9-20 白瓷碗12 花瓶38 茶壶56 瓷盘18 咖啡杯22
appliance 电器 screen 9-21 电风扇89 电水壶69 加湿器79 电子钟39 阅读灯46
phone 手机配件 screen 9-22 手机壳22 贴膜12 指环扣6 充电线17 移动电源89
computer 电脑耗材 screen 9-20 鼠标49 键盘79 鼠标垫15 网线13 扩展坞69
audio 音响 speaker 10-21 蓝牙音箱99 收音机69 耳机套8 音频线12 唱片39
hardware 五金 tool 7-19 卷尺12 螺丝盒8 把手16 挂钩6 门吸11
lighting 灯饰 lamp 9-20 灯泡8 吊灯86 灯带24 壁灯59 夜灯16
paint 建材 tin 8-19 防水漆46 滚筒刷14 地砖样片6 砂纸3 美纹纸7
autoparts 汽车用品 wheel 8-20 玻璃水12 车载香氛18 坐垫56 雨刷39 遮阳板25
bike 单车行 wheel 8-20 车铃10 打气筒22 车筐28 头盔59 尾灯19
outdoor 户外装备 bag 9-21 野餐垫39 水壶29 折叠椅62 遮阳帽25 营灯45
fishing 渔具 pen 6-20 钓线12 浮漂18 折叠桶22 鱼护29 竿袋46
shoes 鞋店 shoe 9-21 帆布鞋79 拖鞋15 跑鞋119 鞋带5 鞋垫9
bags 箱包 case 9-21 旅行箱159 单肩包69 钱包34 行李牌10 书包85
kids 童装 shirt 9-21 儿童短袖35 棉帽18 婴儿围兜12 小背心22 儿童袜6
tailor 布艺 roll 8-19 布料18 针线盒8 纽扣3 绣线6 围裙25
beauty 美妆 bottle 10-22 润唇膏18 面霜49 洗面奶32 化妆棉12 护手霜17
care 洗护 bottle 9-21 洗发水29 沐浴露22 肥皂5 梳子9 护发素26
glasses 眼镜 glasses 9-21 太阳镜68 镜布5 镜盒12 镜链9 清洁液16
watch 钟表 clock 9-20 闹钟39 表带29 挂钟56 电池5 怀表99
wellness 康护用品 box 7-22 口罩5 创可贴6 体温计23 护膝36 棉签4
baby 母婴用品 bottle 9-21 奶瓶38 婴儿湿巾12 纱布巾18 婴儿勺9 纸尿裤49
clean 清洁用品 bottle 7-21 洗衣液22 抹布5 洗洁精9 衣架12 玻璃刮16`;
const brands=[
 '禾记 林家 庐阳 同福 三巷 小院 江畔 四季 巷尾',
 '满枝 桃里 沐光 青禾 初遇 雨巷 晴川 西柚 星野',
 '皖风 徽园 庐州 丰年 新街 百味 田野 早春 春晓',
 '纸鸢 云帆 格物 山丘 风笛 青鸟 拾光 东篱 春日',
 '小象 乐森 河马 星球 木星 蜜蜂 月兔 麦田 小熊',
 '良木 禾风 见山 半亩 如初 木棉 和家 望湖 安居',
 '极点 星联 海川 启明 速达 博远 蓝谷 明朗 光合',
 '众诚 远大 恒通 佳源 安顺 瑞丰 金桥 宏达 永安',
 '远行 青峰 飞羽 城南 唤山 天际 云海 追风 新途',
 '秀禾 锦里 织梦 棉朵 锦瑟 白鹿 春山 柳岸 千寻',
 '明澈 佳禾 向阳 清和 安心 乐康 悦家 和悦 明珠'
].map(s=>s.split(' '));
const colors=[['#9a4025','#884c28'],['#915752','#3a726d'],['#48713b','#895132'],['#355675','#784122'],['#226d83','#ac5937'],['#8b6242','#48685c'],['#314956','#305a8c'],['#93442c','#375178'],['#216262','#394c75'],['#6d4258','#47615b'],['#42664c','#306377']];
const group=(i)=>[10,15,22,28,33,38,42,47,50,55,60].findIndex(n=>i<n);
export const additions=rows.trim().split('\n').map((line,i)=>{
 const [id,label,display,h,...goods]=line.split(' '),g=group(i);
 return [id,label,brands[g],colors[g],h.split('-').map(n=>n*60%1440),display,goods.map(item=>{
  const [,name,amount]=item.match(/^(.+?)(\d+)$/);return [name,Number(amount)];
 })];
});
export const extraBrands=brands;
export const useGroups={
 old:'breakfast noodle local dumpling tea leaves special soy crafts ceramic tailor print nuts sweet soup watch grill cold gifts books',
 home:'breakfast noodle rice porridge daily daily fruit veg grain dairy baby care pet plants linen wellness hardware clean tailor kids dumpling bakery tea',
 school:'stationery print books comics puzzle art model dairy tea juice sport bike phone snacks breakfast rice cold coffee music bags sweet',
 hospital:'wellness wellness daily daily porridge fruit flower dairy baby care glasses clean books rice noodle bakery',
 industry:'hardware paint lighting autoparts computer appliance bike clean grain daily rice noodle breakfast soup grill print phone',
 business:'coffee tea tech fashion books sport sweet cakes glasses photo audio computer beauty phone fashion shoes bags house sport play juice watch kitchen model food',
 lake:'flower plants coffee craft outdoor fishing bike ice cold juice cakes art photo sweet tea sport books',
 park:'outdoor fishing bike ice cold juice sport coffee gifts plants craft',
 village:'hardware paint grain veg fruit soy breakfast noodle daily autoparts bike kitchen tailor clean plants nuts house soup',
 dense:'fashion bags glasses coffee tech audio music model ceramic cakes sweet juice craft phone stationery gifts play rice grill',
 mixed:'daily fruit bakery coffee tea fashion tech food flower linen clean breakfast hardware music shoes care snacks bike house phone'
};
for(const key of Object.keys(useGroups))useGroups[key]=useGroups[key].split(' ');
