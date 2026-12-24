import {drawMetro,metroPins} from '../metro/drive-metro.js';
import {satelliteImage,watchSatelliteImage} from '../rendering/texture-image.js';
const pins={
 air:['#2866a6','#8bcdff','M12 2Q14 2 14 5V9L22 14V16L14 14V19L17 21V22L12 21L7 22V21L10 19V14L2 16V14L10 9V5Q10 2 12 2Z'],
 port:['#146f81','#85dfed','M7 11V6H17V11M12 6V3M3 13L12 9L21 13L18 19H6ZM12 10V18M3 21H21'],
 clinic:['#b64554','#ffadb7','M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z'],
 home:['#bd703c','#ffbe89','M3 11 12 3l9 8v10h-6v-7H9v7H3Z'],
 rail:['#336da5','#90caff','M5 17V6Q5 3 8 3H16Q19 3 19 6V17H5ZM5 11H19M9 17 5 21M15 17 19 21M9 14h.1M15 14h.1'],
 market:['#b95346','#ffa99c','M4 8H20L21 21H3ZM8 10V6a4 4 0 0 1 8 0v4'],
 garden:['#298266','#89d7a6','M12 21v-9m0 4L8 12m4 2 4-5M9 18C-2 18 3 4 20 3Q22 18 14 18'],
 school:['#795da2','#cbb1f2','M2 8 12 3l10 5-10 5ZM6 11v6l6 3 6-3v-6M22 8v8'],
 street:['#3d7180','#95d3dd','M12 21V3M3 5h15l3 3-3 3H3ZM20 14H6l-3 3 3 3h14Z'],
};
const symbols=new Map();
export function iconFor(item){
 if(item.station)return pins.rail;
 if(/机场|航站楼|候机/.test(item.text))return pins.air;
 if(/码头|合肥港|派河港|渡口/.test(item.text))return pins.port;
 if(/医院|卫生院|急救中心/.test(item.text))return pins.clinic;
 const kind=/正大广场|绿光派对|罍街/.test(item.text)?'market':/润园|住宅|小区|家园|花园|新村|世家/.test(item.text)?'home':
 /南站|高铁|普铁|货运|地铁|车站|站 [A-Z]/.test(item.text)?'rail':/湖|公园|大蜀山|乐园|观光车/.test(item.text)?'garden':
 /博物|剧院|图书|校区|小学|中学|大学/.test(item.text)?'school':item.kind;
 return pins[kind]??pins.street;
}
const names={mall:'正大广场',greenParty:'绿光派对',home:'华地润园',swanNorth:'天鹅湖',swanA:'天鹅湖站',
 museumWestGate:'安徽博物院',southNorthSquare:'合肥南站',nanyanNorthPark:'南艳湖',leijieSouth:'罍街',airportT2:'骆岗机场 T2',
 railHefei:'合肥站',railWest:'合肥西站',portHefei:'合肥港',portPaihe:'派河港',sunacLand:'融创乐园',
 oldTownGate:'逍遥津公园',hechaiNorthPortal:'合柴1972',dashuNorth:'大蜀山',mingzhuD1Walk:'明珠广场站 D1',hfutStationB:'翡翠湖校区'};
export const featured=Object.keys(names);
function title(item){
 if(item.station)return item.station.title+' '+item.label;
 return names[item.key]??(item.entrance?item.text.split(' · ').at(-1):item.text).replace(/（.+?）/g,'').split(' · ')[0].replace(/^(.{8}).{2,}$/, '$1…');
}
const clamp=(a,l,r)=>Math.min(r,Math.max(l,a));
const hypot=Math.hypot;
function lines(city){
 const paths={},labels=[];
 function add(kind,points){
  if(!points?.length)return;
  const line=paths[kind]??=new Path2D();
  line.moveTo(...points[0]);for(const [x,z] of points.slice(1))line.lineTo(x,z);
 }
 for(const [type,,name,kind,level,points] of city.zones){
  if(type==='road'&&level>=0){
   const major=/^(primary|trunk|motorway)$/.test(kind);
   add(major?'artery':/^(secondary|tertiary)$/.test(kind)?'street':'local',points);
   if(name&&/^[\u4e00-\u9fa5]{2,7}$/.test(name)&&(major||kind==='secondary')){
    const a=points[0],b=points.at(-1);if(!a||!b)continue;
    const length=hypot(b[0]-a[0],b[1]-a[1]);
    if(length>130)labels.push({name,point:points.length>2?points[points.length>>1]:[(a[0]+b[0])/2,(a[1]+b[1])/2],length,angle:Math.atan((b[1]-a[1])/(b[0]-a[0]))});
   }
  }else if(type==='park'||type==='land'&&/grass|wood|forest|garden|park/.test(kind))add('park',points);
  else if(type==='water')add('water',points);
  else if(type==='building')add('buildings',points);
 }
 for(const [, ,p] of city.streets().extra)add('buildings',p);
 for(const [, ,p] of city.outerHouses??[])add('buildings',p);
 for(const {ring} of city.outerSupplemental??[])add('buildings',ring);
 for(const [, ,p] of city.outerWater??[])add('water',p);
 for(const [,,,p] of city.transport.rail)add('rail',p);
 for(const [,w,p] of city.transport.rivers)add('river',p);
 for(const [,,,w,,p] of city.transport.decks)add('bridge',p);
 labels.sort((a,b)=>b.length-a.length);return {paths,labels};
}
export function driveCanvas(canvas,city,pick,network){
 const g=canvas.getContext('2d'),el=id=>document.getElementById('drive-'+id);
 let metro=false,metroLine,stations=new Map(),visible=[],pickRoad=false;
 function roadMode(state){
  pickRoad=state&&!metro;
  const b=el('road');b.setAttribute('aria-pressed',String(pickRoad));
  b.textContent=pickRoad?'✓ 选路中':'选路';b.hidden=metro||!!selected;
  canvas.classList.toggle('picking',pickRoad);
  if(!metro&&!selected)el('hint').textContent=pickRoad?'点地图选路边停车点，可双指放大':'点地点或道路选目的地，空白处就近选路';
  schedule();
 }
 el('road').onclick=()=>roadMode(!pickRoad);
 let origin,items=[],selected,route,image,stopImage,photo=false,world;
 let w,h,scale,cx,cz,frame,targets=[],drawn=null,manualView=false;
 const point=([x,z])=>[(x-cx)*scale+w/2,(z-cz)*scale+h/2];
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
 city.cover?.ready.then(()=>{if(origin)schedule();});
 function dims(){w=canvas.clientWidth;h=canvas.clientHeight;}
 function fit(){
  dims();if(!origin||!w||!h)return;
  manualView=false;
  const {x,z}=origin;
  if(metro&&!selected&&stations.size){
   const coords=[...stations.keys()].map(s=>s.coords),xs=coords.map(p=>p[0]),zs=coords.map(p=>p[1]);
   const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),b=Math.max(...zs);
   scale=Math.min(Math.max(100,w-(w<500?95:131))/Math.max(850,r-l),Math.max(70,h-124)/Math.max(800,b-t));
   cx=(l+r)/2+22/scale;cz=(t+b)/2+13/scale;schedule();return;
  }
  const P=[[x,z],...(route?.points??[]).map(p=>[p.x,p.z])];
  if(selected)P.push(selected.coords);
  const X=P.map(p=>p[0]),Z=P.map(p=>p[1]),l=Math.min(...X),r=Math.max(...X),t=Math.min(...Z),b=Math.max(...Z);
  const reserve=selected?el('choice').offsetHeight+26:0;
  const left=42,right=96;
  scale=selected?Math.min(Math.max(70,w-left-right)/Math.max(550,r-l),Math.max(55,h-reserve-112)/Math.max(430,b-t)):Math.max(.053,Math.min(w/5100,h/4800));
  cx=(l+r)/2+(selected?(right-left)/(2*scale):0);cz=(t+b)/2+(reserve-12)/(2*scale);schedule();
 }
 const renderRatio=()=>Math.min(devicePixelRatio||1,3,Math.max(1,Math.sqrt(3600000/(w*h))));
 function draw(){
  if(!origin||!w||!h||!canvas.clientWidth||!canvas.clientHeight)return;
  const dpr=renderRatio();
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  g.setTransform(dpr,0,0,dpr,0,0);
  g.fillStyle='#e7e7db';g.fillRect(0,0,w,h);
  const satellite=photo&&image?.naturalWidth;
  if(satellite){
   g.drawImage(image,...point([-14002.63,-18837.09]),30000*scale,30000*scale);
   g.fillStyle='#0c242f55';g.fillRect(0,0,w,h);
  }
  g.save();g.translate(w/2,h/2);g.scale(scale,scale);g.translate(-cx,-cz);
  const {paths,labels}=world;
  const fill=(k,color)=>{if(paths[k]){g.fillStyle=color;g.fill(paths[k]);}};
  const line=(k,color,stroke)=>{if(paths[k]){g.lineWidth=stroke/scale;g.strokeStyle=color;g.stroke(paths[k]);}};
  g.lineJoin='round';g.lineCap='round';
  const far=scale<.04;
  if(!satellite){
   fill('park','#bfd9b5');city.cover?.paintMap(g);fill('water','#8dcad7');line('river','#8dcad7',4);
   if(scale>.083)fill('buildings',scale>.32?'#d0cfc1':'#dadace');
   if(scale>.055)line('local','#fdfcf6',clamp(scale*6,1.25,8));
   line('street','#fffef8',far?.8:clamp(scale*10,2.6,13));
   const sw=far?1.25:clamp(scale*16,3,17);
   line('artery','#d6c196',sw+(far?.65:1.5));line('artery','#fff0c5',sw);
   line('bridge','#fff9df',far?.85:Math.max(2,sw*.66));line('rail','#adaea4',1.6);
   g.setLineDash([4/scale,4/scale]);line('rail','#fff',.9);g.setLineDash([]);
  }else{line('street','#faffea4d',1);line('artery','#ffd78899',2);}
  if(far){
   g.fillStyle='#123c4820';g.beginPath();g.rect(cx-w/scale,cz-h/scale,2*w/scale,2*h/scale);
   g.rect(-14002.63,-18837.09,30000,30000);g.fill('evenodd');
   g.strokeStyle='#366b7477';g.lineWidth=1.4/scale;
   g.strokeRect(-14002.63,-18837.09,30000,30000);
  }
  g.restore();
  const box=[],chips=[],marked=new Set();
  targets=[];
  const free=(a,b,c,d)=>a>=4&&b>=4&&c<=w-4&&d<=h-4&&!box.some(([l,t,r,u])=>a<r&&b<u&&c>l&&d>t);
  const [ox,oy]=point([origin.x,origin.z]);
  const tags=[];
  function tag(x,y,label,bg){
   g.font='600 12px "Noto Sans CJK SC",sans-serif';
   const span=g.measureText(label).width+18;
   for(const l of x>w/2?[x-span-21,x+21]:[x+21,x-span-21]){
    const a=[l,y-14,l+span,y+14];
    if(!free(...a))continue;
    box.push(a);tags.push([l,y,span,label,bg]);break;
   }
  }
  box.push([w-84,0,w,283]);if(!selected)box.push([0,0,111,62]);
  const hint=el('hint');
  if(!hint.hidden)box.push([(w-hint.offsetWidth)/2,hint.offsetTop,(w+hint.offsetWidth)/2,hint.offsetTop+hint.offsetHeight]);
  const overview=metro&&!selected;
  if(!overview&&ox>0&&ox<w&&oy>0&&oy<h)tag(ox,oy,selected?'起点':'我的位置','#2269a8');
  const radius=overview?8:19;
  box.push([ox-radius,oy-radius,ox+radius,oy+radius]);
  if(selected){
   const [tx,ty]=point(selected.coords);
   const dest=selected.station?title(selected):selected.text.replace(/（.+?）/g,'');
   if(tx>0&&tx<w&&ty>0&&ty<h)tag(tx,ty-23,dest.length<=15?dest:title(selected),'#a33f2c');
   if(route?.away>5&&route.points?.length){
    const stop=route.points.at(-1),[sx,sy]=point([stop.x,stop.z]);
    if(hypot(sx-tx,sy-ty)>36)tag(sx,sy,origin.mode==='bike'?'停车点':'下车点','#166a60');
   }
   box.push([tx-19,ty-49,tx+19,ty+10]);
   box.push([(w-el('choice').offsetWidth)/2-5,h-el('choice').offsetHeight-30,(w+el('choice').offsetWidth)/2+5,h]);
  }
  g.font='600 13px "Noto Sans CJK SC",sans-serif';
  visible=pickRoad||far&&!metro?[]:drawMetro({g,point,network,pins:stations,line:metroLine,metro,selected,box,free,targets,w,h,scale});
  const candidates=(pickRoad?[]:items).filter(p=>!p.station&&p.key!==selected?.key).map(item=>({item,p:point(item.coords)}))
   .filter(({p:[x,y]})=>x>=16&&y>=16&&x<w-16&&y<h-16);
  for(const {p:[x,y],item} of candidates){
   const text=title(item),width=g.measureText(text).width;
   if(marked.has(text)||!free(x-20,y-20,x+20,y+20))continue;
   if(selected&&route?.points?.some(q=>{const [i,j]=point([q.x,q.z]);return hypot(i-x,j-y)<25;}))continue;
   let left=x+19;
   if(!free(x-18,y-21,x+width+27,y+21)){
    left=x-width-19;
    if(!free(left-9,y-21,x+18,y+21))continue;
   }
   const area=[Math.min(left-6,x-18),y-22,Math.max(left+width+6,x+18),y+22];
   box.push([area[0]-10,y-29,area[2]+10,y+29]);marked.add(text);
   targets.push({area,item});chips.push({item,x,y,left,text});
   if(chips.length>Math.max(6,w*h/17100))break;
  }
  g.textAlign='center';g.textBaseline='middle';g.font='12px "Noto Sans CJK SC",sans-serif';
  const streets=new Set();
  for(const {name,angle,length,point:p} of labels){
   if(metro&&!selected||length*scale<55||streets.has(name))continue;
   const [x,y]=point(p);
   if(!free(x-39,y-21,x+39,y+21))continue;
   box.push([x-57,y-27,x+57,y+27]);streets.add(name);
   g.save();g.translate(x,y);g.rotate(angle);g.lineWidth=3;g.strokeStyle=satellite?'#1b282a':'#fff9e9';g.strokeText(name,0,0);
   g.fillStyle=satellite?'#fff':'#686959';g.fillText(name,0,0);g.restore();
  }
  g.lineCap=g.lineJoin='round';
  if(route?.points?.length){
   g.beginPath();g.moveTo(ox,oy);for(const p of route.points)g.lineTo(...point([p.x,p.z]));
   for(const [c,b] of [['#fffef1',10],['#09675b',7],['#42cf9d',4]]){
    g.strokeStyle=c;g.lineWidth=b;g.stroke();
   }
   const stop=route.points.at(-1),[x,y]=point([stop.x,stop.z]);
   g.beginPath();g.moveTo(x,y);g.lineTo(...point(selected.coords));g.lineWidth=3;
   g.setLineDash([4,4]);g.strokeStyle='#dc842d';g.stroke();g.setLineDash([]);
   if(route.away*scale>18){g.beginPath();g.arc(x,y,5,0,7);g.fillStyle='#fff';g.fill();g.strokeStyle='#147466';g.stroke();}
  }
  g.font='600 13px "Noto Sans CJK SC",sans-serif';g.textAlign='left';
  for(const {item,x,y,left,text} of chips){
   const [color,,svg]=iconFor(item);
   g.save();g.translate(x,y);
   g.strokeStyle=satellite?'#14252c':'#fffef8';g.lineWidth=3.6;g.strokeText(text,left-x,1);g.fillStyle=satellite?'white':'#263937';g.fillText(text,left-x,1);
   g.beginPath();g.arc(0,0,12,0,7);g.fillStyle=color;g.fill();g.strokeStyle='white';g.lineWidth=2;g.stroke();
   if(!symbols.has(svg))symbols.set(svg,new Path2D(svg));
   g.scale(.68,.68);g.translate(-12,-12);g.stroke(symbols.get(svg));g.restore();
  }
  g.save();g.translate(ox,oy);if(overview)g.scale(.58,.58);
  g.beginPath();g.arc(0,0,22,0,7);g.fillStyle='#2383e533';g.fill();
  g.beginPath();g.arc(0,0,10,0,7);g.fillStyle='#2778c7';g.fill();g.lineWidth=3;g.strokeStyle='white';g.stroke();
  g.restore();
  if(selected){
   const [x,y]=point(selected.coords);
   g.save();g.translate(x,y);g.lineWidth=2;g.fillStyle='#d95238';g.strokeStyle='white';
   const pin=new Path2D('M0 0 Q-15 -13 -15 -23 A15 15 0 1 1 15 -23 Q15 -13 0 0Z');
   g.fill(pin);g.stroke(pin);g.fillStyle='white';g.beginPath();g.arc(0,-23,5.5,0,7);g.fill();g.restore();
  }
  g.font='600 12px "Noto Sans CJK SC",sans-serif';
  for(const [l,y,span,label,bg] of tags){
   g.beginPath();g.roundRect(l,y-12,span,24,7);g.fillStyle=bg;g.fill();g.strokeStyle='#fffc';g.lineWidth=1.5;g.stroke();
   g.fillStyle='white';g.fillText(label,l+9,y+1);
  }
  g.textAlign='left';g.font='11px system-ui';g.fillStyle=satellite?'white':'#314345';
  const metres=[2000,1000,500,200,100,50,20,10].find(n=>n*scale<=72)??5;
  g.fillText(metres>=1000?metres/1000+' km':metres+' m',12,h-13);g.fillRect(12,h-8,metres*scale,2);
  // Input must use the view that actually reached the canvas, not a later
  // fit/zoom/pan waiting for RAF. Hit regions and pin data share this frame.
  drawn={w,h,scale,cx,cz,dpr,pixelWidth:canvas.width/dpr,pixelHeight:canvas.height/dpr,
    targets,visible,items:pickRoad?[]:items,metro};
 }
 function zoom(k,x=w/2,y=h/2){
  manualView=true;
  const old=scale;scale=clamp(scale*k,Math.max(.005,Math.min(w-68,h-80)/30000),5);cx+=(x-w/2)*(1/old-1/scale);cz+=(y-h/2)*(1/old-1/scale);schedule();
 }
 const active=new Map();let moved=false,pressed=null;
 const pos=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);moved=!!active.size;
  const {left,top,width,height}=canvas.getBoundingClientRect();
  pressed=moved||!width||!height?null:drawn&&{view:drawn,rect:{left,top,width,height}};
  active.set(e.pointerId,pos(e));
 };
 canvas.onpointermove=e=>{
  const old=active.get(e.pointerId);if(!old)return;
  const [x,y]=pos(e),dx=x-old[0],dy=y-old[1];
  if(!moved&&hypot(dx,dy)<6)return;
  moved=true;pressed=null;manualView=true;
  if(active.size===2){
   const [a,b]=[...active.values()].find(p=>p!==old);
   zoom(hypot(a-x,b-y)/Math.max(1,hypot(a-old[0],b-old[1])),a,b);
  }else{cx-=dx/scale;cz-=dy/scale;schedule();}
  active.set(e.pointerId,[x,y]);
 };
 canvas.onpointerup=e=>{
  if(!active.delete(e.pointerId))return;
  const tapped=pressed;pressed=null;
  if(moved||!tapped||tapped.view.metro!==metro)return;
  const {view:v,rect}=tapped;
  // The old bitmap can be CSS-scaled while a resize is waiting to paint.
  // Use its actual backing-store size in logical (DPR-free) coordinates.
  const x=(e.clientX-rect.left)*v.pixelWidth/rect.width,y=(e.clientY-rect.top)*v.pixelHeight/rect.height;
  const road={x:v.cx+(x-v.w/2)/v.scale,z:v.cz+(y-v.h/2)/v.scale};
  if(pickRoad){pick([],road);return;}
  const hit=v.targets.find(({area:[l,t,r,b]})=>x>=l&&x<=r&&y>=t&&y<=b);
  if(hit?.item.station){pick([hit.item]);return;}
  if(!hit){
   const matches=v.visible.map(p=>[p.item,hypot(x-p.x,y-p.y)]).filter(([,d])=>d<=19).sort((a,b)=>a[1]-b[1]);
   if(matches.length){
    pick(matches.filter(([,d])=>d<=matches[0][1]+5).map(([item])=>item));return;
   }
  }
  if(hit){
   const nearby=v.items.filter(i=>hypot(i.coords[0]-hit.item.coords[0],i.coords[1]-hit.item.coords[1])<3&&i.key!==hit.item.key);
   pick([hit.item,...nearby]);return;
  }
  const near=v.items.map(item=>{
   const [X,Z]=item.coords,a=(X-v.cx)*v.scale+v.w/2,b=(Z-v.cz)*v.scale+v.h/2;
   return [item,hypot(x-a,y-b)];
  }).filter(([,d])=>d<Math.min(35,v.scale*140)).sort((a,b)=>a[1]-b[1]);
  pick(near.map(([p])=>p),road);
 };
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(active.delete(e.pointerId))pressed=null;};
 canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.78:1.28,...pos(e));};
 el('plus').onclick=()=>zoom(1.6);el('minus').onclick=()=>zoom(1/1.6);
 el('fit').onclick=fit;
 el('extent').onclick=()=>{
  roadMode(true);manualView=true;
  dims();scale=Math.max(.005,Math.min(w-76,h-108)/30000);
  cx=997.37+21/scale;cz=-3837.09+6/scale;schedule();
 };
 el('locate').onclick=()=>{manualView=true;cx=origin.x;cz=origin.z;scale=Math.max(.35,scale);schedule();};
 function stopSatelliteWatch(){stopImage?.();stopImage=null;}
 function watchSatellite(){
  stopSatelliteWatch();if(!photo||!origin)return;
  const source=image??=satelliteImage();
  stopImage=watchSatelliteImage(source,schedule,()=>{
   if(image!==source)return;
   image=null;if(photo)el('layer').click();
  });
 }
 el('layer').onclick=()=>{
  photo=!photo;el('layer').textContent=photo?'街道图':'卫星图';el('layer').setAttribute('aria-pressed',String(photo));
  canvas.parentElement.querySelector('.drive-source span').hidden=!photo;
  if(photo)watchSatellite();else{stopSatelliteWatch();image=null;}
  schedule();
 };
 new ResizeObserver(()=>{
  const W=canvas.clientWidth,H=canvas.clientHeight;
  if(!origin||!W||!H)return;
  if(W===w&&H===h){if(drawn&&drawn.dpr!==renderRatio())schedule();return;}
  // A real resize of a manually positioned map preserves its chosen center
  // and scale; a route still in auto-fit mode keeps its original fit behavior.
  if(manualView&&Number.isFinite(scale)){dims();schedule();}
  else fit();
 }).observe(canvas);
 return {
  show(start){drawn=pressed=null;manualView=false;metro=false;roadMode(false);stations.clear();world??=lines(city);origin=start;active.clear();selected=route=null;fit();watchSatellite();},
  pins(rows,only,id){
   items=rows;stations=metroPins(rows,origin);if(metro!==only){metro=only;roadMode(false);}metroLine=id;schedule();
  },
  select(item,plan,keep){selected=item;if(item&&pickRoad)roadMode(false);
   el('road').hidden=metro||!!item;route=plan;if(!keep)fit();else schedule();},
  close(){stopSatelliteWatch();origin=selected=route=drawn=pressed=null;active.clear();items=[];stations.clear();visible=[];}
 };
}
