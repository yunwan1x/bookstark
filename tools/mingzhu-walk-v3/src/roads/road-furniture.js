import {city} from '../core/city-kit.js';
import {deckAt} from '../environment/bridge-weather.js';
import {streetJunctions} from './junction-signals.js';
import {roadSigns,roadNames} from './street-locations.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {cityFinish} from '../rendering/city-surfaces.js';

const types=['路口预告','路名牌','前方学校','停车场','人行横道','高架路段','共享骑行','单行道','减速让行',...Array.from({length:9},(_,i)=>'限速'+(20+10*i))];
const notices=['路口减速','注意学生','礼让行人','请入位停放','保持安全车距'];
const noticeByType={0:0,2:1,4:2,5:4,6:3};
function atlas(T,names,labels){
 const c=document.createElement('canvas'),w=224,h=112;
 const entries=names.concat(types,['指路底板'],notices);
 // Keep both dimensions inside a 4096 texture even on the extended map.
 const cols=Math.ceil(Math.sqrt(entries.length/2)),W=w*cols,H=h*Math.ceil(entries.length/cols);
 const scale=Math.min(1,4096/W,4096/H);
 c.width=Math.floor(W*scale);c.height=Math.floor(H*scale);
 const g=c.getContext('2d');const regions=[];
 g.scale(c.width/W,c.height/H);
 function line(points,width,color){g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();}
 function pedestrian(x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='#242a2a';g.beginPath();g.arc(0,-15,4.7,0,7);g.fill();
  line([[-2,-7],[2,5],[-7,17]],5,'#242a2a');line([[2,3],[9,16]],5,'#242a2a');line([[-11,0],[-3,-7],[7,-2]],4,'#242a2a');g.restore();
 }
 entries.forEach((txt,i)=>{const ox=i%cols*w,oy=Math.floor(i/cols)*h;g.save();g.translate(ox,oy);const kind=i-names.length;
  const supplemental=kind>types.length;
  const bg=supplemental?'#e6e5d8':kind===5?'#357158':kind===2||kind===4?'#f5c449':kind===6?'#247c88':'#246491';
  g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle=supplemental||kind===2||kind===4?'#242d31':'#eff2dd';g.lineWidth=3;g.strokeRect(5,5,w-10,h-10);
  g.fillStyle='#f6f3de';g.textAlign='center';g.textBaseline='middle';
  if(supplemental){g.fillStyle='#253638';g.font='bold 46px sans-serif';g.fillText(txt,w/2,h/2,194);}
  else if(kind<0&&labels[txt]){
   g.font='bold 46px sans-serif';g.fillText(txt,w/2,44,w-18);
   g.font='bold 24px sans-serif';g.fillText(labels[txt],w/2,86,w-20);
  }
  else if(kind<0){g.translate(w/2,h/2);g.scale(.46,1);g.font='bold 72px sans-serif';g.fillText(txt,0,0,(w-15)/.46);}
  else if(kind>=8&&kind<types.length){
   g.fillStyle='#edf0e7';g.fillRect(0,0,w,h);
   g.strokeStyle='#bf261c';g.lineWidth=8;g.beginPath();
   if(kind===8){
     g.moveTo(17,17);g.lineTo(113,17);g.lineTo(65,96);g.closePath();g.stroke();
     g.fillStyle='#272a2c';g.font='bold 30px sans-serif';g.fillText('让',65,44);
     g.font='bold 27px sans-serif';g.fillText('减速',166,39);g.fillText('让行',166,75);
   }else{
     g.arc(62,56,45,0,Math.PI*2);g.stroke();
     g.fillStyle='#151922';g.font='bold 39px sans-serif';g.fillText(String(20+(kind-9)*10),62,58,70);
     g.font='bold 25px sans-serif';g.fillText('限速',160,41);g.font='bold 20px sans-serif';g.fillText('km/h',160,74);
   }
  }
  else if(kind===types.length){
   g.strokeStyle='#f1f1dd';g.lineWidth=4;g.beginPath();g.moveTo(37,86);g.lineTo(37,28);g.moveTo(18,54);g.lineTo(58,54);g.stroke();
   g.fillStyle='#e6d28f';g.fillRect(33,60,8,29);g.fillStyle='#e9ecde';g.font='bold 13px sans-serif';
   g.textAlign='left';g.fillText('前方交叉路',72,18);g.fillText('本路',71,87);
  }
  else if(kind===0){g.translate(w/2,h/2);g.scale(.34,1);g.font='bold 63px sans-serif';g.fillText('前 方 路 口',0,0);}
  else if(kind===2||kind===4){line([[48,79],[81,20],[114,79],[48,79]],4,'#222c2f');pedestrian(78,58,.75);if(kind===2)pedestrian(91,64,.50);
   g.fillStyle='#222c2f';g.font='bold 25px sans-serif';g.fillText(kind===2?'学校':'过街',161,55);}
  else if(kind===3){g.font='bold 74px sans-serif';g.fillText('P',58,57);g.font='bold 28px sans-serif';g.fillText('停车场',149,59);}
  else if(kind===7){line([[57,82],[57,32],[40,48],[57,30],[74,48]],7,'#fff5e2');g.font='bold 28px sans-serif';g.fillText('单行',149,56);}
  else if(kind===6){for(const x of [44,91]){g.strokeStyle='#f2f2d8';g.lineWidth=4;g.beginPath();g.arc(x,66,13,0,7);g.stroke();}
   line([[44,66],[58,43],[67,66],[44,66],[79,43],[91,66]],3,'#fff7dc');g.font='bold 24px sans-serif';g.fillText('骑行点',161,57);}
  else {g.font='bold 30px sans-serif';g.fillText(txt,w/2,h/2,w-20);}
  g.restore();
  // The printed border sits below the rolled edge of the aluminum plate.
  const edge=g.createLinearGradient(0,oy,0,oy+h);
  edge.addColorStop(0,'rgba(255,255,233,.15)');edge.addColorStop(.15,'rgba(255,255,233,0)');
  edge.addColorStop(.75,'rgba(37,48,47,0)');edge.addColorStop(1,'rgba(37,48,47,.21)');
  g.fillStyle=edge;g.fillRect(ox,oy,w,h);
  regions.push([(ox+1)/W,1-(oy+h-1)/H,(ox+w-1)/W,1-(oy+1)/H]);
 });
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const material=cityFinish(new T.MeshBasicMaterial({map:tex,toneMapped:false}),'sign');
 material.defines.MZ_TRAFFIC_SIGN=1;
 const metal=cityFinish(new T.MeshStandardMaterial({roughness:.54,metalness:.49}),'galvanized');
 metal.name='交通设施 · 镀锌金属';
 return {regions,material,metal,names};
}
export function installRoadSigns(T,scene,ground,materials,register,localJunctions=[],roadway,added=[],options={}){
 const {signals=[],signs=[],labels={}}=options.controls??{};
 function clear(x,z,h){
   if(options.blocked?.(x,z))return false;
   const y=ground(x,z),deck=deckAt(x,z,y,true);
   return !deck||deck.dist>deck.a.w+1||deck.height-y>h+2;
 }
 const accepted=signals.filter(([,parts,rows])=>rows.every(([x,z,yaw,width,inbound,reach])=>{
   const c=Math.cos(yaw),s=Math.sin(yaw);
   const waiting=[inbound/2+.9,inbound/2-width-.9];
   if(waiting.some(u=>options.shopWall?.(x+c*u-s*3.14,z-s*u-c*3.14,1.11)))return false;
   return [reach,inbound/2-width-.72].every(r=>clear(x+r*c-5.5*s,z-r*s-5.5*c,8.6))&&
     clear(x-5.5*s,z-5.5*c,8.6);
 }));
 const proposed=localJunctions.concat(accepted.map(r=>r[2]));
 const extras=signs.filter(([x,z,,kind])=>clear(x,z,kind===0?4.5:3.2));
 const localNames=new Set(proposed.flatMap(rows=>rows.map(arm=>arm[7])));
 for(const row of added)localNames.add(row[3]);
 for(const [,,,kind,name,cross] of extras){localNames.add(name);if(kind===0)localNames.add(cross);}
 const names=roadNames.concat([...localNames].filter(name=>!roadNames.includes(name)));
 const ids=new Map(names.map((n,i)=>[n,i]));
 const localArms=proposed.map((rows,i)=>{
   const out=rows.map(([x,z,yaw,width,inbound,reach,axis,name,paint,mask])=>[x,z,yaw,width,inbound,reach,axis,ids.get(name),paint,mask]);
   const extra=accepted[i-localJunctions.length];
   if(extra){out.source=extra[0]?'mapped':'inferred';out.parts=extra[1];}
   return out;
 });
 options.yieldSigns=extras.filter(s=>s[3]===8&&s[5]);
 const panels=atlas(T,names,labels),junctions=streetJunctions(T,scene,ground,materials,register,panels,localArms,roadway,options),cells=new Map(),active=new Map(),size=150;
 const sites=roadSigns.concat(added.map(([x,z,yaw,name])=>[x,z,yaw,1,ids.get(name),0]));
 for(const [x,z,yaw,kind,name,value] of extras){
   if(junctions.obscures(x,z,2.2))continue;
   sites.push([x,z,yaw,kind===9?9+(value-20)/10:kind,ids.get(name),kind===0?ids.get(value):0]);
 }
 for(const row of sites){const [x,z]=row,key=Math.floor(x/size)+','+Math.floor(z/size);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(row);
  register(x-.18*Math.sin(row[2]),z-.18*Math.cos(row[2]),.14,.14,2.65,0,0);}
 function make(rows){
  const group=new T.Group(),k=landmarkKit(T,materials,group,()=>0),positions=[],uv=[];
  const round=(...parts)=>k.part(materials.round,panels.metal,...parts);
  const box=(...parts)=>k.finishBox(panels.metal,...parts);
  for(const row of rows){
   const [x,z,yaw,kind,name,cross]=row;
   const y=ground(x,z)+.07,s=Math.sin(yaw),c=Math.cos(yaw);
   function plate(id,cy,width,height,front=.055,reverse=false,offset=0,trim=false,region){
    let [l,b,r,t]=region??panels.regions[id];const sign=reverse?-1:1;
    if(trim){const dx=(r-l)*.04,dy=(t-b)*.09;l+=dx;r-=dx;b+=dy;t-=dy;}
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
     const dx=offset+(u-.5)*width*sign;positions.push(x+c*dx+s*front,y+cy+(v-.5)*height,z-s*dx+c*front);uv.push(u?r:l,v?t:b);}
   }
   const h=kind===0?3.65:kind===1?2.73:2.56,w=kind===0?3.55:kind===1?2.75:kind>=8?1.72:1.26;
   const px=x-.18*s,pz=z-.18*c;
   const finish=city.district(x,z);
   round(px,y+h/2,pz,.116,h,.116,finish.metal);
   k.box(px,y+.06,pz,.37,.12,.37,'#aaa797',yaw);
   box(px,y+.132,pz,.256,.027,.256,finish.base,yaw);
   for(const dx of [-.089,.089])for(const dz of [-.089,.089])round(px+dx,y+.160,pz+dz,.034,.03,.034,'#97a59d');
   box(x-.10*s,y+h-.17,z-.10*c,.13,.12,.20,'#819089',yaw);
   const ph=kind===0?1.63:kind===1?(labels[names[name]]?.84:.55):kind>=8?.91:.78;
   box(x,y+h,z,w+.065,ph+.065,.095,'#a2ada8',yaw);
   if(kind!==1){
    for(const dy of [-ph*.34,ph*.34]){
     box(x-s*.062,y+h+dy,z-c*.062,w*.86,.055,.039,'#8c9a94',yaw);
     for(const dx of [-w*.36,w*.36])round(x+c*dx-s*.09,y+h+dy,z-s*dx-c*.09,.043,.026,.043,'#b2bdb3',yaw,Math.PI/2);
    }
   }
   if(kind===0){
    const id=names.length+types.length;
    // Buxian ends at Oufeng N. Only these opposite approaches use a
    // side junction, not the shared four-arm print. Keep straight ahead.
    const cut=names[name]==='欧风北街'&&names[cross]==='步仙路'&&(
     row===roadSigns[485]&&x===211.7&&z===-116.8&&yaw===1.021?[14,35]:
     row===roadSigns[486]&&x===174&&z===-126.8&&yaw===-2.373?[39,62]:null);
    if(!cut)plate(id,h,w,ph);
    else{
     // The 224x112 print has a one-pixel inset. Tile it without overlap,
     // sampling plain blue from the same row only for the absent arm.
     const [l,b,r,t]=panels.regions[id],du=(r-l)/222,dv=(t-b)/110;
     function piece(x0,y0,x1,y1,u=x0){
      plate(id,h+(56-(y0+y1)/2)*ph/110,(x1-x0)*w/222,(y1-y0)*ph/110,
       .055,false,((x0+x1)/2-112)*w/222,false,
       [l+(u-1)*du,t-(y1-1)*dv,l+(u+x1-x0-1)*du,t-(y0-1)*dv]);
     }
     piece(1,1,223,47);piece(1,59,223,111);
     piece(1,47,cut[0],59);piece(cut[0],47,cut[1],59,102);piece(cut[1],47,223,59);
    }
    plate(cross,h+.21,w*.63,.52,.060,false,w*.17,true);
    plate(name,h-.43,w*.49,.34,.060,false,w*.23,true);
   }
   else if(kind===1){plate(name,h,w,ph);plate(name,h,w,ph,-.055,true);}
   else plate(names.length+kind,h,w,ph);
   const extra=noticeByType[kind];
   if(extra!==undefined&&(kind!==0||name%3===0)){
    const cy=h-ph*.5-.28;
    box(x,y+cy,z,1.14,.32,.083,'#a2aca6',yaw);
    plate(names.length+types.length+1+extra,cy,1.08,.27);
   }
  }
  k.finish();const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const face=new T.Mesh(geo,panels.material);group.add(face);group.name='交通路牌';scene.add(group);return {group,geo};
 }
 let prev='',sample=0;
 function update(x,z,overview,time){junctions.update(x,z,overview,time);const cx=Math.floor(x/size),cz=Math.floor(z/size),sig=overview?'overview':cx+','+cz;if(sig===prev)return;prev=sig;sample++;
  for(const o of active.values())o.group.visible=false;
  if(!overview)for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const key=(cx+dx)+','+(cz+dz),rows=cells.get(key);if(!rows)continue;
   if(!active.has(key))active.set(key,make(rows));const o=active.get(key);o.group.visible=true;o.at=sample;}
  if(active.size>38)for(const [key,o] of active){if(!o.group.visible&&o.at<sample-2){o.geo.dispose();o.group.traverse(m=>{if(m.isInstancedMesh)m.dispose();});
   scene.remove(o.group);active.delete(key);}}
 }
 const tours=[];
 for(const [first,second,key] of [['北海路','莲花路','Beihai'],['繁华大道','松谷路','Songgu'],['龙川路','祁山路','Longchuan']]){
  const site=junctions.sites.find(s=>[first,second].every(n=>s.arms.some(a=>roadNames[a.name]===n)));
  if(site)tours.push({key:'roadSignSpotJunction'+key,name:first+' × '+second,arms:site.arms});
 }
 function obscures(x,z,radius){
  if(junctions.obscures(x,z,radius))return true;
  const r=radius+3.4;
  for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
   for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++)
    for(const [a,b] of cells.get(i+','+j)??[])if((a-x)**2+(b-z)**2<r*r)return true;
  return false;
 }
 return {update,junctions,tours,sites,names,obscures,labels:types,stats:{candidates:signals.length,accepted:accepted.length,bilingual:names.filter(n=>labels[n]).length},setNight(t){panels.material.color.setScalar(1-.21*t);}};
}
