import {districtShopThemes as local} from './shop-layout.js';

// Prices and waiting times belong to the in-game shops.
const menus={
  0:[['鸡腿堡',21,'burger'],['香辣鸡翅',15,'snack'],['玉米杯',8,'snack']],
  1:[['土鸡汤饭',25,'rice'],['小炒鸡丁饭',23,'rice'],['清炖鸡汤',16,'soup']],
  2:[['芝士汉堡',18,'burger'],['薯条',11,'snack'],['冰拿铁',15,'drink']],
  3:[['鲜肉锅贴',12,'snack'],['锅贴配小米粥',17,'soup'],['酸辣汤',8,'soup']],
  4:[['笋干烧肉饭',23,'rice'],['香菇鸡丁饭',21,'rice'],['时蔬小碗菜',12,'snack']],
  5:[['砂锅粉丝',15,'soup'],['牛丸砂锅',19,'soup'],['凉拌豆皮',8,'snack']],
  6:[['淮南牛肉汤',18,'soup'],['牛肉汤配烧饼',23,'soup'],['芝麻烧饼',5,'bread']],
  7:[['卤味拼盘',22,'snack'],['红卤鸡腿饭',20,'rice'],['五香豆干',7,'snack']],
  8:[['牛肉手擀面',19,'soup'],['红油小馄饨',13,'soup'],['拌面',11,'soup']],
  9:[['鲜肉小笼',9,'bread'],['豆浆配米饺',11,'drink'],['红糖发糕',6,'bread']],
  10:[['黄油可颂',13,'bread'],['吐司面包',15,'bread'],['牛奶',8,'drink']],
  11:[['鲜奶茶',14,'drink'],['水果冰茶',17,'drink'],['茉莉鲜奶',15,'drink']],
  12:[['热拿铁',18,'coffee'],['冰美式',14,'drink'],['可颂配手冲',24,'coffee']],
  13:[['红糖冰粉',10,'jelly'],['红豆芋圆',12,'jelly'],['桂花糖水',10,'soup']],
  14:[['桂花乌龙',13,'drink'],['冷泡绿茶',12,'drink'],['陈皮热茶',11,'coffee']],
  34:[['徽州烧饼',8,'bread'],['茶点拼盘',14,'snack'],['大麦茶',6,'drink']],
  36:[['炭烤肉饭',26,'rice'],['烤鸡腿拼盘',23,'snack'],['酸梅汤',9,'drink']],
  40:[['白菜鲜肉水饺',16,'soup'],['韭菜鸡蛋水饺',15,'soup'],['番茄汤面',14,'soup']],
  42:[['手冲咖啡',22,'coffee'],['燕麦拿铁',20,'coffee'],['葡萄司康',12,'bread']],
  [local.huaihePastry]:[['合肥米饺',8,'snack'],['桂花糕',10,'bread'],['芝麻糖饼',7,'bread']],
  [local.huaiheTea]:[['桂花乌龙',14,'drink'],['徽茶配点心',18,'coffee'],['冷泡绿茶',12,'drink']],
  [local.leiClaypot]:[['砂锅格拉条',18,'soup'],['瓦罐鸡汤',19,'soup'],['素烧三鲜',12,'snack']],
  [local.leiTea]:[['桂花热茶',12,'coffee'],['茶点拼盘',16,'snack'],['陈皮冷泡',13,'drink']],
  [local.leiDeli]:[['卤味拼盘',23,'snack'],['五香米饺',10,'snack'],['红卤鸡腿饭',20,'rice']],
  [local.leiSupper]:[['蒜蓉小龙虾',42,'snack'],['香辣虾尾',32,'snack'],['花生毛豆',11,'snack']],
  [local.leiGrill]:[['炭烤羊肉串',16,'snack'],['烤鸡翅',17,'snack'],['冻柠凉茶',10,'drink']],
  [local.leiTable]:[['雪菜小炒饭',19,'rice'],['小笼蒸饺',14,'snack'],['酸汤米线',15,'soup']],
  [local.leiCoffee]:[['手冲咖啡',22,'coffee'],['燕麦拿铁',21,'coffee'],['桂花司康',12,'bread']],
  [local.leiRice]:[['糯米糕',10,'bread'],['甜米酒酿',12,'drink'],['芝麻糯团',9,'snack']],
  terminal:[['热拿铁',19,'coffee'],['芝士三明治',18,'bread'],['柠檬气泡水',12,'drink']],
};
const detail={
  burger:['纸包现做',7200], snack:['小份餐点',4700], rice:['配米饭和时蔬',8200],
  soup:['热汤现盛',7600], drink:['杯装饮品',4400], bread:['当天烘焙',3100],
  coffee:['现磨冲煮',5600], jelly:['冷藏甜品',3600],
};
for(const key of Object.keys(menus))menus[key]=menus[key].map(([name,price,kind],sku)=>({
  sku,name,price,kind,note:detail[kind][0],prep:detail[kind][1],
}));
export const restaurantMenu=id=>Object.hasOwn(menus,id)?menus[id]:null;
export const dishFor=(menu,sku)=>Number.isInteger(sku)?restaurantMenu(menu)?.[sku]:null;
export function counterMenu(menu,heading,accent){
  return (g,w,h)=>{
    g.fillStyle='#242e2c';g.fillRect(0,0,w,h);
    g.fillStyle=accent;g.fillRect(0,0,w,h*.19);
    g.fillStyle='#fff4dc';g.font='bold '+Math.round(h*.118)+'px sans-serif';g.fillText(heading,w*.045,h*.142,w*.88);
    for(const [i,dish] of restaurantMenu(menu).entries()){
      const y=h*(.37+i*.21);
      g.fillStyle=i%2?'#293733':'#303c37';g.fillRect(w*.027,y-h*.128,w*.946,h*.174);
      g.fillStyle='#f2eddb';g.font='bold '+Math.round(h*.108)+'px sans-serif';g.fillText(dish.name,w*.049,y,w*.73);
      g.fillStyle='#edc58e';g.textAlign='right';g.fillText('¥'+dish.price,w*.941,y);g.textAlign='left';
    }
  };
}
