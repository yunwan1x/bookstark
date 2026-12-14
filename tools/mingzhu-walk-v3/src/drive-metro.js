// Use the playable stop order for line membership. Multiple lines can share
// the same elevator, so the line on a street portal alone is insufficient.
export const metroColors={1:'#c5364e',2:'#166bc1',3:'#08795c',4:'#bd510b',7:'#976604'};
export function metroNetwork(routes,portals){
 const stations=new Map(),lines=new Map();
 for(const [id,route] of Object.entries(routes)){
  const order=[];
  for(const stop of route.stops){
   let s=stations.get(stop.name);
   if(!s){
    s={name:stop.name,title:stop.name.endsWith('站')?stop.name:stop.name+'站',lines:[],keys:[],coords:[0,0]};
    stations.set(s.name,s);
   }
   s.lines.push(id);order.push(s);
  }
  lines.set(id,order);
 }
 for(const p of portals){
  const s=stations.get(p.name);
  if(!s||s.keys.includes(p.key))continue;
  s.keys.push(p.key);s.coords[0]+=p.x;s.coords[1]+=p.z;
 }
 for(const s of stations.values()){
  if(!s.keys.length)continue;
  s.coords=s.coords.map(n=>n/s.keys.length);
  s.description=s.lines.map(id=>id+'号线').join(' / ');
 }
 return {stations,lines};
}
export function metroEntries(network,byKey){
 for(const station of network.stations.values()){
  for(const key of station.keys){
   const item=byKey.get(key);if(!item)continue;
   const text=item.text.replace(/\s/g,'');
   const exit=text.match(/([A-E]\d*|\d+)号?口/)?.[1];
   const label=exit?exit+'口':text.split('·').at(-1).replace(/繁华大道|翡翠路|\d+号线/g,'')||'进站口';
   byKey.set(key,{...item,station,label,kind:'rail',text:station.title+' · '+label});
  }
 }
}
// Choose an entrance from the filtered set. Only use the station centroid
// for drawing. Every command still receives a real surface destination.
export function metroPins(rows,start){
 const pins=new Map();
 const distance=item=>Math.hypot(item.coords[0]-start.x,item.coords[1]-start.z);
 for(const item of rows){
  if(!item.station)continue;
  const prev=pins.get(item.station);
  if(!prev||distance(item)<distance(prev))pins.set(item.station,item);
 }
 return pins;
}
export function drawMetro({g,point,network,pins,line,metro,selected,box,free,targets,w,h,scale}){
 const visible=[];
 g.save();g.lineCap=g.lineJoin='round';
 if(metro&&!selected){
  g.fillStyle='#fffef65c';g.fillRect(0,0,w,h);
  for(const [id,order] of network.lines){
   if(line&&id!==line)continue;
   g.beginPath();
   for(const s of order)if(s.keys.length)g.lineTo(...point(s.coords));
   g.strokeStyle='#fff';g.lineWidth=7;g.stroke();
   g.strokeStyle=metroColors[id];g.lineWidth=4;g.stroke();
  }
 }
 const small=metro&&!selected&&scale<.035;
 for(const [s,item] of pins){
  if(s===selected?.station)continue;
  const [x,y]=point(s.coords);
  if(x<0||y<0||x>w||y>h)continue;
  const r=small&&!line?5:metro&&!line?7:9;
  visible.push({s,x,y,item,r});
  box.push([x-r-2,y-r-2,x+r+2,y+r+2]);
 }
 visible.sort((a,b)=>b.s.lines.length-a.s.lines.length);
 g.font='bold 12px "Noto Sans CJK SC",sans-serif';g.textAlign='left';g.textBaseline='middle';
 for(const {s,x,y,item,r} of visible){
  const colors=s.lines.map(id=>metroColors[id]);
  const color=colors[0],multi=colors.length>1;
  g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=multi?'#132c37':color;g.fill();
  g.lineWidth=2;g.strokeStyle='white';g.stroke();
  if(metro&&!line||multi){g.beginPath();g.arc(x,y,r*.49,0,7);g.fillStyle='white';g.fill();}
  else{g.fillStyle='white';g.fillText(s.lines[0],x-3.5,y);}
  const badge=multi||metro&&!line;
  const width=Math.ceil(g.measureText(s.name).width)+9+(badge?s.lines.length*17:0);
  const off=r+4;
  const options=[[off,-11],[-width-off,-11],[-width/2,-22-off],[-width/2,off],[off,-22-off],[-width-off,-22-off],[off,off],[-width-off,off]];
  if(metro&&!selected){
   for(const gap of [0,24]){
    for(const shift of [-width*.25,-width*.75,-width/2,off,-width-off]){
     options.push([shift,-22-off-gap],[shift,off+gap]);
    }
   }
  }
  for(const [dx,dy] of options){
   const l=Math.round(x+dx),t=Math.round(y+dy);
   const area=[l,t,l+width,t+22];
   if(!free(...area))continue;
   const endX=Math.max(l+5,Math.min(x,l+width-5)),endY=Math.max(t+1,Math.min(y,t+21));
   const length=Math.hypot(endX-x,endY-y);
   if(length>24&&[.4,.65,.85].some(f=>{
    const a=x+(endX-x)*f,b=y+(endY-y)*f;
    return !free(a-1,b-1,a+1,b+1);
   }))continue;
   box.push([l-2,t-2,l+width+2,t+24]);targets.push({area,item});
   if(Math.abs(dy)>11||dy>0){
    g.beginPath();g.moveTo(x,y);g.lineTo(endX,endY);g.lineWidth=1;g.strokeStyle=color;g.stroke();
   }
   g.fillStyle='#fffffff5';g.beginPath();g.roundRect(l,t,width,22,5);g.fill();
   let left=l+3;
   if(badge)for(const id of s.lines){
    g.fillStyle=metroColors[id];g.beginPath();g.roundRect(left,t+3,15,16,4);g.fill();
    g.fillStyle='#fff';g.fillText(id,left+4,t+11);left+=17;
   }
   g.fillStyle='#19343b';g.fillText(s.name,left+1,t+11);break;
  }
 }
 g.restore();return visible;
}
