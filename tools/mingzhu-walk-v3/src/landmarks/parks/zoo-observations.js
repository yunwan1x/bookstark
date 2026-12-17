export const wildlife=[
  {id:'giraffe',name:'长颈鹿',zone:'长颈鹿馆',action:'仰头取叶',fact:'长颈鹿用灵活的舌头卷取高处的树叶。'},
  {id:'capybara',name:'水豚',zone:'水豚湿地',action:'入水游动',fact:'水豚的眼睛、耳朵和鼻孔靠近头顶，游泳时可以露出水面。'},
  {id:'panda',name:'小熊猫',zone:'小熊猫林舍',action:'爬上树干',fact:'小熊猫用弯曲的爪子抓住树皮，长尾帮助它保持平衡。'},
  {id:'flamingo',name:'火烈鸟',zone:'火烈鸟浅滩',action:'弯颈滤食',fact:'火烈鸟用嘴里的滤片从浅水中留住食物。'},
  {id:'zebra',name:'斑马',zone:'斑马草场',action:'低头吃草',fact:'成群的斑马会轮流抬头张望，留意草场周围的动静。'},
];
const bits=new Map(wildlife.map(({id},i)=>[id,1<<i]));
export const wildlifeBit=id=>bits.get(id)??0;
export const wildlifeFull=(1<<wildlife.length)-1;
export const wildlifeReward=96;
