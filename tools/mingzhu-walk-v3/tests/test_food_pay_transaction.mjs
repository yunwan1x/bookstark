import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The real source transaction and real restaurant handlers, with actual isolated
// Node Web Storage. DOM, phone refresh and audio observation interfaces are
// lightweight recorders in this test (not a browser/full city render).
if(!process.argv.includes('--storage-child')){
  const supported=process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')&&process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('virtual food purchase does not commit until storage succeeds; same menu retry, receipt and other ledger actions', {skip:!supported},()=>{
    const r=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file=:memory:',fileURLToPath(import.meta.url),'--storage-child'],{encoding:'utf8',timeout:90000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stderr+r.stdout);assert.match(r.stdout,/FOOD_PAY_TRANSACTION_PASS/);
    console.log(r.stdout.trim());
  });
}else{
  assert(process.execArgv.includes('--localstorage-file=:memory:'));
  assert.equal(localStorage.constructor.name,'Storage');assert.equal(localStorage.length,0);
  const {transact,readCareer,storageKey}=await import('../src/gameplay/city-contracts.js');
  const {foodOrder,foodSite,readyAt}=await import('../src/commerce/food-orders.js');
  const {mealService}=await import('../src/commerce/meal-service.js');
  const {restaurantMenu}=await import('../src/commerce/food-menu.js');
  const {toys}=await import('../src/gameplay/toy-catalog.js');
  const fleetKey='mz-fleet-print-v1',fleet=localStorage.getItem(fleetKey);
  assert.equal(localStorage.length,1);assert.equal(localStorage.key(0),fleetKey);
  assert(/^(0|[1-9]\d*)$/.test(fleet)&&Number(fleet)<=4294967295);
  const source=readFileSync(new URL('../src/gameplay/city-dispatch.js',import.meta.url),'utf8');
  const integration=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
  const oldGuard="if(action?.kind==='building'||action?.kind?.startsWith('toy-'))return false;";
  const newGuard="if(action?.kind==='building'||action?.kind?.startsWith('toy-')||action?.kind==='food-pay')return false;";
  assert.equal(source.split(newGuard).length,2);
  const original=source.replace(newGuard,oldGuard);
  function part(s,a,b){
    assert.equal(s.split(a).length,2,a);
    const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(j>i,b);return s.slice(i,j);
  }
  const walletCode=part(integration,'const __mzMealWallet={','\n};')+'\n};';
  const bindWallet=new Function('__mzDispatch','__mzAudio','__mzMarkets','P9','vxt',walletCode+'\nreturn __mzMealWallet;');
  let events=[],attempts=[],watch=false,injected=null;
  const record=(...x)=>events.push(x);
  function makeOwner(s){
    const commit=part(s,'  function commit(action){','  function refresh(){');
    const meal=part(s,'    mealAt(key){','    changeToy(action){');
    const initial=part(s,'  let raw;try{raw=localStorage.getItem(storageKey);}catch{}','  let state=readCareer(raw)');
    const create=new Function('transact','readCareer','storageKey','foodOrder','record',initial+`
      let state=readCareer(raw);
      function refresh(){record('refresh');}
      const audio={playDoorChime(){record('chime');}};
      ${commit}
      return {get state(){return state;},get raw(){return raw;},commit,${meal}
      };
    `);
    const owner=create(transact,readCareer,storageKey,foodOrder,record);
    const wallet=bindWallet(owner,{playGateScan(){record('screen-chime');}},{pack(color){record('pack',color);}}, {userData:{mzRig:{}}},0);
    return {owner,wallet};
  }
  // Sufficient element interface to execute the actual mealService DOM factory
  // and its installed onclick handlers; no simulated purchase implementation.
  class Element{
    constructor(tag){this.tagName=tag;this.children=[];this.parent=null;this.attrs=new Map();this.dataset={};this.textContent='';this.open=false;this.disabled=false;}
    append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
    replaceChildren(...nodes){for(const node of this.children)node.parent=null;this.children=[];this.append(...nodes);}
    setAttribute(k,v){this.attrs.set(k,String(v));}
    getAttribute(k){return this.attrs.get(k)??null;}
    get isConnected(){return this===document.body||!!this.parent?.isConnected;}
    showModal(){assert(this.isConnected);this.open=true;}
    close(){this.open=false;}
    remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}
  }
  globalThis.document={body:new Element('body'),createElement:tag=>new Element(tag)};
  const find=(node,pred)=>[...(pred(node)?[node]:[]),...node.children.flatMap(x=>find(x,pred))];
  const getPay=()=>{const rows=find(document.body,n=>n.tagName==='button'&&n.getAttribute('aria-label')==='点鸡腿堡，¥21');assert.equal(rows.length,1);return rows[0];};
  const getBalance=()=>find(document.body,n=>n.className==='meal-balance')[0]?.textContent;
  const copy=v=>JSON.parse(JSON.stringify(v));
  const toast=(...x)=>record('toast',...x);
  const proto=Object.getPrototypeOf(localStorage),desc=Object.getOwnPropertyDescriptor(proto,'setItem');
  const nativeSet=(k,v)=>Reflect.apply(desc.value,localStorage,[k,v]);
  Object.defineProperty(proto,'setItem',{...desc,value:function(k,v){
    if(k!==storageKey||!watch)return Reflect.apply(desc.value,this,[k,v]);
    const attempt={bytes:Buffer.byteLength(v),value:v};attempts.push(attempt);
    if(injected){attempt.outcome=injected;throw new DOMException('Controlled pre-write failure',injected);}
    try{const r=Reflect.apply(desc.value,this,[k,v]);attempt.outcome='stored';return r;}
    catch(e){attempt.outcome=e.name;throw e;}
  }});
  let now=1700000000000;const actualNow=Date.now;Date.now=()=>now;
  const menu=0,sku=0,item=restaurantMenu(menu)[sku],key=foodSite({x:0,z:0,themeId:menu}),name='游戏点餐测试';
  assert.equal(item.name,'鸡腿堡');assert.equal(item.price,21);
  const base=JSON.stringify(readCareer('{"cash":73}'));
  const payAction={kind:'food-pay',key,name,menu,sku,mode:'dine',at:now};
  const draft=JSON.stringify(transact(readCareer(base),payAction));
  function begin(){events=[];attempts=[];watch=true;}
  function stop(){watch=false;}
  function setup(code,raw=base,serving=()=>true){
    stop();injected=null;localStorage.removeItem('qa-food-only-filler');nativeSet(storageKey,raw);
    document.body.replaceChildren();now=1700000000000;events=[];attempts=[];
    const x=makeOwner(code),service=mealService({wallet:x.wallet,key,menu,name,serving});return {...x,service};
  }
  function snapshot(x){return copy({live:x.owner.state,cold:readCareer(localStorage.getItem(storageKey)),raw:localStorage.getItem(storageKey),active:x.service.active,prompt:x.service.prompt,cash:x.wallet.cash,events,attempts});}
  function clickPay(x){
    x.service.ask(toast);assert(x.service.active);assert.equal(getBalance(),'游戏钱包　¥'+x.wallet.cash);
    const btn=getPay();assert(!btn.disabled);begin();btn.onclick();stop();return snapshot(x);
  }
  function fill(){
    let low=0,high=6_000_000;
    while(low+1<high){const mid=Math.floor((low+high)/2);try{nativeSet('qa-food-only-filler','x'.repeat(mid));low=mid;}catch(e){assert.equal(e.name,'QuotaExceededError');high=mid;}}
    nativeSet('qa-food-only-filler','x'.repeat(low));assert.throws(()=>nativeSet(storageKey,draft),{name:'QuotaExceededError'});
    assert.equal(localStorage.getItem(storageKey),base);return low;
  }
  function quotaCase(code,fixed){
    const x=setup(code),filler=fill(),failure=clickPay(x);
    assert.equal(failure.active,false);assert.equal(failure.raw,base);
    assert.equal(failure.attempts.length,1);assert.equal(failure.attempts[0].value,draft);
    assert.equal(failure.attempts[0].outcome,'QuotaExceededError');
    if(fixed){
      assert.deepEqual(failure.live,failure.cold);assert.equal(failure.cash,73);assert.equal(failure.live.foodSerial,0);
      assert.deepEqual(failure.events,[['toast',name,'余额或订单已更新，请重新查看餐牌。']]);
      const repeated=clickPay(x);assert.deepEqual(repeated,failure);
    }else{
      assert.equal(failure.cash,52);assert.equal(failure.live.foodOrders.length,1);assert.equal(failure.cold.cash,73);
      assert.deepEqual(failure.events,[['refresh'],['chime'],['toast','已下单 · 鸡腿堡','取餐号 001。请留意取餐屏。']]);
    }
    localStorage.removeItem('qa-food-only-filler');
    let retry;
    if(fixed){
      retry=clickPay(x);assert.equal(retry.raw,draft);assert.equal(retry.cash,52);assert.deepEqual(retry.live,retry.cold);
      assert.equal(retry.attempts.length,1);assert.equal(retry.attempts[0].outcome,'stored');assert.deepEqual(retry.events,[['refresh'],['chime'],['toast','已下单 · 鸡腿堡','取餐号 001。请留意取餐屏。']]);
      begin();assert.equal(x.wallet.change('pay',payAction),false);stop();assert.equal(attempts.length,0);assert.deepEqual(events,[]);
    }else{
      begin();x.service.ask(toast);assert.equal(x.service.active,false);assert.equal(x.wallet.change('pay',payAction),false);stop();
      retry=snapshot(x);assert.equal(retry.raw,base);assert.equal(retry.attempts.length,0);assert.equal(retry.events[0][1],'取餐号 001');
    }
    x.service.dispose();return {filler,failure,retry};
  }
  function normal(code){
    const x=setup(code),payment=clickPay(x);assert.equal(payment.raw,draft);
    begin();assert.equal(x.wallet.change('pay',payAction),false);assert(x.service.collect(toast));stop();assert.equal(attempts.length,0);const premature=snapshot(x);
    now=readyAt(x.service.current);begin();assert(x.service.collect(toast));stop();const collected=snapshot(x);assert(collected.live.foodOrders[0].served);assert.deepEqual(collected.live,collected.cold);
    begin();assert(x.service.eat(toast));stop();assert.equal(attempts.length,0);
    now+=4000;begin();x.service.update(toast);stop();const eaten=snapshot(x);assert.equal(eaten.live.foodOrders.length,0);assert.equal(eaten.live.foodReceipts.length,1);assert.deepEqual(eaten.live,eaten.cold);assert.equal(eaten.cash,52);
    x.service.dispose();
    const poor=setup(code,JSON.stringify(readCareer('{"cash":0}')));
    poor.service.ask(toast);assert(getPay().disabled);begin();assert.equal(poor.wallet.change('pay',payAction),false);stop();assert.equal(attempts.length,0);const insufficient=snapshot(poor);poor.service.dispose();
    const closed=setup(code,base,()=>false);begin();closed.service.ask(toast);stop();assert.equal(closed.service.active,false);assert.equal(attempts.length,0);const closedService=snapshot(closed);closed.service.dispose();
    const conflict=setup(code);const other=JSON.stringify(readCareer('{"cash":66}'));nativeSet(storageKey,other);const conflicted=clickPay(conflict);assert.equal(conflicted.cash,66);assert.equal(conflicted.raw,other);assert.equal(conflicted.attempts.length,0);assert.deepEqual(conflicted.live,conflicted.cold);conflict.service.dispose();
    return {payment,premature,collected,eaten,insufficient,closedService,conflicted};
  }
  function negativeControls(code){
    const output=[];
    for(const [action,strict] of [[{kind:'building',service:'card'},true],[{kind:'toy-buy',id:toys[0].id},true],['park',false]]){
      const x=setup(code);assert(transact(x.owner.state,action));injected='SecurityError';begin();const answered=x.owner.commit(action);stop();assert.equal(answered,!strict);assert.equal(attempts[0].outcome,'SecurityError');assert.equal(localStorage.getItem(storageKey),base);output.push({answered,state:snapshot(x)});x.service.dispose();
    }
    // Intentionally retain existing unrelated food-collect/eat fail-open behavior.
    const next=transact(readCareer(base),payAction);
    const at=readyAt(next.foodOrders[0]);
    const served=transact(next,{kind:'food-collect',key,menu,id:1,at});
    for(const [kind,seed] of [['collect',next],['eat',served]]){
      const raw=JSON.stringify(seed),x=setup(code,raw);now=at;injected='SecurityError';
      begin();const answered=x.wallet.change(kind,{key,menu,id:1,at:now});stop();assert(answered);assert.equal(attempts[0].outcome,'SecurityError');
      assert.equal(localStorage.getItem(storageKey),raw);output.push({kind,answered,state:snapshot(x)});x.service.dispose();
    }
    return output;
  }
  try{
    const a=quotaCase(original,false),b=quotaCase(source,true);
    assert.equal(a.filler,b.filler);
    const normalA=normal(original),normalB=normal(source);assert.deepEqual(normalB,normalA);
    const controlsA=negativeControls(original),controlsB=negativeControls(source);assert.deepEqual(controlsB,controlsA);
    assert.equal(localStorage.getItem(fleetKey),fleet);
    console.log('FOOD_PAY_TRANSACTION_PASS '+JSON.stringify({quotaFiller:a.filler,quotaA:{cash:a.failure.cash,coldCash:a.failure.cold.cash,orders:a.failure.live.foodOrders.length,coldOrders:a.failure.cold.foodOrders.length,retry:a.retry.prompt},quotaB:{cash:b.failure.cash,coldCash:b.failure.cold.cash,orders:b.failure.live.foodOrders.length,coldOrders:b.failure.cold.foodOrders.length,retryCash:b.retry.cash,coldOrder:b.retry.cold.foodOrders.length},actualUIHandlers:true,scopeOnly:true,normalCases:Object.keys(normalA),unrelatedInjectedControls:controlsA.length,fleetUnchanged:true}));
  }finally{
    stop();Date.now=actualNow;Object.defineProperty(proto,'setItem',desc);
    localStorage.removeItem(storageKey);localStorage.removeItem('qa-food-only-filler');assert.equal(localStorage.getItem(fleetKey),fleet);
  }
}
