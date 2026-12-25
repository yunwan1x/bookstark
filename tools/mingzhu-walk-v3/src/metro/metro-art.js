export {metroControls} from './metro-guide.js';
export {metroPassage} from './metro-passage.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
export {stationSystem} from './metro-kit.js';
import {stationProfile} from './metro-kit.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';

// 明珠广场, 7 号线. See the station-labelled concourse photograph in
// https://m.thepaper.cn/newsDetail_forward_32915556 (合肥发布, 2026-04-07).
// Fit the transverse arches to this game's existing column bays. The recessed
// coloured faces peek out between white fins as you walk; no animated lights,
// texture downloads or per-frame updates. These are not surveyed dimensions.
const pearl=['#a3e4dc','#c8eac9','#ffe29f','#ffae83','#f88d89','#f9b8ce','#f3dfc4','#bce7e0'];
function mingzhuVault(b,panel,lamp){
 // The base hall has 17 bays starting at -27 m. Follow its silver arch
 // (3.85 m half span, .94 m spring) and leave the perforated reveals visible.
 const profile=[0,1.26,2.36,3.11,3.65,3.85].map(z=>[z,-2.86-.94*(z/3.85)**2]);
 for(const side of [-1,1]){
  for(let i=1;i<profile.length;i++){
   const [z0,y0]=profile[i-1],[z1,y1]=profile[i],z=side*(z0+z1)/2,y=(y0+y1)/2;
   const pitch=side*Math.atan2(y0-y1,z1-z0),length=Math.hypot(z1-z0,y1-y0);
   for(let j=0;j<17;j++){
    const x=-27+j*3.15;
    b(lamp,x-.58,y,z,.28,.265,length+.032,'#f8f7f2',0,pitch);
    b(lamp,x+.19,y+.094,z,1.34,.061,length+.012,pearl[(j+i+(side>0?0:3))%8],0,pitch);
   }
  }
  // The side coves turn down towards the wall; the light follows the arcade.
  b(panel,0,-3.65,side*5.62,52.8,.14,.95,'#eceeea',0,-side*.24);
  b(lamp,0,-3.75,side*5.71,52.8,.042,.21,'#fffff7',0,-side*.24);
  b(lamp,0,-3.98,side*3.88,52.8,.087,.15,'#fffefa');
  b(panel,0,-3.98,side*6.86,52.8,.16,1.27,'#f2f2ed',0,side*.49);
 }
}

// 繁华大道: 3/7 share the concourse transfer. Keep this a non-directional
// station identifier: the actual playable turn is signed by stationDetails.
function fanhuaBoard(g,w,h){
 g.fillStyle='#213036';g.fillRect(0,0,w,h);
 g.fillStyle='#fafbf5';g.font='bold '+h*.35+'px sans-serif';g.fillText('繁华大道',w*.055,h*.49);
 g.font=h*.123+'px sans-serif';g.fillText('FANHUA DADAO',w*.058,h*.75);
 g.font=h*.112+'px sans-serif';g.fillText('站厅换乘   Transfer',w*.595,h*.81);
 for(const [i,col] of ['#267d66','#f6c747'].entries()){
  const x=w*(.59+.17*i);
  g.fillStyle=col;g.fillRect(x,h*.2,w*.15,h*.44);g.fillRect(w*.5*i,h*.96,w*.5,h*.04);
  g.fillStyle=i?'#262d32':'#ffffff';g.font='bold '+h*.32+'px sans-serif';g.fillText(i?'7':'3',x+w*.023,h*.53);
  g.font=h*.092+'px sans-serif';g.fillText('号线',x+w*.082,h*.49);
 }
}

// 图书馆站, common hall for 3 and 4. Captioned site photos (图书馆站 and
// 《开卷有益》): https://www.ahjjw.com.cn/detail/82548.html . The designer
// calls the stop 祁门路: https://m.thepaper.cn/newsDetail_forward_5336112 .
// Adapt the timber grid, luminous centre bays and white column wraps to the
// existing game shell, not a survey. No new gates, openings or blockers.
function libraryHall(k,wood,lamp){
 const b=k.finishBox,oak='#c89f73',walnut='#693e2e',paper='#fff9e9';
 // Line 3 has no underlying ceiling at this stop. Close the full hall,
 // including the reveals between the slats; keep the lift shaft clear.
 b(wood,-1,-3.02,0,57.8,.10,14.94,'#493b37');
 for(let i=0;i<19;i++){
  const x=-28+i*3;
  b(wood,x,-3.17,0,2.98,.16,3.42,walnut);
  b(lamp,x,-3.254,0,1.68,.025,3.21,paper);
  for(const s of [-1,1]){
   b(wood,x+s*.91,-3.261,0,.056,.067,3.3,oak);
   b(wood,x,-3.42,s*3.54,.12,.14,3.86,walnut);
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<24;i++){
   const z=1.82+i*.235,outer=z>5.45;
   b(wood,-1,outer?-3.91:-3.29,s*z,57.6,.15,.142,i%4===0?'#ae8057':oak);
  }
  b(lamp,-1,-3.385,s*1.87,56.8,.04,.096,paper);
  b(lamp,-1,-4.01,s*6.68,56.8,.038,.135,paper);
  for(const x of [-23,-15,-7,1,9,17,25]){
   k.box(x,-5.58,s*4.72,1.018,2.78,.838,'#fffdf6');
   k.box(x,-4.26,s*4.72,1.04,.065,.86,'#87817c');
   k.box(x,-6.91,s*4.72,1.037,.17,.86,'#453a32');
  }
 }
}

// Original book-and-landscape motif, not the source artwork or a photo.
function libraryPrint(g,w,h){
 g.scale(w/896,h/230);
 const wash=g.createLinearGradient(0,0,0,230);
 wash.addColorStop(0,'#edd6ad');wash.addColorStop(1,'#f5e8ca');
 g.fillStyle=wash;g.fillRect(0,0,896,230);
 g.fillStyle='#d67a47';g.beginPath();g.arc(701,60,29,0,Math.PI*2);g.fill();
 for(let i=0;i<4;i++){
  g.fillStyle=['#d8b37d','#c49360','#906746','#5d4737'][i];
  g.beginPath();g.moveTo(0,230);
  for(let x=0;x<=896;x+=7){
   const hills=25*Math.sin(x/67+i*1.75)+10*Math.cos(x/27+i)+4*Math.sin(x/10);
   g.lineTo(x,135+i*21+Math.min(1,x/340)*(hills-58*Math.exp(-(((x-548)/138)**2))));
  }
  g.lineTo(896,230);g.fill();
 }
 for(const s of [-1,1]){
  g.save();g.translate(531,205);g.scale(s,1);
  for(let j=0;j<6;j++){
   const y=-32-11*j;
   g.fillStyle=j%2?'#fff2d0':'#ce9959';
   g.beginPath();g.moveTo(0,0);g.bezierCurveTo(48,y,135,y+18,220-14*j,y-10);
   g.lineTo(219-14*j,y-18);g.bezierCurveTo(135,y+7,48,y-15,0,-4);g.fill();
  }
  g.restore();
 }
 g.fillStyle='#59372a';g.font='bold 53px serif';g.fillText('开卷有益',51,99);
 g.fillStyle='#9c462f';g.font='21px sans-serif';g.fillText('图书馆站  ·  主题意绘',55,133);
}

// https://www.thepaper.cn/newsDetail_forward_16036483 : the two directions
// do not use the same route. Show the documented relationship, not arrows
// pointing to fictitious passage mouths in this simplified level.
function libraryLines(g,w,h){
 g.scale(w/896,h/230);g.fillStyle='#f8f6ec';g.fillRect(0,0,896,230);
 g.fillStyle='#312d2a';g.font='bold 64px sans-serif';g.fillText('图书馆',48,108);
 g.font='23px sans-serif';g.fillText('3 / 4 号线共用站厅',49,155);
 for(const [i,color] of ['#237a53','#bb5725'].entries()){
  const y=27+87*i;
  g.fillStyle=color;g.fillRect(306,y,134,73);
  g.fillStyle='#ffffff';g.font='bold 35px sans-serif';g.fillText(i?'4 转 3':'3 转 4',325,y+49);
  g.fillStyle='#312d2a';g.font='bold 36px sans-serif';g.fillText(i?'经换乘专用通道上行':'经共用站厅换乘',468,y+49);
 }
 g.fillStyle='#594637';g.fillRect(0,214,896,16);
}

// The original wall artwork painters are synchronous and fixed for one art
// group. Reuse only their immutable source through the existing kit; every
// placement still receives its own material, texture and mesh.
const artSampling=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy',
 'internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY',
 'unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
function fixedArtFaces(k,root){
 const byPainter=new WeakMap();
 const state=map=>[...artSampling.map(field=>map[field]),...map.offset.toArray(),
  ...map.repeat.toArray(),...map.center.toArray(),...map.matrix.toArray()];
 const fresh=(map,w,h)=>map?.isCanvasTexture&&
  (map.source?.isTextureSource===true||map.source?.isSource)&&
  map.version===1&&map.source.version===1&&map.source.dataReady&&!map.onUpdate&&!map.mipmaps.length&&
  map.source.data===map.image&&map.image.width===w&&map.image.height===h;
 return (x,y,z,w,h,draw,angle=0,lit=false,resolution=768)=>{
  const height=Math.max(128,Math.round(resolution*h/w)),key=JSON.stringify([resolution,height,lit]);
  const first=byPainter.get(draw)?.get(key);
  if(first&&first.map.source===first.source&&fresh(first.map,resolution,height)&&
    state(first.map).every((value,i)=>Object.is(value,first.state[i]))&&
    k.staticFaceFromSource(x,y,z,w,h,first.source,angle,lit,resolution))return;
  // A rejected source keeps the original independent drawing path. A thrown
  // placement is not retried: it may already have registered a texture.
  k.face(x,y,z,w,h,draw,angle,lit,resolution,true);
  const map=root.children.at(-1)?.material?.map;
  if(!first&&fresh(map,resolution,height)){
   let sizes=byPainter.get(draw);
   if(!sizes){sizes=new Map();byPainter.set(draw,sizes);}
   sizes.set(key,{map,source:map.source,state:state(map)});
  }
 };
}

// The concourse geometry stays in place while the service and station change.
export function stationArt(T,m,hall){
 let group,last;
 return (line,name)=>{
  const id=line+' · '+name;
  if(!name||last===id)return;
  last=id;
  if(group){
   hall.remove(group);
   for(const o of group.children)if(o.isInstancedMesh)o.dispose();
    else {o.material.map.dispose();o.material.dispose();}
  }
  group=new T.Group();group.name='station-art-'+id;hall.add(group);
  const k=landmarkKit(T,m,group,()=>0),profile=stationProfile(line,name),paintArt=fixedArtFaces(k,group);
  const {seed,mode,base,accent,finish,pitch,color}=profile;
  const motif=['wave','lake'].includes(mode)?0:mode==='book'?1:mode==='arch'?2:3;
  const panel=interiorFinish(T,finish),lamp=interiorLight(T);
  group.userData.profile=profile;
  // Keep the lift, landings and the level-change openings clear. The rails
  // follow the station axis. Only the finish and rib profiles change.
  const prism=mode==='prism',fanhua=name==='繁华大道'&&(line==3||line==7);
  const library=name==='图书馆'&&(line==3||line==4);
  if(prism)mingzhuVault(k.finishBox,panel,lamp);
  if(library)libraryHall(k,panel,lamp);
  const rise=(x,z)=>mode==='lake'?.32*Math.cos(.89*z+.15*x):
   mode==='wave'?.25*Math.sin(.64*z+.17*x):
   mode==='book'?.16*(Math.abs(z)%2):mode==='grid'?.02:mode==='arch'?-.011*z*z:
   mode==='fan'?.21*Math.cos(.45*x+.6*Math.abs(z)):.13*Math.cos(x*.38);
  for(const side of [-1,1]){
   if(!prism&&!library)for(let i=0;i<6;i++){
    const z=(i+.48)*side;
    const paint=i%3===0?base:accent;
    for(let j=0;j<Math.ceil(44/pitch);j++){
     const x=-24+j*pitch,y=-2.93+rise(x,z);
     const tilt=(rise(x+pitch,z)-rise(x,z))/pitch;
     const thick=mode==='book'?.24:mode==='grid'?.1:.14;
     k.finishBox(panel,x,y,z,pitch-.018,thick,mode==='book'?.22:.76,paint,0,0,tilt);
     if(i%2===0)k.finishBox(lamp,x,y-thick*.5-.01,z-.31*side,pitch-.045,.021,.048,'#f7f1dc',0,0,tilt);
    }
   }
   // Platform light strips sit inboard of the screen doors.
   for(let x=-45;x<46;x+=3){
    const y=prism?-10.14:-10.14+.069*Math.cos(x*.3);
    k.finishBox(panel,x,y,side*2.73,2.95,.13,.45,prism?pearl[(x+45)/3%8]:base);
    k.finishBox(lamp,x,y-.076,side*2.73,prism?3:2.78,.018,.074,prism?'#fffefa':'#fff5d5');
   }
  }
  const mural=(g,w,h)=>{
   const sky=g.createLinearGradient(0,0,w,h);
   sky.addColorStop(0,'#112d38');sky.addColorStop(.92,color);g.fillStyle=sky;g.fillRect(0,0,w,h);
   g.fillStyle=accent;g.beginPath();g.arc(w*.81,h*.32,h*.19,0,Math.PI*2);g.fill();
   g.save();g.globalAlpha=.67;g.fillStyle='#102e38';
   for(let j=0;j<32;j++){
    const top=h*(.42+Math.sin(seed+j*17)*.16);
    g.fillRect(w*(.52+j*.016),top,w*.013,h);
   }
   g.restore();
   for(let j=0;j<11;j++){
    g.strokeStyle=j%2?accent:'#fff8df';g.lineWidth=1.75;g.beginPath();
    for(let i=0;i<=w;i+=3){
     const x=i/w,y=motif===0?Math.sin(14*x+seed+j*.2)*.08:motif===1?Math.abs(Math.sin(x*11+j*.04))*.18:
      motif===2?-.36*x*x:Math.sin(x*6+j*.05)*.12;
     g.lineTo(i,h*(.72+j*.025+y));
    }
    g.stroke();
   }
   g.fillStyle=accent;g.font='bold '+h*.103+'px sans-serif';g.fillText('合肥轨道交通    /    '+line+' 号线',w*.054,h*.23);
   g.fillStyle='#fff';g.font='bold '+h*.30+'px sans-serif';g.fillText(name,w*.05,h*.59,w*.48);
  };
  for(const side of [-1,1]){
   if(!library)for(const x of [-23,-15,-7,1,9,17,25]){
    k.box(x,-4.48,side*4.72,1.04,.35,.88,prism?'#f3f3ec':color);
    k.box(x,-4.73,side*4.72,1.05,.06,.89,prism?'#e6d3ae':accent);
   }
   // Centre the library displays between the existing columns. Leave the
   // negative-X ticket kiosk on the opposite wall unobstructed.
   for(const x of library?[-19,13]:[-17,11]){
    if(library&&x<0&&side<0)continue;
    const print=library?(x>0&&side>0?libraryPrint:libraryLines):fanhua?fanhuaBoard:mural;
    paintArt(x,-5.48,side*7.36,8,2.05,print,side>0?Math.PI:0,true,896);
   }
   if(!library&&(mode==='grid'||mode==='book'))for(let x=-23;x<20;x+=pitch*2)
    k.finishBox(panel,x,-3.19,side*3,.116,.085,6,mode==='book'?base:'#d0d9e2');
   k.box(0,-9.99,side*3.6,48,.11,.14,color);
   k.box(0,-10.06,side*3.6,48,.04,.14,accent);
  }
  k.finish();
 };
}
