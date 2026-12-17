import {dishFor,restaurantMenu} from './food-menu.js';
import {foodNumber,readyAt} from './food-orders.js';

export function mealService({wallet,key,menu,name,serving=()=>true,allowDine=true}){
  const dishes=restaurantMenu(menu),rightNow=()=>Date.now();
  let dialog=null,mode='dine',eatingUntil=0,lastBoard='';
  const current=()=>wallet.order(key);
  const ready=order=>rightNow()>=readyAt(order);
  const title=order=>'取餐号 '+foodNumber(order.id);

  function ask(toast){
    const order=current();
    if(order){
      toast(title(order),order.served?'带餐盘到空座用餐。':ready(order)?'餐点做好了，请到右侧取餐。':'正在制作，等屏幕叫号。');
      return;
    }
    if(!serving()){toast(name,'本店正在打烊。');return;}
    dialog??=document.createElement('dialog');
    dialog.id='meal-menu';dialog.setAttribute('aria-labelledby','meal-menu-title');
    dialog.replaceChildren();
    const header=document.createElement('header'),heading=document.createElement('h2'),close=document.createElement('button');
    heading.id='meal-menu-title';heading.textContent=name;
    close.type='button';close.textContent='关闭';close.onclick=()=>dialog.close();
    header.append(heading,close);
    const balance=document.createElement('p');balance.className='meal-balance';balance.textContent='游戏钱包　¥'+wallet.cash;
    dialog.append(header,balance);
    if(!allowDine)mode='pack';
    const modes=document.createElement('div');modes.className='meal-modes';
    if(allowDine){
      for(const [key,label] of [['dine','堂食'],['pack','打包']]){
        const button=document.createElement('button');button.type='button';button.textContent=label;
        button.dataset.mode=key;button.setAttribute('aria-pressed',String(mode===key));
        button.onclick=()=>{
          mode=key;for(const other of modes.children)other.setAttribute('aria-pressed',String(other.dataset.mode===key));
        };
        modes.append(button);
      }
      dialog.append(modes);
    }
    const list=document.createElement('ul');list.className='meal-dishes';
    for(const item of dishes){
      const row=document.createElement('li'),label=document.createElement('div'),strong=document.createElement('strong');
      const description=document.createElement('small'),pay=document.createElement('button');
      strong.textContent=item.name;description.textContent=item.note;label.append(strong,description);
      pay.type='button';pay.textContent='¥'+item.price;pay.setAttribute('aria-label','点'+item.name+'，¥'+item.price);
      pay.disabled=wallet.cash<item.price;
      pay.onclick=()=>{
        if(!serving()||!wallet.change('pay',{key,menu,name,sku:item.sku,mode,at:rightNow()})){
          toast(name,serving()?'余额或订单已更新，请重新查看餐牌。':'本店正在打烊。');dialog.close();return;
        }
        dialog.close();
        toast('已下单 · '+item.name,title(current())+'。请留意取餐屏。');
      };
      row.append(label,pay);list.append(row);
    }
    if(dishes.every(item=>wallet.cash<item.price)){
      const note=document.createElement('p');note.className='meal-balance';note.textContent='余额不足，可通过接送或配送赚取游戏币。';dialog.append(note);
    }
    dialog.append(list);
    if(!dialog.isConnected)document.body.append(dialog);
    if(!dialog.open)dialog.showModal();
  }

  function collect(toast){
    const order=current();
    if(!order||order.served)return false;
    if(!ready(order)){toast(title(order),'正在制作，请稍等。');return true;}
    if(!wallet.change('collect',{key,menu,id:order.id,at:rightNow()}))return true;
    const dish=dishFor(menu,order.sku);
    if(order.mode==='pack'){
      wallet.pack(dish.kind);
      toast('已取'+dish.name,'餐袋已提在手上，小票可在城市委托查看。');
    }else toast('已取'+dish.name,'到空桌旁按 F 入座。');
    return true;
  }

  function eat(toast){
    const order=current();
    if(!order?.served||eatingUntil)return false;
    eatingUntil=rightNow()+4000;
    toast('正在用餐',dishFor(menu,order.sku).name);return true;
  }

  function update(toast,repaint){
    const order=current();
    if(eatingUntil&&rightNow()>=eatingUntil){
      eatingUntil=0;
      if(order?.served&&wallet.change('eat',{key,menu,id:order.id,at:rightNow()}))toast('已用餐','小票已存到城市委托。');
    }
    const live=current();
    const stage=live?.served?'已取餐':live?ready(live)?'请取餐':'制作中':'点餐后请留意号码';
    const tag=live?foodNumber(live.id):'',screen=tag+stage;
    if(repaint&&screen!==lastBoard){
      if(stage==='请取餐'&&lastBoard===tag+'制作中')wallet.chime();
      lastBoard=screen;
      repaint((g,w,h)=>{
        g.fillStyle='#213631';g.fillRect(0,0,w,h);g.textAlign='center';
        g.fillStyle='#c4d4c1';g.font='bold '+Math.round(h*.20)+'px sans-serif';g.fillText('取餐屏',w/2,h*.26,w*.86);
        g.fillStyle=stage==='请取餐'?'#ffe1a1':'#f0edda';g.font='bold '+Math.round(h*(tag?.30:.23))+'px sans-serif';
        g.fillText(tag?tag+'　'+stage:stage,w/2,h*.74,w*.90);g.textAlign='left';
      });
    }
  }
  return {ask,collect,eat,update,stopEating(){eatingUntil=0;},
    get current(){return current();},get item(){const order=current();return order?dishFor(menu,order.sku):null;},
    get active(){return !!dialog?.open;},get eating(){return !!eatingUntil;},
    get ready(){const order=current();return !!order&&!order.served&&ready(order);},
    get prompt(){const order=current();return !order?'查看餐牌':order.served?'查看小票':ready(order)?'到右侧取餐':'等待叫号';},
    get pickup(){const order=current();return order&&!order.served?(ready(order)?'取餐 '+foodNumber(order.id):'查看取餐号'):'';},
    get detail(){const order=current();return order?title(order)+' · '+dishFor(menu,order.sku).name+' · '+
      (order.served?(eatingUntil?'用餐中':'已取餐'):ready(order)?'请取餐':'制作中'):'在左侧点餐。右侧屏幕显示取餐号。';},
    dispose(){dialog?.close();dialog?.remove();dialog=null;},
  };
}

export function mealTray(k,kind,x=0,y=0,z=0){
  const cream='#e6dfc8',base='#484d43',leaves='#849451';
  k.box(x,y+.024,z,.52,.046,.36,base);
  k.box(x,y+.051,z,.49,.013,.33,'#c9b895');
  if(kind==='coffee'||kind==='drink'||kind==='jelly'){
    const cup=kind==='coffee'?cream:kind==='jelly'?'#d0ad87':'#a0bba9';
    k.cyl(x-.018,y+.127,z,.159,.150,.159,cup);
    k.cyl(x-.018,y+.206,z,.167,.024,.167,cream);
    if(kind==='drink')k.rod(x+.006,y+.220,z,x+.042,y+.31,z,.013,'#c8b197');
    if(kind==='coffee')k.cyl(x-.018,y+.220,z,.124,.013,.124,'#9c7555');
    k.box(x+.16,y+.065,z+.043,.11,.021,.11,'#e2d9c7',.26);
  }else{
    k.cyl(x-.016,y+.077,z,.276,.043,.266,cream);
    if(kind==='soup'){
      k.cyl(x-.016,y+.137,z,.237,.104,.230,'#a7714e');
      for(let i=0;i<5;i++)k.ball(x-.074+i*.030,y+.191,z+Math.sin(i*1.4)*.043,.039,.018,.06,i%2?leaves:'#d6c8a0');
    }else if(kind==='burger'){
      mealBurger(k,x-.018,y+.088,z);
    }else if(kind!=='empty'){
      for(let i=0;i<5;i++)k.ball(x-.095+(i%3)*.069,y+.130,z+(i<3?-.043:.042),.083,.062,.088,
        kind==='bread'?'#b98a53':i%3?'#b68456':kind==='rice'?cream:leaves);
    }
    if(!['burger','bread','empty'].includes(kind))for(const d of [-.014,.014])k.rod(x+.13+d,y+.071,z-.119,x+.16+d,y+.076,z+.134,.012,'#967857');
  }
}

export function mealBurger(k,x,y,z){
  k.cyl(x,y+.024,z,.174,.051,.176,'#b38958');
  k.cyl(x,y+.058,z,.183,.019,.184,'#879451');
  k.cyl(x,y+.073,z,.169,.023,.171,'#9e5b3b');
  k.ball(x,y+.105,z,.18,.079,.18,'#c9955a');
  for(let i=0;i<6;i++)k.ball(x-.045+i*.019,y+.143,z+Math.sin(i*7)*.04,.009,.004,.01,'#e8d9ae');
}
