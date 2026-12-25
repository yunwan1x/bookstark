const kinds=[
  ['bridge',/高架|匝道|互通|高速|桥下|桥面|viaduct|motorway|trunk/],
  ['water',/水岸|滨水|河岸|湖畔|湖岸|河道|水系|湿地|池塘|喷泉|water|river|lake|basin/],
  ['sport',/体育|球场|运动|操场|奥体|田径|训练|健身|stadium|pitch|fitness|basketball|tennis|athletic/],
  ['rail',/地铁|站台|轨道|车站|铁路|公交|railway/],
  ['school',/校园|校区|大学|教学|图书馆|中学|小学|学院|campus|school/],
  ['works',/工业|厂区|厂房|工地|施工|变电|水厂|仓储|物流|industrial|construction/],
  ['market',/商业|商街|商场|广场购物|超市|店铺|底商|商铺|山姆|正大广场|市场|夜市|retail|commercial/],
  ['garden',/公园|园林|绿地|绿轴|步道|花园|林荫|园路|park|forest|grass|recreation|garden|wood/],
  ['home',/小区|住宅|家园|居民|社区|润园|邻里|居住|公馆|residential/],
];
export function areaKind(text){return kinds.find(([,r])=>r.test(text))?.[0]??'street';}
function contains(ring,x,z){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)yes=!yes;
}return yes;}
// The surveyed water outlines are static. Only an explicit owner may index
// their edges; the ordinary atlas keeps its original live ring semantics.
// A ray can cross an edge only in its z interval. Keep each candidate row in
// the old edge order and perform the original crossing arithmetic unchanged.
function waterRows(ring){
  const rows=new Map();let memberships=0;
  if(!Array.isArray(ring)||Object.getPrototypeOf(ring)!==Array.prototype)return null;
  for(let i=0;i<ring.length;i++){
    const point=Object.getOwnPropertyDescriptor(ring,i);
    if(!point||!Object.hasOwn(point,'value')||!Array.isArray(point.value)||Object.getPrototypeOf(point.value)!==Array.prototype)return null;
    for(const axis of [0,1]){
      const coordinate=Object.getOwnPropertyDescriptor(point.value,axis);
      if(!coordinate||!Object.hasOwn(coordinate,'value')||!Number.isFinite(coordinate.value))return null;
    }
  }
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const b=ring[i][1],d=ring[j][1];if(b===d)continue;
    const lo=Math.floor(Math.min(b,d)/160),hi=Math.floor(Math.max(b,d)/160),count=hi-lo+1;
    // A pathological long or unusual ring uses the original loop instead.
    if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||count>64||memberships+count>65536)return null;
    memberships+=count;
    for(let k=lo;k<=hi;k++){
      let row=rows.get(k);if(!row)rows.set(k,row=[]);row.push(i);
    }
  }
  return rows;
}
function waterContains(zone,x,z){
  if(!zone.waterRows)return contains(zone.ring,x,z);
  const row=zone.waterRows.get(Math.floor(z/160));if(!row)return false;
  const ring=zone.ring;let yes=false;
  for(const i of row){
    const j=i?i-1:ring.length-1,[a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)yes=!yes;
  }
  return yes;
}
export function areaAtlas(features,staticWater=false){
  const waterCells=staticWater?new Map():null;
  const cells=new Map(),key=(x,z)=>Math.floor(x/160)+','+Math.floor(z/160),all=new Map();const landmarks=new Map(),streets=new Map();
  for(const [category,,name,kind,,ring] of features){
    if(category==='road'&&name){
      for(let i=1;i<ring.length;i++){
        const [x,z]=ring[i-1],[X,Z]=ring[i],dx=X-x,dz=Z-z;
        const segment={x,z,dx,dz,length2:dx*dx+dz*dz||1,name};
        for(let a=Math.floor((Math.min(x,X)-72)/160);a<=Math.floor((Math.max(x,X)+72)/160);a++)
          for(let b=Math.floor((Math.min(z,Z)-72)/160);b<=Math.floor((Math.max(z,Z)+72)/160);b++){
            const id=a+','+b,bucket=streets.get(id)??[];bucket.push(segment);streets.set(id,bucket);
          }
      }
    }
    if(!['water','land','park'].includes(category)||ring.length<3)continue;
    const xs=ring.map(v=>v[0]),zs=ring.map(v=>v[1]);
    const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
    const zone={kind:areaKind([category,name,kind].join(' ')),water:category==='water',ring,area:(east-west)*(south-north)};
    if(waterCells&&zone.water)zone.waterRows=waterRows(ring);
    for(let x=Math.floor(west/160);x<=Math.floor(east/160);x++)for(let z=Math.floor(north/160);z<=Math.floor(south/160);z++){
      const id=x+','+z,group=cells.get(id)??[];group.push(zone);cells.set(id,group);
    }
  }
  for(const [id,bucket] of cells){
    bucket.sort((a,b)=>a.area-b.area);
    if(waterCells){const water=bucket.filter(v=>v.water);if(water.length)waterCells.set(id,water);}
  }
  function index(select,places){
    all.clear();landmarks.clear();
    for(const node of select.options){
      const text=node.textContent,coords=places[node.value],kind=areaKind(text);
      const item={key:node.value,alias:node.dataset.alias,text,kind,coords,group:node.parentElement?.label??''};
      if(node.dataset.scenicView==='1')item.scenicView=true;
      all.set(item.key,item);
      if(coords){const k=key(...coords),bucket=landmarks.get(k)??[];bucket.push(item);landmarks.set(k,bucket);}
    }
  }
  function at(x,z,elevation){
    let near=null,min=Infinity;
    const cx=Math.floor(x/160),cz=Math.floor(z/160);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)for(const p of landmarks.get(i+','+j)??[]){
      const dx=p.coords[0]-x,dz=p.coords[1]-z,dy=(p.coords[3]??0)-elevation;
      const d=dx*dx+dz*dz+dy*dy*9;if(d<min){near=p;min=d;}
    }
    const area=(cells.get(key(x,z))??[]).find(v=>v.kind!=='street'&&contains(v.ring,x,z));
    let road='',distance=72*72;
    if(min>=130*130)for(const s of streets.get(key(x,z))??[]){
      const t=Math.max(0,Math.min(1,((x-s.x)*s.dx+(z-s.z)*s.dz)/s.length2));
      const d=(x-s.x-t*s.dx)**2+(z-s.z-t*s.dz)**2;if(d<distance){road=s.name;distance=d;}
    }
    return {kind:near&&min<52*52&&near.kind!=='street'?near.kind:area?.kind??(min<140*140?near?.kind:'street')??'street',name:near&&min<130*130?near.text:road||'街区道路'};
  }
  return {index,at,all,waterAt(x,z){
    if(!waterCells||!Number.isFinite(x)||!Number.isFinite(z))return (cells.get(key(x,z))??[]).some(v=>v.water&&contains(v.ring,x,z));
    return (waterCells.get(key(x,z))??[]).some(v=>waterContains(v,x,z));
  }};
}

export function placeFinder(select,atlas,go,guide,auto){
  const ride=document.getElementById('place-auto');
  const input=document.getElementById('place-search'),results=document.getElementById('place-matches');
  const star=document.getElementById('place-star'),nav=document.getElementById('place-guide');
  const tabs=[document.getElementById('place-saved'),document.getElementById('place-recent')];
  const storageKey='mingzhu.v3.places';
  let favorites=[],recent=[],panel=null,shown=0,found=[],cursor=0;
  try{
    const data=JSON.parse(localStorage.getItem(storageKey));
    if(Array.isArray(data?.favorites))favorites=data.favorites.filter(key=>typeof key==='string');
    if(Array.isArray(data?.recent))recent=data.recent.filter(key=>typeof key==='string').slice(0,12);
  }catch{}
  function store(){try{localStorage.setItem(storageKey,JSON.stringify({favorites,recent}));}catch{}}
  const normalize=q=>q.toLowerCase().replace(/[\s·・｜、（）()]/g,'');
  const aliases={bridge:'高架桥高架匝道',sport:'体育馆球场运动',water:'水岸河湖',school:'学校校园',works:'工业园工厂',market:'商业街商场',garden:'公园绿地',home:'小区住宅',rail:'交通地铁',street:'街道'};
  const terms={'骑手与街坊':'外卖 配送 生活 人物 动物 小狗 小孩','街区地标':'地标 标志物 建筑 景点 街区导览','城市生活':'市政设施 公共设施 城市家具 社区生活','街头摊贩':'摆摊 小吃摊 市集 路边摊','可进入的场馆和店铺':'室内 入馆 进店','街道路牌':'交通标志 指路牌'};
  const search=new WeakMap();
  const items=()=>Array.from(atlas.all.values(),p=>{
    if(!search.has(p))search.set(p,{...p,search:normalize([p.text,p.alias,p.key,p.group,terms[p.group]??''].join(' '))});
    return search.get(p);
  });
  function canGuide(p){return !p?.scenicView&&Number.isFinite(p?.coords?.[0])&&Number.isFinite(p.coords[1]);}
  function sync(){
    ride.disabled=nav.disabled=!canGuide(atlas.all.get(select.value));
    const saved=favorites.includes(select.value);
    star.textContent=saved?'★':'☆';star.setAttribute('aria-pressed',String(saved));
    star.setAttribute('aria-label',saved?'取消收藏当前地点':'收藏当前地点');
  }
  function navigate(p){if(!canGuide(p))return;select.value=p.key;clear();sync();guide(p);}
  function travel(p){if(!canGuide(p))return;select.value=p.key;clear();sync();auto(p);}
  ride.onclick=()=>travel(atlas.all.get(select.value));
  nav.onclick=()=>navigate(atlas.all.get(select.value));select.addEventListener('change',sync);sync();
  star.onclick=()=>{
    const key=select.value;if(!atlas.all.has(key))return;
    favorites=favorites.includes(key)?favorites.filter(item=>item!==key):[key,...favorites];
    store();sync();if(panel==='saved')showPanel('saved');
  };
  function clear(){
    input.removeAttribute('aria-activedescendant');results.replaceChildren();results.hidden=true;input.value='';panel=null;found=[];
    for(const tab of tabs)tab.setAttribute('aria-pressed','false');
  }
  function pick(p){select.value=p.key;clear();input.blur();go.click();}
  function match(q){
    const tokens=q.trim().split(/\s+/).map(normalize).filter(Boolean);
    if(!tokens.length)return [];
    return items().map(p=>{
      const text=normalize(p.text),hay=p.search+(aliases[p.kind]??'');
      if(!tokens.every(term=>hay.includes(term)))return [p,5];
      const priority=text===tokens.join('')?0:tokens.every(term=>text.includes(term))?1:2;
      return [p,priority+(favorites.includes(p.key)?0:.15)];
    }).filter(([,priority])=>priority<5).sort((a,b)=>a[1]-b[1]).map(([p])=>p);
  }
  function nextPage(){
    results.querySelector('.place-more')?.remove();
    for(const p of found.slice(shown,shown+18)){
      const b=document.createElement('button');b.type='button';b.textContent=p.text;b.title='前往'+p.text;b.onclick=()=>pick(p);
      const row=document.createElement('div');row.className='place-result';row.append(b);row.id='place-result-'+results.childElementCount;
      if(canGuide(p)){const link=document.createElement('button');link.type='button';link.textContent='导航';
        link.setAttribute('aria-label','导航至'+p.text);link.onclick=()=>navigate(p);row.append(link);
        const start=document.createElement('button');start.type='button';start.className='auto-link';
        start.textContent='自动';start.setAttribute('aria-label','自动前往'+p.text);
        start.onclick=()=>travel(p);row.append(start);}
      results.append(row);
    }
    shown+=18;
    if(shown<found.length){
      const more=document.createElement('button');more.type='button';more.className='place-more';more.textContent='显示更多地点';
      more.onclick=nextPage;results.append(more);
    }
  }
  function show(matches,empty){
    results.replaceChildren();results.hidden=false;found=matches;shown=cursor=0;results.scrollTop=0;
    if(found.length){nextPage();if(!panel)highlight(false);}else{input.removeAttribute('aria-activedescendant');results.textContent=empty;}
  }
  function showPanel(kind){
    input.value='';panel=kind;
    tabs[0].setAttribute('aria-pressed',String(kind==='saved'));tabs[1].setAttribute('aria-pressed',String(kind==='recent'));
    const keys=kind==='saved'?favorites:recent;
    show(keys.map(key=>atlas.all.get(key)).filter(Boolean),kind==='saved'?'还没有收藏地点':'还没有访问记录');
  }
  for(const [i,kind] of ['saved','recent'].entries())tabs[i].onclick=()=>{if(panel===kind)clear();else showPanel(kind);};
  input.addEventListener('input',()=>{
    const q=input.value.trim();if(!q){clear();return;}panel=null;
    for(const tab of tabs)tab.setAttribute('aria-pressed','false');
    show(match(q),'未找到地点，试试区域名或更短的关键词');
  });
  function highlight(scroll){
    results.querySelector('.current')?.classList.remove('current');
    const row=results.children[cursor];
    row.classList.add('current');
    input.setAttribute('aria-activedescendant',row.id);
    if(scroll)row.scrollIntoView({block:'nearest'});
  }
  input.setAttribute('aria-controls',results.id);
  input.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Escape'){
      e.preventDefault();
      if(input.value||!results.hidden)clear();
      else {input.blur();document.getElementById('menu-toggle').click();}
    }else if(found.length&&e.key==='Enter'){
      e.preventDefault();if(e.shiftKey)travel(found[cursor]);else pick(found[cursor]);
    }else if(found.length&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
      e.preventDefault();
      cursor=Math.min(found.length-1,Math.max(0,cursor+(e.key==='ArrowDown'?1:-1)));
      if(cursor>=shown)nextPage();
      highlight(true);
    }
  });
  go.addEventListener('click',clear);
  return {items,match,saved:key=>favorites.includes(key),visited(key){
    if(atlas.all.has(key)&&recent[0]!==key){recent=[key,...recent.filter(item=>item!==key)].slice(0,12);store();}
    sync();
  }};
}
