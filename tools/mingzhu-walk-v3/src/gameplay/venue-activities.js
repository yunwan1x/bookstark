// All payment decisions are committed through the career ledger. No charge
// on opening a door, rendering a panel, or walking past the counter.
export function activities({style,entry,dispatch,audio,travel,walker,state}){
 const {type:t,theme}=style;
 const transit=['rail','air','coach'].includes(t.layout);
 const ticket=transit||['show','film','carousel','fish','rhythm','swim'].includes(t.action);
 const life=()=>dispatch.state.cityLife;
 const staying=()=>life().hotel===entry.seed&&life().until>Date.now();
 const cost=t.fee?' · ¥'+t.fee:'';
 const book=()=>t.id==='hotel'?(staying()?'查看房卡':'办理入住 · ¥68'):ticket?(state.ticket?'查看票据':(transit?'领取接驳票':'领取入场券')+cost):'咨询'+t.desk;
 function pay(item,toast){
  if(dispatch.building({service:'venue',item}))return true;
  toast('未能付款','请检查余额和存档');return false;
 }
 function desk(toast){
  if(t.id==='hotel'){
   if(!staying()&&!dispatch.building({service:'hotel',seed:entry.seed})){toast('未能办理入住','请检查余额和存档');return;}
   toast('房卡有效 · '+entry.name,'前往另一侧楼层入口乘电梯，可进入客房。');
  }else if(ticket){
   if(!state.ticket&&t.fee&&!pay(transit?t.id:t.action,toast))return;
   state.ticket=true;
   toast((transit?'接驳票':'入场券')+' · '+theme,'到'+t.zone+'的地面标记处互动');
  }else toast(t.desk,theme+' · 沿中间通道靠近'+t.zone+'，可'+t.verb);
  audio.playDoorChime();
 }
 let saved=null,beat=-1,lastToast;
 function start(){
  const {x,z,yaw,pitch,y}=walker.p;
  saved=[x,z,yaw,pitch,y];state.on=true;state.elapsed=0;beat=-1;
 }
 function finish(){
  if(saved)walker.place(...saved);
  saved=null;state.on=false;state.elapsed=0;
 }
 const notes=[262,330,392,523,440,392,330,294,349,440,523,659,587,523,440,392];
 const labels=['城市漫步 · 沿南淝河，听桥下的水声。','自然笔记 · 香樟留绿，银杏入秋变金黄。','旅行手记 · 出站后到街角找一杯热茶。'];
 const captions=['青铜礼器 · 观察器身的对称纹饰与双耳。','陶器制作 · 拉坯成型，晾干后入窑。','古城印记 · 城墙和河道勾勒街巷的边界。'];
 function prompt(){
  if(state.on)return t.action==='rhythm'?'跟拍 · '+state.score+' 分 · 后退退出':t.action==='quiz'?'揭晓答案':t.action==='swim'?'结束游泳':t.action==='run'?'停止训练':'结束体验';
  if(ticket&&!state.ticket)return '先到'+t.desk+'取票';
  if(t.action==='deposit')return '存入 ¥50 · 另侧可取款';
  if(t.action==='goods1'&&life().goods&2)return '查看纪念手账';
  if(t.action==='card'&&life().card)return '查看纪念证';
  return t.verb+(ticket||t.id==='hotel'?'':cost);
 }
 function use(toast){
  if(state.on){
   if(t.action==='rhythm'){
    const n=Math.round(state.elapsed/.6);
    if(n>state.last&&Math.abs(state.elapsed-n*.6)<.17){state.score+=10;state.last=n;audio.playCheckpoint();}
    state.message=state.score+' 分';return;
   }
   if(t.action==='quiz'){state.message='答案 · '+(state.index%2?'合肥南站':'绿色');toast('课堂问答',state.message);state.index++;}
   finish();return;
  }
  lastToast=toast;
  if(ticket&&!state.ticket){toast('尚未取票','入口附近的'+t.desk+'可领票'+cost);return;}
  if(transit){
   if(travel(t.action))toast('接驳抵达',t.verb+' · 已到站外入口');
   else toast('接驳暂停','未找到目的地，票据保留');
   return;
  }
  switch(t.action){
   case 'relic':toast('展品 '+(state.index%3+1)+'/3',captions[state.index++%3]);break;
   case 'painting':state.index=(state.index+1)%3;toast('画廊',t.themes[state.index]);break;
   case 'book':toast('阅览 · 第 '+(state.index%3+1)+' 页',labels[state.index++%3]);break;
   case 'deposit':bank('save',toast);break;
   case 'card':
    if(!life().card&&!dispatch.building({service:'card'})){toast('存档不可用');return;}
    toast('城市纪念证','明珠漫步 · 已收藏');break;
   case 'mail':if(pay('mail',toast))toast('已寄出游戏明信片','累计 '+life().letters+' 张');break;
   case 'juice':case 'fruit':if(pay(t.action,toast))toast(theme,'已品尝 · 余额 ¥'+dispatch.state.cash);break;
   case 'goods1':
    if((life().goods&2)||dispatch.building({service:'buy',item:1}))toast('纪念手账','已放入家中的纪念品柜');
    else toast('未能购买','请检查余额和存档');break;
   case 'check':toast('模拟体检完成','游戏内体检记录 · 第 '+(++state.index)+' 次');break;
   case 'blocks':toast('积木城堡',(1+(++state.index%7))+' 层');break;
   case 'car':toast('展车颜色',['海蓝','砖红','沙金','松绿','石墨'][++state.index%5]);break;
   case 'quiz':
    start();state.message=state.index%2?'合肥的高铁南站叫什么？':'什么颜色的信号灯表示通行？';
    toast('课堂问答',state.message);break;
   default:
    start();
    if(t.action==='rhythm'){state.score=0;state.last=-1;state.message='跟随节拍';toast('节拍挑战','跟着提示音按互动键，持续 10 秒');}
    if(t.action==='song'){state.index++;state.message=t.themes[state.index%3];}
    if(['show','film','fish','rest'].includes(t.action)){
     if(t.action==='rest')walker.place(3,-5.1,0,-.08,0,true);
     else walker.place(0,-3.5,Math.PI,t.action==='fish'?.08:.19,0,true);
    }
    if(t.action==='run')walker.place(0,-4.8,Math.PI,-.2,.39,true);
    if(t.action==='carousel'||t.action==='swim')walker.p.seated=true;
    if(t.action==='fire')toast('展示灯已开启','再次互动关闭');
    if(t.action==='hoop')audio.playBallContact('kick');
  }
 }
 function bank(service,toast){
  const ok=dispatch.building({service});
  toast(ok?'游戏账户已更新':'余额不足 · 每次 ¥50','随身 ¥'+dispatch.state.cash+' · 存款 ¥'+life().savings);
 }
 function frame(dt){
  if(!state.on)return;
  const sec=state.elapsed+=dt;
  if(t.action==='song'||t.action==='rhythm'){
   const n=Math.floor(sec/(t.action==='song'?.33:.6));
   if(n!==beat){beat=n;audio.playVenueNote(notes[(n+state.index*3)%notes.length]);}
   if(t.action==='rhythm'&&sec>10){state.message='得分 '+state.score;finish();lastToast('节拍挑战',state.message);}
  }
  if(t.action==='hoop'&&sec>1.34){finish();audio.playCheckpoint();lastToast('投篮命中','累计 '+(++state.index)+' 球');}
  if(t.action==='run')walker.p.y=.39+.046*Math.sin(sec*15);
  if(t.action==='swim'){
   walker.place(-4.6+sec*1.84,-5.31,Math.PI*.5,-.17,-.72+.05*Math.sin(sec*7),true);
   if(sec>5){finish();lastToast('泳道体验完成','已回到池边');}
  }
  if(t.action==='carousel'){
   const a=sec*.89;walker.place(Math.sin(a)*1.92,-(state.depth+2.75)/2+Math.cos(a)*1.92,a+.91,-.16,.42+.08*Math.sin(sec*4),true);
  }
 }
 return {desk,book,use,prompt,frame,finish,staying,withdraw:toast=>bank('withdraw',toast)};
}
