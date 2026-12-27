// Offline livery catalogue. The palettes and layouts are simulator concepts.
// Slug, Chinese title, secondary lettering, primary enamel, accent, stencil.
const groups={
'航空出行':`chinasouthernairlines 中国南方航空 CHINA_SOUTHERN 007fa6 da2148 0
airchina 中国国际航空 AIR_CHINA c31230 18365c 1
chinaeasternairlines 中国东方航空 CHINA_EASTERN 124780 ed1a37 2
hainan 海南航空 HAINAN_AIRLINES be1421 f3b33f 3
xiamen 厦门航空 XIAMENAIR 19599b 61c1ed 0
sichuan 四川航空 SICHUAN_AIRLINES bf1429 d9a751 2
shenzhen 深圳航空 SHENZHEN_AIRLINES a21026 f1b140 3
juneyao 吉祥航空 JUNEYAO_AIR 8b1938 d6ba81 0
spring 春秋航空 SPRING_AIRLINES 03844a b0d65d 1
cathay 国泰航空 CATHAY_PACIFIC 00665f 9bbcb1 0
chinarailway 中国铁路 CHINA_RAILWAY 103f74 b9212d 1
shenzhenmetro 深圳地铁 SHENZHEN_METRO 008b77 225881 2`,
'数码科技':`huawei 华为 HUAWEI c9142d 67152c 0
xiaomi 小米 XIAOMI ff6500 313943 2
dji 大疆创新 DJI 222c34 929fa7 3
lenovo 联想 LENOVO d62029 33283b 2
oppo OPPO OPPO 006d4e b5d3b6 0
vivo vivo VIVO 1553dc 75ddfb 3
honor 荣耀 HONOR 2053c6 22dec7 2
oneplus 一加 ONEPLUS e00c1c 212323 1
meizu 魅族 MEIZU 0879bf 64d6fc 3
zte 中兴通讯 ZTE 007cc2 1f4584 0
tplink 普联 TP-LINK 018d9e 362a74 2
harmonyos 鸿蒙 HARMONYOS 10192a 288ded 3`,
'汽车出行':`byd 比亚迪 BYD b41733 752033 0
nio 蔚来 NIO 10232f 00cfb3 1
xpeng 小鹏汽车 XPENG 173543 42d9b8 2
li 理想汽车 LI_AUTO 154d52 c8b681 0
zeekr 极氪 ZEEKR 272931 ff7900 3
hongqi 红旗 HONGQI a40a1f d8aa54 3
geely 吉利汽车 GEELY 004aa0 82b4d8 2
gwm 长城汽车 GWM 8d151e 59656b 1
chery 奇瑞汽车 CHERY a61926 d6ac8d 2
mg 名爵 MG d0182d 4c4f53 3
gac 广汽传祺 TRUMPCHI 17417e a9c8e6 0
aito 问界 AITO 252c34 bc9e77 1`,
'餐饮美食':`lxj 老乡鸡 LAO_XIANG_JI 008249 a8cd45 0
haidilao 海底捞 HAIDILAO d50f24 efad6c 3
xibei 西贝 XIBEI b1242b 254279 1
yonghe 永和大王 YONGHE_KING c30025 f4c353 2
tastien 塔斯汀 TASTIEN a4946b b91927 1
zhen 真功夫 REAL_KUNG_FU c92722 ffbc17 2
quanjude 全聚德 QUANJUDE 961e24 e0ba6e 3
hefu 和府捞面 HEFU 751722 d9b384 1
banu 巴奴 BANU b12429 372529 0
yangguofu 杨国福 YANG_GUO_FU 025745 f4b34b 2
guimanlong 桂满陇 GUIMANLONG 004c48 b9a468 3
xiaolongkan 小龙坎 XIAOLONGKAN ad1219 351d21 0`,
'茶饮咖啡':`luckin 瑞幸咖啡 LUCKIN_COFFEE 11277f 3575d1 3
mixue 蜜雪冰城 MIXUE e21228 71cdd7 0
chagee 霸王茶姬 CHAGEE 963134 c5a675 1
heytea 喜茶 HEYTEA 262934 b6c6cb 2
nayuki 奈雪的茶 NAYUKI 55852b c8dd70 0
chayan 茶颜悦色 CHA_YAN_YUE_SE 98262b c99964 3
guming 古茗 GOOD_ME d23a24 f3aa66 2
chabaidao 茶百道 CHA_PANDA 1751a4 79d6ea 0
cotti 库迪咖啡 COTTI_COFFEE c01e2e 6c263d 1
manner MANNER COFFEE 313131 ae9584 3
shuyi 书亦烧仙草 SHU_YI a81721 763629 0
yidiandian 一点点 YI_DIANDIAN 008357 e5bc44 2`,
'食品饮料':`nongfu 农夫山泉 NONGFU_SPRING c91023 0a7846 0
wahaha 娃哈哈 WAHAHA 0552b7 f11b32 1
yili 伊利 YILI 004990 53ae46 0
mengniu 蒙牛 MENGNIU 007a3c 83c542 2
genki 元气森林 GENKI_FOREST 151b22 e72435 1
cestbon 怡宝 C'ESTBON 00844a 189ad0 3
wanglaoji 王老吉 WANG_LAO_JI c11c25 eabb37 3
jiaduobao 加多宝 JIA_DUO_BAO aa1221 d4ac59 2
wantwant 旺旺 WANT_WANT d8152b ecb569 0
masterkang 康师傅 MASTER_KONG 184890 e63143 2
weilong 卫龙 WEILONG 24252a c42e2c 1
qiaqia 洽洽 CHA_CHA c32a20 f3ba51 3`,
'酒业名品':`moutai 贵州茅台 KWEICHOW_MOUTAI b61725 c79e54 1
wuliangye 五粮液 WULIANGYE 9f1824 e6ba66 3
fenjiu 汾酒 FENJIU 00589a d2b76e 0
luzhou 泸州老窖 LUZHOU_LAOJIAO 8e0c1a dcba75 1
yanghe 洋河 YANGHE 1152bd 75cfea 3
jiannanchun 剑南春 JIAN_NAN_CHUN ab202b e7b160 2
gujing 古井贡酒 GUJING_GONGJIU 731522 d1ab69 0
xijiu 习酒 XIJIU 862322 cca957 3
tsingtao 青岛啤酒 TSINGTAO 007647 e5102e 2
snow 雪花啤酒 SNOW 004b87 31b9e6 0
harbin 哈尔滨啤酒 HARBIN 25376a c73835 1
yanjing 燕京啤酒 YANJING 0b774a cca552 3`,
'互联网':`alibabadotcom 阿里巴巴 ALIBABA f17411 522b20 0
tencent 腾讯 TENCENT 095db3 52c9dc 2
baidu 百度 BAIDU 233fc2 e62532 1
bytedance 字节跳动 BYTEDANCE 1b59a2 20d3c1 2
deepseek 深度求索 DEEPSEEK 3859da 57bbff 0
wechat 微信 WECHAT 00984d a2d054 3
alipay 支付宝 ALIPAY 0876ed 31c0f1 1
alibabacloud 阿里云 ALIBABA_CLOUD f26d21 713b26 2
netease 网易 NETEASE b11222 801326 3
sinaweibo 微博 WEIBO d51928 f5c13f 0
zhihu 知乎 ZHIHU 0569de 7cc8f9 2
douban 豆瓣 DOUBAN 148441 3588cd 0`,
'文娱运动':`tiktok 抖音 DOUYIN 161620 26deea 3
bilibili 哔哩哔哩 BILIBILI 047eae fb7299 0
kuaishou 快手 KUAISHOU ef481c ff923f 2
xiaohongshu 小红书 REDNOTE e51136 7e102c 3
neteasecloudmusic 网易云音乐 NETEASE_CLOUD_MUSIC c90d1a 37191d 1
iqiyi 爱奇艺 IQIYI 008842 9cdf3a 2
anta 安踏 ANTA d31423 262630 2
lining 李宁 LI-NING d91824 2c3036 3
xtep 特步 XTEP d00218 2a2c36 1
361 361度 361° f07212 36393a 2
peak 匹克 PEAK d91e27 1d2534 0
bosideng 波司登 BOSIDENG 144e94 bc2637 1`,
'电商物流':`taobao 淘宝 TAOBAO ff5800 e1271d 0
jd 京东 JD.COM d7061c 871021 3
meituan 美团 MEITUAN ffc31e 272726 2
pdd 拼多多 PINDUODUO db1121 f57535 1
tmall 天猫 TMALL ad0025 232027 3
vip 唯品会 VIPSHOP cb1373 ec82a8 0
sf 顺丰速运 SF_EXPRESS 26272e d52334 1
china-post 中国邮政 CHINA_POST 006745 f1c332 0
yto 圆通速递 YTO_EXPRESS 54246e f5ac31 3
zto 中通快递 ZTO_EXPRESS 0052a2 29afd5 2
sto 申通快递 STO_EXPRESS ef6505 2f3741 1
yunda 韵达快递 YUNDA_EXPRESS ffc22c 313333 2`,
'家电家居':`haier 海尔 HAIER 0f58b7 81c0f6 2
gree 格力 GREE 004895 ef1824 1
midea 美的 MIDEA 0089bf 3bd8da 0
hisense 海信 HISENSE 00877b 38c3c0 3
tcl TCL TCL c41520 801424 2
skyworth 创维 SKYWORTH 0754b8 3c9edd 1
changhong 长虹 CHANGHONG b9101f e97d39 0
supor 苏泊尔 SUPOR dd5527 f7ac36 2
joyoung 九阳 JOYOUNG ec7516 992c1b 3
roborock 石头科技 ROBOROCK c51a22 363944 1
ecovacs 科沃斯 ECOVACS 1357a9 3d99d6 0
oppein 欧派家居 OPPEIN d39217 5a3935 2`,
'金融通信':`icbc 中国工商银行 ICBC bb1223 4a4544 1
boc 中国银行 BANK_OF_CHINA 9d1630 c7a978 3
ccb 中国建设银行 CCB 0054a7 1694d5 0
abc 中国农业银行 ABC 00796b 69c59a 2
cmb 招商银行 CMB b41624 7c222a 0
pingan 中国平安 PING_AN ea670f 18683b 1
unionpay 中国银联 UNIONPAY 074b86 d51536 2
cmcc 中国移动 CHINA_MOBILE 1672b6 8dc73f 0
unicom 中国联通 CHINA_UNICOM c41621 6e202a 3
telecom 中国电信 CHINA_TELECOM 0347a7 3bacdf 2
sinopec 中国石化 SINOPEC d81a22 323b49 1
petrochina 中国石油 PETROCHINA cb1622 fbc41f 3`
}
export const categories=Object.keys(groups)
export const catalogue=Object.entries(groups).flatMap(([category,rows])=>rows.split('\n').map(row=>{
  const [id,name,sub,paint,trim,design]=row.split(/\s+/)
  return {id,category,name,sub:sub.replaceAll('_',' '),paint:'#'+paint,trim:'#'+trim,design:Number(design)}
}))
export const classic={id:'cola',category:'经典',name:'可口可乐',sub:'Coca-Cola',paint:'#ed0a20',trim:'#fffcf5',design:4}
export const liveries=[classic,...catalogue]
export const byId=new Map(liveries.map(l=>[l.id,l]))
export const airliners={b748:'波音 747-8',a380:'空客 A380-800'}
export const designs=['弧光','双线','折翼','全彩']
export function customLivery(data){
  const valid=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)
  const name=typeof data?.name==='string'?Array.from(data.name.trim()).slice(0,12).join(''):''
  if(!name||!valid(data.paint)||!valid(data.trim)||!Number.isInteger(data.design)||!designs[data.design])return
  const logo=typeof data.logo==='string'&&data.logo.length<=220000&&data.logo.split(',').at(-1).length%4===0&&/^data:image\/(?:webp|png);base64,[a-z0-9+/]+={0,2}$/i.test(data.logo)?data.logo:''
  return {id:'custom',name,sub:typeof data.sub==='string'?Array.from(data.sub.trim()).slice(0,30).join(''):'',category:'自定义',
    paint:data.paint,trim:data.trim,design:data.design,logo}
}
export function restoreFleet(data){
  const custom=customLivery(data?.custom)
  const get=(key,fallback)=>byId.has(data?.[key])||custom&&data?.[key]==='custom'?data[key]:fallback
  return {model:data?.model==='a380'?'a380':'b748',b748:get('b748','cola'),a380:get('a380','chinasouthernairlines'),custom}
}
export const paintFor=(fleet,model=fleet.model)=>byId.get(fleet[model])||fleet.custom||classic

// Body title centre (z, y) and size in metres on the common skin atlas.
// The taller script sits aft of the upper forward door on both aircraft.
export function titleFrame(design=classic){
  return design.id==='cola'?[-18.62,1.91,7.36,1.90]:[-20.85,1.66,11.8,1.42]
}
