import {model,shoppingCart} from '../gameplay/daily-life.js';
import {interiorContact,interiorFinish} from '../buildings/interior-finishes.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';

// These four items occupy existing aisle ends. Prices are in-game values in fen.
const products=[
  {floor:0,x:-17.5,z:-35.95,name:'燕麦脆片',price:4680,color:'#c48b50'},
  {floor:0,x:-8,z:-35.95,name:'棉柔纸巾',price:6990,color:'#a5b894'},
  {floor:1,x:-29,z:-35.95,name:'黄油可颂',price:3280,color:'#d7ad6a'},
  {floor:1,x:-23.25,z:-35.95,name:'鲜榨橙汁',price:3990,color:'#da8846'},
];
const checkout={x:-29.8,z:-9.0};
const checkoutQueue={x:checkout.x,z:checkout.z+1.86};
const navy='#235573',ink='#273d47',steel='#9eaeb4',paper='#f9f0da';
const within=(x,z,spot,r)=>Math.hypot(x-spot.x,z-spot.z)<r;
const amount=price=>'¥'+(price/100).toFixed(2);
const distanceToCart=1.05;

export function warehouseShopping(ctx,scene,entry){
  const {T,materials,toast,chime}=ctx;
  const rack={x:entry-2.62,z:-3.45};
  const checker={x:entry+.97,z:-5.39};
  const cart=model(ctx,scene,'山姆 · 玩家购物车',shoppingCart);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.13,1.57),interiorContact(T));
  shadow.rotation.x=-Math.PI/2;cart.add(shadow);shadow.position.y=.013;
  const stock=products.map((item,i)=>model(ctx,cart,item.name,k=>{
    const x=i%2?.136:-.136,z=i<2?-.116:.172;
    if(i===3){
      for(const dx of [-.057,.057]){
        k.cyl(x+dx,.637,z,.095,.296,.095,item.color);
        k.cyl(x+dx,.79,z,.056,.044,.056,'#ece0be');
        k.cyl(x+dx,.651,z,.098,.087,.098,paper);
      }
    }else{
      k.box(x,.617,z,.232,.25,.235,item.color);
      k.box(x,.648,z+.119,.191,.095,.004,i===1?'#e1e8de':paper);
      for(let stripe=0;stripe<5;stripe++)k.box(x-.054+stripe*.017,.635,z+.122,.010,.047,.003,ink);
      k.box(x,.741,z,.028,.004,.235,'#f2ddae');
    }
  }));
  const basket=new Set(),scanned=new Set();
  let pushing=false,paid=false,pickedUp=false,checked=false;
  let screen,receipt,led,lastScreen,packing=[];
  const total=()=>Array.from(scanned).reduce((sum,i)=>sum+products[i].price,0);
  const next=()=>Array.from(basket).find(i=>!scanned.has(i));

  function refresh(){
    stock.forEach((pack,i)=>pack.visible=basket.has(i)&&(!scanned.has(i)||pickedUp));
    packing.forEach((pack,i)=>pack.visible=scanned.has(i)&&!pickedUp);
    if(!screen)return;
    const title=paid?(pickedUp?'交易完成':'请领取小票'):!pushing?'欢迎使用':!basket.size?'请先挑选商品':next()===undefined?'请确认结算':'扫描商品条码';
    const key=title+'/'+scanned.size+'/'+total();
    if(key===lastScreen)return;
    lastScreen=key;
    screen((g,w,h)=>{
      g.fillStyle='#162e3c';g.fillRect(0,0,w,h);
      g.fillStyle='#398179';g.fillRect(0,0,w,h*.23);
      g.fillStyle='#eaf1e9';g.font='600 23px sans-serif';g.fillText('自助收银   2F',20,h*.16);
      g.font='bold 40px sans-serif';g.fillText(title,20,h*.49,w-40);
      g.font='500 25px sans-serif';g.fillText('已扫描 '+scanned.size+' 件',20,h*.73);
      g.fillStyle='#a9e0ce';g.textAlign='right';g.fillText(amount(total()),w-20,h*.73);g.textAlign='left';
      g.fillStyle='#79929d';g.font='500 18px sans-serif';g.fillText('游戏内模拟购物',20,h*.91);
    });
    receipt.visible=paid&&!pickedUp;
    led.material.color.set(receipt.visible?'#ffd488':scanned.size?'#94e3ba':'#91b7cb');
  }

  function reset(){
    basket.clear();scanned.clear();pushing=paid=pickedUp=checked=false;
    refresh();update(rack.x,0,rack.z,0);
  }

  function decorate(root,floor,block){
    const k=landmarkKit(T,materials,root,()=>0);
    const powder=interiorFinish(T,'powderCoat'),metal=interiorFinish(T,'steel');
    for(const item of products.filter(p=>p.floor===floor)){
      k.box(item.x+.76,1.28,item.z+.181,.43,.22,.022,navy);
      k.face(item.x+.76,1.28,item.z+.195,.43,.22,printBoard({tag:'会员精选',title:'可选购',color:navy}),0,false,192);
    }
    if(floor===0){
      k.box(rack.x,2.33,rack.z-.68,1.60,.44,.075,navy);
      k.face(rack.x,2.33,rack.z-.635,1.54,.39,printBoard({tag:'SHOPPING CARTS',title:'取车 / 还车',sub:'两层均可选购',color:navy}),0,false,320);
      for(const side of [-1,1])k.box(rack.x+side*.61,.021,rack.z,.036,.017,1.65,'#d7b04d');
      k.face(checker.x,1.92,checker.z-.26,.77,.35,
        printBoard({tag:'SOUTH EXIT',title:'核对小票',color:navy}),0,false,192);
    }else{
      const {x,z}=checkout;
      k.finishBox(powder,x,.49,z,.62,.97,.71,navy);
      k.finishBox(metal,x,1.02,z,.77,.090,.84,steel);
      k.finishBox(metal,x-.73,.91,z,.65,.062,.70,steel);
      k.finishBox(metal,x-.91,.45,z,.063,.89,.095,steel);
      k.box(x,1.23,z-.27,.09,.38,.14,ink);
      k.box(x,1.59,z-.19,.65,.43,.109,ink);
      k.box(x,1.073,z+.20,.225,.022,.20,ink);
      k.box(x,1.088,z+.17,.166,.012,.017,'#cb7861');
      k.box(x+.243,1.095,z+.04,.17,.085,.19,'#ced3cf');
      k.box(x+.245,1.132,z+.120,.105,.012,.020,ink);
      k.box(x,2.48,z-.23,.88,.41,.10,navy);
      k.rod(x,1.80,z-.23,x,2.31,z-.23,.036,steel);
      k.face(x,2.48,z-.176,.84,.36,printBoard({tag:'SCAN & GO',title:'自助收银',sub:'选购商品在此结算',color:navy}),0,false,256);
      screen=k.face(x,1.59,z-.132,.595,.365,()=>{},0,true,384);
      receipt=new T.Mesh(new T.PlaneGeometry(.089,.143),new T.MeshBasicMaterial({color:paper,side:T.DoubleSide}));
      receipt.name='玩家自助收银 · 小票';receipt.position.set(x+.245,1.124,z+.176);receipt.rotation.x=-1.04;root.add(receipt);
      led=new T.Mesh(new T.BoxGeometry(.24,.025,.018),new T.MeshBasicMaterial({toneMapped:false}));
      led.position.set(x,1.831,z-.128);root.add(led);
      packing=stock.map(pack=>{
        const staged=pack.clone();
        staged.position.set(x-.73,.452,z);root.add(staged);return staged;
      });
      for(const side of [-1,1])k.box(x+side*.61,.019,z+1.63,.037,.014,2.10,'#dbbd6d');
      block(x-.33,z,1.64,.85);
    }
    k.finish();refresh();
  }

  function action(floor,x,z){
    if(floor===0&&within(x,z,rack,1.15))return pushing?{type:'return',text:'归还购物车'}:{type:'cart',text:'取购物车'};
    if(floor===0&&pickedUp&&!checked&&within(x,z,checker,.77))return {type:'check',text:'出示小票'};
    if(!pushing)return null;
    if(floor===1&&within(x,z,checkoutQueue,1.05)){
      const item=next();
      if(paid)return pickedUp?null:{type:'receipt',text:'领取小票'};
      if(item!==undefined)return {type:'scan',item,text:'扫描'+products[item].name};
      if(scanned.size)return {type:'pay',text:'确认模拟结算'};
    }
    if(paid)return null;
    const item=products.findIndex((p,i)=>p.floor===floor&&!basket.has(i)&&Math.abs(x-p.x)<1.28&&z>p.z+1.93&&z<p.z+3.22);
    return item<0?null:{type:'pick',item,text:'选购'+products[item].name};
  }

  function clear(x,z,yaw,footClear){
    if(!footClear(x,z))return false;
    if(!pushing)return true;
    const dx=Math.sin(yaw),dz=Math.cos(yaw);
    return footClear(x+.64*dx,z+.64*dz)&&footClear(x+1.48*dx,z+1.48*dz);
  }

  function use(floor,x,z,yaw,footClear){
    const target=action(floor,x,z);
    if(!target)return false;
    const item=products[target.item];
    switch(target.type){
      case 'cart':
        pushing=true;
        if(!clear(x,z,yaw,footClear)){
          pushing=false;toast('购物车前方空间不足','朝开阔的通道转身再取车。');break;
        }
        toast('已取购物车','两层货架都能选购。二层自助收银，南门取车区可还车。');break;
      case 'return': {
        const hadGoods=basket.size&&!paid;
        reset();toast('购物车已归还',hadGoods?'本次未结算的商品已放回货架。':'谢谢光临。');break;
      }
      case 'pick': basket.add(target.item);toast(item.name+'已装入购物车',amount(item.price)+' · '+basket.size+' 件商品');break;
      case 'scan': scanned.add(target.item);chime();toast('已扫描'+item.name,'累计 '+amount(total()));break;
      case 'pay': paid=true;chime();toast('模拟结算完成',scanned.size+' 件 · '+amount(total())+'。请领取小票。');break;
      case 'receipt':
        pickedUp=true;toast('山姆 · 游戏小票',Array.from(scanned,i=>products[i].name).join('、')+' · 合计 '+amount(total()));break;
      case 'check': checked=true;chime();toast('小票已核对','南门左侧可归还购物车。');break;
    }
    refresh();return true;
  }

  function update(x,y,z,yaw,ramp=null){
    if(!pushing){
      cart.position.set(rack.x,0,rack.z-distanceToCart);
      cart.rotation.set(0,Math.PI,0,'YXZ');return;
    }
    const dz=Math.cos(yaw),front=z+distanceToCart*dz;
    let tilt=0;
    if(ramp){
      const leading=ramp(front+.35*dz),trailing=ramp(front-.32*dz);
      y=(leading+trailing)*.5;tilt=-Math.atan2(leading-trailing,.67);
    }
    cart.position.set(x+distanceToCart*Math.sin(yaw),y,front);
    cart.rotation.set(tilt,yaw,0,'YXZ');
  }

  function map(g,floor,x,z,scale){
    if(!pushing)return;
    const points=floor===1?(pickedUp?[]:[checkout]):[rack];
    if(!paid)for(const [i,p] of products.entries())if(floor===p.floor&&!basket.has(i))points.push(p);
    g.fillStyle='#82d5b4';
    for(const p of points){g.beginPath();g.arc(x+p.x*scale,z+(p.z+1)*scale,2.7,0,Math.PI*2);g.fill();}
  }

  return {decorate,reset,action,use,clear,update,map,get pushing(){return pushing;},get state(){
    return {pushing,basket:[...basket],scanned:[...scanned],paid,pickedUp,checked,total:total(),cart:cart.position.toArray(),tilt:cart.rotation.x};
  }};
}
