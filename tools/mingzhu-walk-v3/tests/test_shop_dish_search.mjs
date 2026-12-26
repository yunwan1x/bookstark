import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

// Real production source catalog, door factory, stock r187 and menu providers.
// Controlled flat/open virtual test fixture, not a claim about city accessibility.
// The exact storeList closure is exercised without full city map/render or routing.
if(!process.argv.includes('--storage-child')){
  const supported=process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')&&process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('search real virtual restaurant dish names without changing shop records, ordering or other providers',{skip:!supported},()=>{
    const result=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file=:memory:',fileURLToPath(import.meta.url),'--storage-child'],{encoding:'utf8',timeout:90000});
    assert.ifError(result.error);assert.equal(result.status,0,result.stderr+result.stdout);assert.match(result.stdout,/SHOP_DISH_SEARCH_PASS/);
    console.log(result.stdout.trim());
  });
}else{
  assert(process.execArgv.includes('--localstorage-file=:memory:'));
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  function excerpt(s,a,b){
    assert.equal(s.split(a).length,2,a);const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(j>i,b);return s.slice(i,j);
  }
  const C=createRequire(import.meta.url)(process.env.MZ_SEARCH_NATIVE_CANVAS||'@napi-rs/canvas');
  globalThis.document={createElement(name){assert.equal(name,'canvas');return C.createCanvas(1,1);}};
  globalThis.Path2D=C.Path2D;
  const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js');
  const prefix=excerpt(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
  const namespace=excerpt(integration,'const __mzTHREE = {','\n};')+'\n};';
  const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+namespace+';return __mzTHREE;')(()=>{throw new Error('No renderer in this search fixture');});
  const {planStorefronts}=await import('../src/commerce/shop-layout.js');
  const {shopHours}=await import('../src/commerce/city-commerce.js');
  const {restaurantMenu}=await import('../src/commerce/food-menu.js');
  const {streetTenant,plazaTenant}=await import('../src/commerce/tenants.js');
  const {streetMaterials}=await import('../src/world/community-street.js');
  const {contactTexture}=await import('../src/environment/atmosphere.js');
  const {venueDoors}=await import('../src/landmarks/venues/venue-doors.js');
  assert.equal(localStorage.length,1);assert.equal(localStorage.key(0),'mz-fleet-print-v1');
  const fleet=localStorage.getItem('mz-fleet-print-v1');assert(/^(0|[1-9]\d*)$/.test(fleet)&&Number(fleet)<=4294967295);
  const ground=()=>0;
  const shops=planStorefronts({mapped:[],additional:[],buildings:[],roads:[],features:[],ground,places:{}});
  assert.equal(shops.length,577);assert(shops.every(s=>s.surveyedBay));
  for(const s of shops)s.hours=shopHours(s);
  const scene=new T.Scene(),materials=streetMaterials(T,contactTexture(T));
  const doors=venueDoors(T,scene,{},shops,ground,materials,()=>true,()=>true).shops;
  assert.equal(doors.length,577);assert(doors.every(d=>d.shop.surveyedBay&&Array.isArray(d.arrival)));
  const source=read('src/ui/drive-map.js');
  const scope=excerpt(source,' function storeList(q){',' function venueList(q){');
  const oldExpr='dishes?.map(i=>i[0])',newExpr='dishes?.map(i=>i.name)';
  assert.equal(scope.split(newExpr).length,2);assert.equal(scope.split(oldExpr).length,1);
  const oldScope=scope.replace(newExpr,oldExpr);
  assert(integration.includes('buildings:()=>__mzBuildings,shops:()=>__mzDoors.shops'));
  const restaurant=doors.filter(d=>restaurantMenu(d.shop.themeId)),other=doors.filter(d=>!restaurantMenu(d.shop.themeId));
  assert.equal(restaurant.length,214);assert.equal(new Set(restaurant.map(d=>d.shop.themeId)).size,15);
  const menus=[...new Set(restaurant.flatMap(d=>restaurantMenu(d.shop.themeId).map(i=>i.name)))].sort();
  assert.equal(menus.length,45);
  assert(restaurant.every(d=>restaurantMenu(d.shop.themeId).every(i=>typeof i.name==='string'&&!Array.isArray(i)&&i[0]===undefined)));
  const same=[];const changed=[];
  const origins=[{x:0,z:0},{x:125,z:-250}]; // synthetic game test observers, not a route.
  const findScope=(code,origin,byKey,buildingProvider)=>new Function('buildings','start','shops','byKey','restaurantMenu','streetTenant','plazaTenant',code+'return storeList;')(()=>buildingProvider,origin,()=>doors,byKey,restaurantMenu,streetTenant,plazaTenant);
  const normalize=t=>t.toLowerCase().trim();
  const hit=(title,q)=>normalize(title).includes(normalize(q));
  const productName=d=>restaurantMenu(d.shop.themeId)?.map(i=>i.name)??streetTenant(d.shop)?.items.map(i=>i.name)??[];
  const existingName=d=>d.name+' '+d.subtitle;
  const distance=(origin,coords)=>Math.hypot(coords[0]-origin.x,coords[1]-origin.z);
  function expectedRetail(q,origin,copyNames){
    return doors.filter(d=>hit(existingName(d)+' '+(copyNames?productName(d).join(' '):(restaurantMenu(d.shop.themeId)?'':productName(d).join(' '))),q))
      .map(d=>({key:'retail-'+d.key,text:d.name,name:d.name,coords:d.arrival,building:true,storeDoor:true,tenant:(restaurantMenu(d.shop.themeId)?null:streetTenant(d.shop))??{hours:d.shop.hours},distance:distance(origin,d.arrival)}));
  }
  const catalogNames=[...new Set(doors.map(d=>d.name))], captions=[...new Set(doors.map(d=>d.subtitle))];
  const goods=[...new Set(other.flatMap(d=>productName(d)))];
  for(const origin of origins){
    // Exact existing restaurant/catalog scope without unrelated providers.
    const old=findScope(oldScope,origin,new Map(),null),next=findScope(scope,origin,new Map(),null);
    for(const q of menus){
      const A=old(q),B=next(q);
      const expected=expectedRetail(q,origin,true).sort((a,b)=>a.distance-b.distance);
      assert.deepEqual(B,expected);
      const rawExpected=expectedRetail(q,origin,false).sort((a,b)=>a.distance-b.distance);
      assert.deepEqual(A,rawExpected);
      const keys=new Set(A.map(x=>x.key));assert.deepEqual(B.filter(x=>keys.has(x.key)),A);
      if(B.length>A.length)changed.push([q,A.length,B.length]);else{assert.deepEqual(A,B);same.push(q);}
    }
    assert.deepEqual(old(''),next(''));assert.equal(next('').length,577);
    for(const q of [...catalogNames,...captions,...goods,'文具','MECH-IMPOSSIBLE-QUERY','  冰美式  ']){
      const A=old(q),B=next(q),expected=expectedRetail(q,origin,true).sort((a,b)=>a.distance-b.distance);
      assert.deepEqual(B,expected);
      const keys=new Set(A.map(r=>r.key));assert.deepEqual(B.filter(r=>keys.has(r.key)),A);
      if(goods.includes(q)&&!menus.some(m=>hit(m,q)))assert.deepEqual(B,A);
    }
    assert.deepEqual(old('文具'),next('文具'));assert.equal(next('文具').length,10);
    assert.deepEqual(next('MECH-IMPOSSIBLE-QUERY'),[]);
    assert.deepEqual(next('冰美式'),next('  冰美式  '));
    // Original mixed providers: actual plazaTenant recipes; byKey positions
    // and building provider are explicitly synthetic sentinels for isolation.
    const keyList=['greenParty','mallBasement','mallCinema','visit-mixcEastDoor','visit-lianhuaMarketCourt','mallInterior','mallSecond','mallThird','mallFourth','mallFifth','mallSixth'];
    const byKey=new Map(keyList.map((key,i)=>[key,{key,text:'虚拟测试地点 '+i,coords:[i*2,2-i,0],building:true}]));
    const provider={stores(q,s){assert.equal(s,origin);return hit('合成建筑 测试路名',q)?[{key:'qa-provider-only',text:'合成建筑 测试路名',coords:[-2,2,0],distance:distance(s,[-2,2]),building:true}]:[];}};
    const mixA=findScope(oldScope,origin,byKey,provider),mixB=findScope(scope,origin,byKey,provider);
    const plazaQueries=[...new Set(Array.from({length:6},(_,level)=>[-1,1].map(side=>plazaTenant(level,side))).flat().flatMap(t=>[t.name,...t.items.map(i=>i.name)]))];
    for(const q of [...plazaQueries,'测试路名','虚拟测试地点','冰美式','']){
      const A=mixA(q),B=mixB(q),priorKeys=new Set(A.map(x=>x.key));
      // A tenant floor key may appear twice; both non-retail rows and
      // their actual provider identities must stay equal, not just keys.
      assert.deepEqual(B.filter(r=>!r.storeDoor),A.filter(r=>!r.storeDoor));
      assert.deepEqual(B.filter(r=>r.storeDoor&&priorKeys.has(r.key)),A.filter(r=>r.storeDoor));
      assert(B.every((v,i)=>!i||v.distance>=B[i-1].distance));
    }
    assert.deepEqual(mixA('测试路名'),mixB('测试路名'));assert(mixB('测试路名').some(r=>r.key==='qa-provider-only'));
  }
  assert.equal(changed.length,80);assert(changed.every(([,a,b])=>a===0&&b>0));assert.equal(changed.reduce((n,[,,b])=>n+b,0),1138);
  assert.equal(same.length,10);assert.equal(localStorage.getItem('mz-fleet-print-v1'),fleet);
  console.log('SHOP_DISH_SEARCH_PASS '+JSON.stringify({origins:origins.length,doors:doors.length,restaurantDoors:restaurant.length,themes:15,menuQueryCount:menus.length,restoredQueriesPerOrigin:40,restoredRowsPerOrigin:569,oldHitQueriesPerOrigin:5,shopNames:catalogNames.length,captions:captions.length,nonfoodProductQueries:goods.length,oldEmptyRows:577,mixedProvider:true,scopeOnly:true,fleetUnchanged:true}));
}
