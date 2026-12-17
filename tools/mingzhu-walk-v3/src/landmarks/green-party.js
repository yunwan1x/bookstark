import {homeTelevision} from '../buildings/home-television.js';
import {toys} from '../gameplay/toy-catalog.js';
import {toyParts,toyObject} from '../gameplay/toy-models.js';
import {homeShows} from '../gameplay/toy-shows.js';

function icon(toy,alt){
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=172;canvas.setAttribute('aria-hidden','true');
  const g=canvas.getContext('2d');
  g.fillStyle='#173d3120';g.beginPath();g.ellipse(160,153,62,10,0,0,Math.PI*2);g.fill();
  const parts=toyParts(toy,alt).sort((a,b)=>a[3]+a[6]/2-b[3]-b[6]/2);
  for(const [shape,x,y,z,w,h,d,color] of parts){
    const X=160+145*x-17*z,Y=154-140*y+10*z,W=w*145,H=h*140;
    g.fillStyle=color;g.beginPath();
    if(shape==='ball')g.ellipse(X,Y,W/2,H/2,0,0,Math.PI*2);
    else g.roundRect(X-W/2,Y-H/2,W,H,Math.min(W/3,H/3,5));
    g.fill();
  }
  return canvas;
}
export function partyMenu({dispatch,prepare,travel}){
  const dialog=document.createElement('dialog');dialog.id='green-party';
  dialog.innerHTML='<header><div><small></small><h2></h2></div><button type="button" aria-label="关闭">×</button></header><div class="party-body"></div><footer role="status"></footer>';
  document.body.append(dialog);const el=s=>dialog.querySelector(s);
  el('header button').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.code==='KeyF'||e.code==='KeyB')dialog.close();});
  const body=el('.party-body'),note=el('footer');
  const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;};
  function open(mode,media){
    prepare();dialog.dataset.mode=mode;
    if(!dialog.open)dialog.showModal();
    note.textContent='';
    if(media){
      el('small').textContent='华地润园　3 栋 201';
      media.watch(mode,dialog);note.textContent='关闭窗口后仍可在房间里看，点「关机」结束播放。';return;
    }
    const shop=mode==='shop',sofa=mode==='sofa';
    function render(message){
      const {toys:bag,cash}=dispatch.state;
      const count=bag.filter(v=>v.slot!==null).length;
      el('h2').textContent=shop?'绿光派对':sofa?'客厅沙发':'玩具背包';
      el('small').textContent=(shop?'正大广场 1F':sofa?'3 栋 201':'随身物品')+'　·　余额 ¥'+cash;
      const grid=document.createElement('div');grid.className='toy-grid';
      const pos=body.scrollTop;body.replaceChildren(grid);
      let focus;
      for(const item of toys){
        const own=bag.find(v=>v.id===item.id),placed=own&&own.slot!==null;
        if(!shop&&!own)continue;
        const card=document.createElement('article'),title=document.createElement('strong'),line=document.createElement('span');
        title.textContent=item.name;
        line.textContent=own?(placed?'201 沙发 · 第 '+(own.slot+1)+' 座':'随身携带'):(item.kind==='mech'?'机甲 / 小车双形态':'绿光收藏系列');
        card.append(icon(item,own?.alt),title,line);
        function action(label,kind,done,disabled){
          const b=button(label,()=>{
            const ok=dispatch.changeToy({kind:'toy-'+kind,id:item.id});
            render(ok?item.name+' · '+done:'操作未完成，请核对余额和存档。');
            grid.parentNode?.focus();
            body.querySelector('button[data-id="'+item.id+'"]:not(:disabled)')?.focus({preventScroll:true});
          });
          b.dataset.id=item.id;b.dataset.action=kind;b.disabled=!!disabled;
          if(!disabled)focus??=b;
          card.append(b);
        }
        if(!own)action('¥'+item.price+'　购买','buy','已放入背包',cash<item.price);
        else{
          if(sofa)action(placed?'收回背包':count>=3?'沙发已满':'放上沙发',placed?'carry':'display',placed?'已收回':'已摆好',!placed&&count>=3);
          if(item.kind==='mech')action(own.alt?'变成机甲':'变成小车','transform','变形成功');
        }
        grid.append(card);
      }
      if(!grid.children.length)grid.textContent='还没有玩具，去正大广场一楼逛逛吧。';
      const bar=document.createElement('nav');
      if(!shop)bar.append(button('去绿光派对',()=>{dialog.close();travel('greenParty');}));
      if(shop)bar.append(button('查看背包',()=>open('bag')));
      if(!sofa)bar.append(button('回家 · 3 栋 201',()=>{dialog.close();travel('greenHome');}));
      body.append(bar);body.scrollTop=pos;
      note.textContent=message||(sofa?'沙发已摆放 '+count+' / 3 件，可随时收回背包。':shop?(cash<8?'余额不足，可通过城市委托赚取游戏币。':'每款可收藏一件，购买后自动放入背包。'):'走近 201 客厅的黑色沙发按 F，或点屏幕上的摆放按钮。');
    }
    render();
  }
  return {open,prepare,get active(){return dialog.open||!!document.querySelector('#home-tv[open]');}};
}

export function partyHome(T,m,home,menu,dispatch,seat){
  const tv=homeTelevision(T,m,home,menu.prepare,seat);
  const screens=homeShows(T,m,home);
  const display=new T.Group();display.name='201 · 沙发玩具';home.add(display);
  let last;
  function update(dt){
    screens.update(dt);
    const bag=dispatch.state.toys;
    if(last===bag)return;
    last=bag;
    display.traverse(mesh=>{if(mesh.isInstancedMesh)mesh.dispose();});display.clear();
    for(const entry of bag)if(entry.slot!==null){
      const item=toys.find(t=>t.id===entry.id);
      toyObject(T,m,display,item,3.24,.53,7.76+.77*(entry.slot-1),.48,Math.PI/2+.12*(entry.slot-1),entry.alt);
    }
  }
  function action(x,z){
    const options=[
      ['摆放沙发玩具',Math.hypot(x-3.36,Math.max(0,Math.abs(z-7.76)-.94)),1.28],
      ['打开平板看动画',Math.hypot(x-3.1,z-6.06),1.42],
      [tv.on?'电视遥控器':'打开电视直播',Math.hypot(x-5.78,z-8.04),1.58],
    ];
    return options.filter(v=>v[1]<=v[2]).sort((a,b)=>a[1]-b[1])[0]?.[0]??'';
  }
  function use(prompt){
    if(prompt==='摆放沙发玩具')menu.open('sofa');
    else if(prompt==='打开平板看动画')menu.open('tablet',screens);
    else if(prompt==='打开电视直播'||prompt==='电视遥控器')tv.open();
    else return false;
    return true;
  }
  return {action,use,update,tv,stop(){screens.stop();tv.stop();}};
}
