import {chooseTree} from '../environment/trees.js';
import {actor,visitAt,walk} from '../gameplay/daily-life.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {heritagePlaque,latticeFront,tiledRoof} from './heritage-architecture.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {landmarkKit,printBoard,printMarquee} from './landmark-kit.js';
import {pathLine,pathStrip} from './parks/feicui-lake.js';
import {ringMesh,shoreMaterial,cityBounds} from './swan/swan-lake.js';
import {insideRing} from './parks/qingyuan-terrain.js';
import {openWater} from '../environment/water-surface.js';
import {oldTownWater} from './old-town-terrain.js';
import {laneLoop} from './swan/swan-mobility.js';
import {districtShopThemes as local} from '../commerce/shop-layout.js';

const arch='#9a4033',tile='#4f5351',trim='#b58d50',stone='#a4a495',brick='#717470';
const sin=Math.sin,cos=Math.cos,PI=Math.PI;
const rnd=n=>{const x=sin(n*64.986+2.13)*43758.5453;return x-Math.floor(x);};
const direction=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
const metres=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const shopThemes=[0,8,1,12,2,21,17,27,29,20,10,25,22,7,9,30,35];

// Ground-floor bays fitted to the surveyed commercial walls along Huaihe Road.
// Keep the original surveyed shops first so their door and order identifiers stay stable.
const huaiheFrontages=[
  [5875.38,-9475.24,2.9101,6.08],
  [5881.58,-9473.78,2.9101,6.08],
  [5887.77,-9472.32,2.9101,6.08],
  [5946.14,-9488.36,-0.1974,4.83],
  [5941.11,-9489.36,-0.1974,4.83],
  [5961.71,-9463.92,2.9395,4.22],
  [5974.96,-9461.2,2.9395,4.22],
  [5971.24,-9483.34,-0.1974,4.83],
  [5976.26,-9482.33,-0.1974,4.83],
  [6044.18,-9459.37,-3.0789,5.37],
  [6038.53,-9459.02,-3.0789,5.37],
  [6032.89,-9458.66,-3.0789,5.37],
  [6078.05,-9461.5,-3.0789,5.37],
  [6083.69,-9461.85,-3.0789,5.37],
  [6183.1,-9479.44,-2.9118,4.12],
  [6181.83,-9500.14,-0.1582,4.09],
  [6229.88,-9511.64,0.297,5.4],
  [6213.03,-9487.54,-2.8783,4.22],
  [6279.39,-9527.53,0.2625,6.6],
  [6271.66,-9525.46,0.2625,6.6],
  [6263.94,-9523.38,0.2625,6.6],
  [6333.44,-9542.06,0.2625,6.6],
  [6325.72,-9539.98,0.2625,6.6],
  [6302.55,-9533.76,0.2625,6.6],
  [6352.73,-9524.75,-2.8535,6.6],
  [6345.06,-9523.48,-3.1199,6.23],
  [6499.16,-9496.9,3.015,4.49],
  [6544.62,-9517.74,-0.1284,6.09],
  [6550.95,-9516.92,-0.1284,6.09],
  [6557.28,-9516.1,-0.1284,6.09],
  [6569.94,-9514.47,-0.1284,6.09],
  [6576.27,-9513.65,-0.1284,6.09],
  [6582.59,-9512.84,-0.1284,6.09],
  [6628.16,-9502.1,-0.1354,4.26],
  [6623.7,-9478.18,2.9057,4.68],
  [6628.53,-9477.02,2.9057,4.68],
  [6696.06,-9470.6,3.081,4.08],
  [6704.79,-9470.07,3.081,4.08],
  [6713.52,-9469.54,3.081,4.08],
];
const huaiheThemes=[local.huaihePastry,local.huaiheTea,38,local.huaiheBooks,
  11,local.huaiheCraft,3,14,local.huaihePastry,local.huaiheBooks,12,7];

export function registerOldTownShops(retail,map,ground){
  for(const [i,[x,z,yaw,width]] of map.shops.entries()){
    retail.register([x,z],yaw,ground(x,z),width,'infill',i,2.8,false,shopThemes[i%shopThemes.length]);
  }
  for(const [i,[x,z,yaw,width]] of huaiheFrontages.entries()){
    retail.registerAdditional([x,z],yaw,ground(x,z),width,'infill',i,2.8,false,
      huaiheThemes[i%huaiheThemes.length],'huaihe');
  }
}

function frame(ctx,parent,[x,z],yaw,ground,name){
  const {T,materials}=ctx,c=cos(yaw),s=sin(yaw),root=new T.Group(),y=ground(x,z);
  root.name=name;root.position.set(x,y,z);root.rotation.y=yaw;parent.add(root);
  return {root,y,k:landmarkKit(T,materials,root,()=>0),yaw,
    at:(u,v)=>[x+c*u+s*v,z-s*u+c*v],pose:(u,v,heading=yaw+PI)=>[x+c*u+s*v,z-s*u+c*v,heading],
    local:(X,Z)=>[(X-x)*c-(Z-z)*s,(X-x)*s+(Z-z)*c]};
}

function roof(k,width,depth,top,tint=tile){
  const run=depth*.5,archHeight=run*.44;
  const height=f=>top+archHeight*(1-f)**1.55+.12*f**7;
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const a=i/6,b=(i+1)/6,dy=height(b)-height(a),dz=(b-a)*run;
      k.box(0,(height(a)+height(b))/2,side*(a+b)*run/2,width,.17,Math.hypot(dy,dz)+.09,tint,0,-side*Math.atan2(dy,dz));
    }
    for(let u=-width*.49;u<width*.50;u+=.29)k.cyl(u,top+.025,side*run,.123,.22,.129,tint,0,PI/2);
    k.box(0,top-.17,side*(run-.06),width+.10,.13,.23,trim);
    for(const s of [-1,1])k.rod(s*(width*.46),top+.04,side*(run-.45),s*(width*.51),top+.43,side*(run+.18),.16,tint);
  }
  k.box(0,top+archHeight+.075,0,width+.05,.31,.26,tint);
  for(const u of [-width*.49,width*.49])k.box(u,top+archHeight+.29,0,.36,.35,.36,trim,0,0,u<0?-.27:.27);
}

function plaque(k,title,subtitle,v,y,w,h,color='#47342c'){
  k.box(0,y,v,w+.22,h+.17,.136,trim);
  k.face(0,y,v+.077,w,h,printMarquee({tag:subtitle,title,sub:'庐阳老城',color,accent:'#ecd598'},w/h),0,true,768);
}

function lantern(k,x,y,z,scale=1){
  k.ball(x,y,z,.41*scale,.51*scale,.41*scale,'#ad402f');
  for(const d of [-.28,.28])k.cyl(x,y+d*scale,z,.19*scale,.077*scale,.19*scale,'#c79a55');
  k.rod(x,y-.31*scale,z,x,y-.52*scale,z,.029*scale,'#b58a53');
}

function lion(k,x,z,tint){
  k.box(x,.24,z,1.03,.49,.94,stone);
  k.ball(x,.83,z,.75,.85,.68,tint);k.ball(x,1.29,z+.095,.64,.64,.54,tint);
  for(const u of [-.22,.22]){
    k.ball(x+u,1.48,z+.01,.27,.24,.25,tint);k.ball(x+u,.59,z+.30,.24,.33,.38,tint);
  }
  k.ball(x,1.20,z+.29,.41,.22,.24,'#97978b');
}

function parkGate(ctx,parent,ground,solid){
  const f=frame(ctx,parent,[6380.1,-9670.4],.129,ground,'古逍遥津 · 南门三开间');
  const {k,at,yaw}=f;
  for(const u of [-6.50,-2.80,2.80,6.50]){
    k.box(u,2.12,0,.91,4.22,1.23,'#d0c5a6');
    k.box(u,4.13,0,1.15,.33,1.46,'#b9aa87');
    k.box(u,.17,0,1.28,.33,1.52,stone);
    solid(...at(u,0),.48,.65,4.16,0,yaw);
    k.box(u,2.26,.63,.55,1.75,.042,'#bc9e59');
  }
  k.box(0,4.63,0,14.1,.87,1.57,'#e2d7bd');
  k.box(0,5.05,0,14.6,.24,2.01,'#c3ae86');
  roof(k,15.2,3.64,5.24,tile);
  // Keep the original gate plaque frame, canvas size, plane and material.
  // The photographed title is read right to left; use an ordinary serif face,
  // not a tracing or invented signature. Other entrances retain plaque().
  k.box(0,4.60,.835,5.80+.22,.73+.17,.136,trim);
  k.face(0,4.60,.835+.077,5.80,.73,(g,w,h)=>{
    const span=120*(5.80/.73);
    g.save();g.scale(w/span,h/120);
    g.fillStyle='#252723';g.fillRect(0,0,span,120);
    g.fillStyle='#e2bd72';g.textBaseline='middle';g.textAlign='center';
    g.font='700 90px "Noto Serif CJK SC","Noto Sans CJK SC",serif';
    ['津','遙','逍','古'].forEach((glyph,i)=>g.fillText(glyph,span/2+(i-1.5)*133,60));
    g.restore();
  },0,true,768);
  for(const u of [-5.31,5.31]){lion(k,u,3.31,'#a5a498');lantern(k,u,3.42,.67,.87);}
  k.finish();
  return f;
}

function temple(ctx,parent,ground,solid){
  const f=frame(ctx,parent,[6476.9,-9533.8],.112,ground,'明教寺 · 古教弩台');
  const {k,at,yaw}=f;
  const masonry=interiorFinish(ctx.T,'greyBrick'),paving=interiorFinish(ctx.T,'outdoorPavers');
  for(const s of [-1,1]){
    k.finishBox(masonry,s*11.1,1.13,-6.48,18.5,2.26,19.8,'#888783');
    solid(...at(s*11.1,-6.48),9.17,9.83,2.34,0,yaw);
    for(let i=0;i<7;i++)k.box(s*(5+i*2.17),2.62,3.18,.19,.70,.23,'#cdcab7');
    k.box(s*11.55,2.93,3.18,14.12,.105,.14,'#c5c0ab');
  }
  k.box(0,1.14,-7.40,10.62,2.27,18.06,brick);
  k.finishBox(paving,0,1.104,2.28,8.33,2.208,1.88,'#bbb5a6');
  for(let i=0;i<12;i++){
    const top=(12-i)*.184;
    k.finishBox(paving,0,top*.50,3.09+i*.37,8.33,top,.393,'#b2ad9e');
    if(i%3===0)for(const side of [-1,1]){
      k.box(side*3.90,top+.42,3.09+i*.37,.145,.84,.171,'#8f9084');
      k.box(side*3.90,top+.849,3.09+i*.37,.238,.093,.246,'#c7c3b2');
    }
  }
  for(const s of [-1,1]){
    k.box(s*10.01,3.78,-6.49,.37,3.13,15.50,arch);
    k.box(s*5.07,4.17,1.55,6.35,3.77,.41,arch);
    latticeFront(k,s*2.66,1.824,4.14,1.13,2.02,'#6e3f34',false);
    k.rod(s*3.90,3.05,3.08,s*3.90,1.08,7.15,.106,'#adab9f');
    lion(k,s*4.65,5.29,'#9f9d8e');lantern(k,s*6.6,4.80,1.84,1.19);
  }
  for(const x of [-8.61,-5.74,-1.80,1.80,5.74,8.61])k.box(x,4.15,1.80,.37,3.69,.43,'#773932');
  k.box(0,5.84,-6.49,20.5,.36,16.32,trim);
  roof(k,23.4,18.2,5.92,'#6a634c');
  k.box(0,8.08,-6.02,14.22,1.36,9.51,arch);
  roof(k,16.64,11.4,8.84,'#6d6149');
  // Use the original upper temple plaque frame and a plain historical-reading title.
  // Do not reproduce the photographed handwriting or add a signature.
  k.box(0,5.11,1.87,4.18+.22,.79+.17,.136,trim);
  k.face(0,5.11,1.87+.077,4.18,.79,(g,w,h)=>{
    const span=120*(4.18/.79);
    g.save();g.scale(w/span,h/120);
    g.fillStyle='#252723';g.fillRect(0,0,span,120);
    g.fillStyle='#e2bd72';g.textBaseline='middle';g.textAlign='center';
    g.font='700 90px "Noto Serif CJK SC","Noto Sans CJK SC",serif';
    ['寺','教','明'].forEach((glyph,i)=>g.fillText(glyph,span/2+(i-1)*128,56));
    g.restore();
  },0,true,768);
  plaque(k,'古教弩台','淮河路',3.25,1.14,6.44,.49,'#615c52');
  k.finish();
  return {...f,stairAt(x,z){
    const [u,v]=f.local(x,z);
    if(Math.abs(u)>3.77||v<1.55||v>7.43)return null;
    const index=Math.max(0,Math.min(11,Math.floor((v-2.905)/.37)));
    return f.y+(12-index)*.184-ground(x,z);
  }};
}

function mansion(ctx,parent,ground,solid){
  const f=frame(ctx,parent,[6018.8,-9468.6],.083,ground,'李鸿章故居 · 灰砖门楼与院落');
  const {k,at,yaw}=f;
  const masonry=interiorFinish(ctx.T,'greyBrick'),paving=interiorFinish(ctx.T,'outdoorPavers');
  for(const side of [-1,1]){
    k.finishBox(masonry,side*7.5,1.76,.04,11.7,3.51,.43,'#a3a19a');
    solid(...at(side*7.5,.04),5.85,.23,3.55,0,yaw);
    for(let i=0;i<13;i++)k.box(side*7.5,3.51,(i-6)*.064,11.9,.11,.16,tile);
    k.box(side*13.4,1.71,-19.0,.48,3.41,37.2,'#a39d8a');
    solid(...at(side*13.4,-19),.23,18.58,3.47,0,yaw);
    for(const v of [-11.5,-24.9]){
      const u=side*9.88;
      const bay=frame(ctx,f.root,[u,v],side*PI*.5,()=>0,'李府 · 厢房');
      bay.k.box(0,1.87,0,10.3,3.74,5.05,'#77756a');roof(bay.k,11.8,6.2,3.91);
      bay.k.box(0,2.04,2.51,3.53,1.48,.105,'#593e37');bay.k.finish();
      const [x,z]=at(u,v);solid(x,z,2.46,5.0,3.74,0,yaw);
    }
    lantern(k,side*2.91,2.62,.68,1.13);
    k.finishBox(interiorFinish(ctx.T,'wood'),side*1.49,1.62,.15,.43,3.12,.21,'#785047');
    k.cyl(side*1.49,.17,.18,.43,.32,.43,'#85837a');
  }
  k.box(0,3.85,0,7.22,.45,2.27,brick);
  roof(k,8.55,3.65,4.11);
  plaque(k,'李府','李鸿章故居',1.20,3.56,3.16,.64);
  k.box(0,2.16,-36.72,25.9,4.32,.45,brick);
  solid(...at(0,-36.72),12.93,.23,4.32,0,yaw);
  for(const u of [-3.63,3.63])k.planter(u,-17.45,1.28,1.04,Math.round(u*6));
  k.finishBox(paving,0,.047,3.67,3.35,.074,7.42,'#a09f94');
  // Match the inner pair using the existing decorative lantern assembly.
  lantern(k,-1.75,2.62,.68,1.13);
  lantern(k,1.75,2.62,.68,1.13);
  k.finish();
  return f;
}

function parkMuseum(ctx,parent,ground,solid){
  const f=frame(ctx,parent,[6194.63,-10266.58],.012,ground,'三国合肥历史文化馆 · 北园馆舍');
  const {T}=ctx,{k,at,yaw}=f,brickwork=interiorFinish(T,'greyBrick'),pavers=interiorFinish(T,'outdoorPavers');
  const plaster=interiorFinish(T,'limePlaster'),wood=interiorFinish(T,'wood');
  k.finishBox(brickwork,0,.29,0,18.0,.58,17.8,'#969792');
  k.finishBox(plaster,0,1.80,-1.22,17.34,2.74,14.92,'#d6d1bc');
  for(const u of [-6.14,6.14]){
    k.finishBox(plaster,u,1.78,8.31,5.05,2.46,1.19,'#cdc7b6');
    latticeFront(k,u,8.94,1.86,3.58,1.38,'#413a32',false);
  }
  for(const u of [-8.55,-2.38,2.38,8.55]){
    k.finishBox(wood,u,1.92,8.87,.30,2.88,.34,'#55443a');
    k.box(u,.62,8.87,.47,.29,.49,'#85877b');
  }
  for(const u of [-1.48,1.48]){
    latticeFront(k,u,8.57,2.15,1.67,1.24,'#43382e',false);
    k.finishBox(wood,u,.90,8.57,1.78,.96,.15,'#5b4638');
  }
  for(let i=0;i<3;i++)k.finishBox(pavers,0,.09*(3-i),9.04+i*.43,4.94,.18*(3-i),.48,'#aba99d');
  tiledRoof(k,T,0,0,18.77,19.16,3.22,'#646967','#5b4939');
  for(const u of [-1.92,1.92])k.finishBox(wood,u,4.47,9.1,.20,2.40,.26,'#584a3a');
  k.box(0,5.69,9.1,4.23,.32,.28,'#625847');
  tiledRoof(k,T,0,8.97,5.22,3.96,5.76,'#656b66','#5b4939');
  heritagePlaque(k,0,3.06,9.65,5.12,.68,'三国合肥历史文化馆','逍遥津');
  // Preserve the original upper crown and main roof; project one broad lower eave on the same existing stock batches.
  tiledRoof(k,T,0,9.80,7.44,1.82,4.12,'#656b66','#5b4939',{rise:.30,eavePitch:7.44*.18});
  solid(...at(0,-.19),8.71,9.05,4.4,0,yaw);
  k.finish();return f;
}
function lakesidePavilion(ctx,parent,ground,solid){
  const f=frame(ctx,parent,[6549.3,-9931.8],.530,ground,'逍遥阁 · 多檐临水楼阁');
  for(let i=0;i<3;i++){
    const y=4.37*i,w=11.5-i*2.34,d=10.5-i*2.11,{k}=f;
    k.box(0,y+.17,0,w+.24,.35,d+.33,stone);
    for(const u of [-1,1])for(const v of [-1,1]){
      k.box(w*.461*u,y+1.78,d*.46*v,.43,3.11,.42,arch);
      k.box(w*.43*u,y+2.87,d*.42*v,.81,.22,.68,trim);
      lantern(k,w*.43*u,y+2.55,d*.49*v,.76);
    }
    k.box(0,y+1.63,0,w*.69,2.83,d*.70,'#986049');
    for(const side of [-1,1]){
      k.box(0,y+1.57,side*d*.354,w*.51,1.92,.065,'#543d33');
      k.box(0,y+.93,side*d*.362,w*.51,.068,.062,trim);
      k.box(0,y+2.38,side*d*.362,w*.51,.062,.071,trim);
      for(let j=-3;j<=3;j++)k.box(j*w*.068,y+1.58,side*d*.362,.047,1.65,.071,'#b69a65');
    }
    const deck=frame(ctx,f.root,[0,0],0,()=>y,'逍遥阁瓦檐');
    roof(deck.k,w+1.75,d+1.63,3.23);deck.k.finish();
  }
  f.k.finish();solid(...f.at(0,0),4.51,4.29,3.04,0,f.yaw);
  return f;
}

function grove(k,x,z,height,seed,riverside=false){
  const habitat=riverside?'shore':'park';
  k.tree(x,z,height,chooseTree(habitat,rnd(seed+208)),seed);
}

// Original line emblem for the oil-mill lane; not a copy of the ironwork mural.
function oilLaneMark(g){
  g.save();g.translate(609,159);g.scale(.68,1);
  g.lineCap=g.lineJoin='round';
  // Raised eaves above an oil millstone, in two offset strokes like a metal inlay.
  for(const [offset,color] of [[4,'#1a352e'],[0,'#e7d5aa']]){
    g.save();g.translate(0,offset);g.strokeStyle=color;g.lineWidth=8;
    g.beginPath();g.moveTo(-153,-87);g.quadraticCurveTo(-112,-53,-55,-93);
    g.lineTo(55,-93);g.quadraticCurveTo(112,-53,153,-87);
    g.lineTo(119,-53);g.lineTo(-119,-53);g.closePath();g.stroke();
    g.fillStyle=color;for(const x of [-105,105])g.fillRect(x-4,-54,8,130);
    for(const r of [56,15]){g.beginPath();g.arc(0,15,r,0,PI*2);g.stroke();}
    g.beginPath();g.moveTo(-133,79);g.lineTo(133,79);g.stroke();g.restore();
  }
  g.restore();
}

function streetSign(k,[x,z,yaw],title,sub,back){
  const color='#496759';
  k.cyl(x,.95,z,.108,1.91,.108,'#616b64');
  k.box(x,1.87,z,1.93,.58,.103,color,yaw);
  k.face(x+.058*sin(yaw),1.87,z+.058*cos(yaw),1.84,.52,printBoard({tag:'老城步行',title,sub,color}),yaw,false,320);
  if(back)k.face(x-.058*sin(yaw),1.87,z-.058*cos(yaw),1.84,.52,back,yaw+PI,false,448);
}

function offsetWalk(path,run,offset) {
  const [x,z,yaw]=path.at(run);
  return [x+cos(yaw)*offset,z-sin(yaw)*offset,yaw];
}

function pavedFrontage(T,group,ground,path,start,end,material) {
  const cuts=[start,...path.breaks.filter(s=>s>start&&s<end),end];
  for(const side of [-1,1]){
    const band=pathLine(cuts.map(run=>offsetWalk(path,run,side*6.70).slice(0,2)));
    pathStrip(T,group,'淮河路 · 花岗岩边带',band,.162,(x,z)=>ground(x,z)+.090,material);
  }
}

function walkGuide(k,x,z,yaw,[ahead,distance],[behind,backDistance]){
  const color='#3d5e56';
  k.cyl(x,.88,z,.10,1.75,.10,'#555d56');
  k.cyl(x,.132,z,.28,.106,.28,'#797c6a');
  k.box(x,1.80,z,1.31,.52,.105,color,yaw);
  for(const [angle,title,dist] of [[yaw+PI,ahead,distance],[yaw,behind,backDistance]]){
    const paint=printBoard({tag:'淮河路步行街',title,sub:'前行约 '+Math.round(dist/10)*10+' 米',color,accent:'#e7d6ae'});
    k.face(x+.061*sin(angle),1.80,z+.061*cos(angle),1.25,.47,paint,angle,false,384);
  }
}

function marketPocket(T,{group,k},ground,[x,z,yaw],solid){
  const s=sin(yaw),c=cos(yaw);
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const finish=(name,color)=>cityFinish(new T.MeshStandardMaterial({color,roughness:.91,side:T.DoubleSide}),name);
  const bay=pathLine([at(-4.35,1.20),at(5.72,1.20)]);
  pathStrip(T,group,'淮河路 · 摊位石砖铺面',bay,2.05,(X,Z)=>ground(X,Z)+.083,finish('pavers','#a59a89'));
  const edge=pathLine([at(-4.35,3.15),at(5.72,3.15)]);
  pathStrip(T,group,'淮河路 · 摊位花岗石收边',edge,.10,(X,Z)=>ground(X,Z)+.092,finish('granite','#7e7768'));
  const [bx,bz]=at(4.33,-.29),[rx,rz]=at(2.66,-.30);
  k.bench(bx,bz,2.15,yaw);solid(bx,bz,1.075,.29,1.08,0,yaw);
  k.box(rx,.40,rz,.50,.65,.43,'#68726d',yaw);
  k.box(rx,.75,rz,.53,.07,.46,'#898b77',yaw);
  k.box(rx+s*.224,.63,rz+c*.224,.31,.102,.021,'#393e39',yaw);
  solid(rx,rz,.25,.217,.79,0,yaw);
  const [sx,sz]=at(-2.84,-.28);
  streetSign(k,[sx,sz,yaw],'淮河路西段','冰粉凉饮 · 街边歇脚');
  solid(sx,sz,.13,.13,1.43,0,yaw);
  for(let i=0;i<9;i++){
    const [dx,dz]=at(-3.5+i*.141,-.59);
    k.box(dx,.105,dz,.069,.021,.27,'#525550',yaw);
  }
  const pose=at(-.77,2.16);
  return {bench:{x:bx,z:bz,yaw},pose:[...pose,direction(...pose,x,z)]};
}

function modelBoat(ctx,parent){
  const {T,materials}=ctx,root=new T.Group();root.name='逍遥湖脚踏船';parent.add(root);
  const k=landmarkKit(T,materials,root,()=>0);
  k.ball(0,.06,0,1.92,.47,3.17,'#e3d7ac');
  k.box(0,.34,-.11,1.63,.14,2.19,'#937c59');
  for(const side of [-1,1]){
    k.rod(side*.78,.47,-.85,side*.78,1.65,-.85,.071,'#728075');
    k.rod(side*.78,.47,1,side*.78,1.65,1,.071,'#728075');
  }
  k.ball(0,1.71,.02,1.86,.23,2.48,'#b87e51');
  k.box(0,.53,.28,1.46,.22,.38,'#687e75');
  const pilot=actor(ctx,root,2);
  pilot.group.scale.setScalar(.74);walk(pilot,0,0,.44,-.12,0,0);
  k.finish();
  return root;
}

function footDeck(ctx,parent,ground,points,width,name,pavers,kind){
  const {T,materials}=ctx;
  const park=kind==='park',road=kind==='road';
  const path=pathLine(points),length=path.length,y0=ground(...points[0]),y1=ground(...points.at(-1));
  const height=run=>{
    const f=run/length;
    return (1-f)*y0+f*y1+(park ? .46 : .87)*sin(f*PI);
  };
  const k=landmarkKit(T,materials,parent,()=>0);
  pathStrip(T,parent,name,path,width*.50,(x,z,run)=>height(run)+.064,pavers);
  for(const side of park ? [-1,1] : road ? [-1] : [1]){
    let previous;
    for(let n=3;n<length-2.1;n+=2.1){
      const [x,z,heading]=path.at(n),y=height(n),offset=side*(width*.50-.086);
      const X=x+cos(heading)*offset,Z=z-sin(heading)*offset;
      k.box(X,y+.48,Z,.105,.98,.12,park?'#8e8f81':'#6c7370',heading);
      if(previous)for(const h of [.35,.88])k.rod(X,y+h,Z,previous[0],previous[1]+h,previous[2],.081,'#858a7f');
      previous=[X,y,Z];
    }
  }
  if(park||road)for(const f of [.20,.50,.80]){
    const [x,z,yaw]=path.at(length*f),floor=ground(x,z),span=height(length*f)-floor;
    if(span>.33)k.box(x,floor+span*.50,z,width*.89,span,.89,stone,yaw);
  }
  if(road)for(let n=5.5;n<length-4;n+=9.8){
    const [x,z,yaw]=path.at(n);k.box(x,height(n)+.077,z,.16,.021,3.25,'#cdc4a5',yaw);
  }
  k.finish();
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const x0=Math.min(...xs)-width,x1=Math.max(...xs)+width,z0=Math.min(...zs)-width,z1=Math.max(...zs)+width;
  return {path,height,road,at(x,z){
    if(x<x0||x>x1||z<z0||z>z1)return null;
    const run=path.locate(x,z,width*.50-.02);
    return run===null?null:height(run)+.056-ground(x,z);
  }};
}

function riverWalk(ctx,parent,ground,crossing,pavers){
  const [a,b]=crossing,yaw=direction(...a,...b),s=sin(yaw),c=cos(yaw);
  const shifted=side=>[[a[0]-s*16+c*side,a[1]-c*16-s*side],
    ...crossing.map(([x,z])=>[x+c*side,z-s*side]),[b[0]+s*14+c*side,b[1]+c*14-s*side]];
  const cross=footDeck(ctx,parent,ground,shifted(6.5),3.46,'淮河路桥 · 北侧人行道',pavers,'walk');
  const asphalt=shoreMaterial(ctx.T,'stone');asphalt.color.setHex(0x6d7371);
  const street=footDeck(ctx,parent,ground,shifted(0),8.5,'淮河路桥 · 车行桥面',asphalt,'road');
  return {cross,street};
}

function parkWalks(ctx,parent,ground,rows,pavers){
  return rows.map(([name,width,points])=>{
    const a=points[0],b=points.at(-1);
    const from=direction(...a,...points[1]),to=direction(...points.at(-2),...b);
    return footDeck(ctx,parent,ground,[[a[0]-3.2*sin(from),a[1]-3.2*cos(from)],...points,
      [b[0]+3.2*sin(to),b[1]+3.2*cos(to)]],width,name,pavers,'park');
  });
}

// The two blockers were measured in a continuous keyboard walk along OSM
// 89922674. Keep the original link and 1.34m transit board with both solid
// posts, but use the same 22m stone promenade's side furnishing band.
const huaiheGuidePositions=new Map([
  ['visit-oldTownLi',{post:[6020.9722,-9466.6426],side:-1,shifts:[3.5,6.5,-3.5,9.5,-6.5,0]}],
  ['oldTownStreet',{post:[6620.3257,-9491.0928],side:1,shifts:[0,3.5,-3.5,6.5,-6.5,9.5,-9.5]}],
]);
const sideOffsets=[6.05,6.8,7.55];
const entries=[
  ['oldTownHuaiheWest','淮河路步行街 · 西口（宿州路侧）',7.45,1],
  ['oldTownHuaiheEast','淮河路步行街 · 东口（环城东路侧）',6.2,-1],
];
const from=(x,z,yaw,side,along)=>[
  x+Math.cos(yaw)*side+Math.sin(yaw)*along,
  z-Math.sin(yaw)*side+Math.cos(yaw)*along,
];

// Includes the face, posts and post feet, not just the centre of the panel.
export function huaiheBoardFootprint({x,z,yaw,side}){
  const face=yaw-side*Math.PI*.5;
  return [-.74,0,.74].flatMap(u=>[-.15,.15].map(v=>from(x,z,face,u,v)));
}

export function huaihePublicWalk(path){
  function board(link,clear){
    const known=huaiheGuidePositions.get(link.key);
    if(!known||Math.hypot(link.pose[0]-known.post[0],link.pose[1]-known.post[1])>30)return;
    const run=path.locate(...known.post,3);
    if(run===null)return;
    const [lx,lz,yaw]=link.path.at(link.path.length*.60);
    for(const side of [known.side,-known.side]){
      for(const offset of sideOffsets){
        for(const shift of known.shifts){
          const at=run+shift;
          if(at<8||at>path.length-8)continue;
          const [cx,cz,heading]=path.at(at),[x,z]=from(cx,cz,heading,offset*side,0);
          const linkSide=(x-lx)*Math.cos(yaw)-(z-lz)*Math.sin(yaw)<0?-1:1;
          const placement={x,z,yaw,side:linkSide};
          const outline=huaiheBoardFootprint(placement);
          const withinPaving=outline.every(([a,b])=>
            path.locate(a,b,10.4)!==null&&path.locate(a,b,4.5)===null);
          if(withinPaving&&clear(x,z,.80)&&outline.every(([a,b])=>clear(a,b,.12)))return placement;
        }
      }
    }
  }
  function walkingEntries(clear){
    return Object.fromEntries(entries.flatMap(([key,label,inset,dir])=>{
      const run=dir>0?inset:path.length-inset;
      const [x,z,heading]=path.at(run),yaw=heading+(dir<0?Math.PI:0);
      const safe=[0,.7,1.4].every(v=>[-.42,0,.42].every(u=>clear(...from(x,z,yaw,u,v))));
      return safe?[[key,{label,pose:[x,z,yaw]}]]:[];
    }));
  }
  // Use both actual ends of the existing paved connection. They can be
  // on the same side when a sign is placed alongside its former crossing.
  function guideRows(link,{x,z,yaw,side}){
    const face=yaw-side*Math.PI*.5,c=Math.cos(face),s=Math.sin(face);
    return [[link.path.at(0),link.name],[link.path.at(link.path.length),link.target.segment.name]].map(([[X,Z],name])=>{
      const dx=X-x,dz=Z-z,right=dx*c-dz*s;
      const arrow=Math.abs(right)>.30?(right<0?'←':'→'):(dx*s+dz*c<=1.85?'↑':'↓');
      return [arrow,name];
    });
  }
  return {board,entries:walkingEntries,guideRows};
}

export function oldTown(ctx,scene,map,ground,{mapFill,solid,streetEdge}){
  const {T,materials}=ctx,root=new T.Group();root.name='淮河路与逍遥津';root.visible=false;scene.add(root);
  const pavement=shoreMaterial(T,'stone'),alley=shoreMaterial(T,'stone');
  pavement.color.setHex(0xccc2b5);alley.color.setHex(0xa8a89a);
  const slab=shoreMaterial(T,'stone'),edgeStone=shoreMaterial(T,'stone');
  slab.color.setHex(0xb9b6ab);edgeStone.color.setHex(0x797e73);
  const lanes=Object.values(map.lanes).map(line=>pathLine(line));
  const publicLanes=streetEdge.map(([kind,id,name,type,level,points])=>pathLine(points));
  const main=pathLine(map.lanes['89922674']);
  const publicWalk=huaihePublicWalk(main);
  const paths=map.walks.map(([width,points])=>({path:pathLine(points),width}));
  const squares=new Map(),cell=(x,z)=>Math.floor(x/180)+':'+Math.floor(z/180);
  function batch(x,z){
    const key=cell(x,z);
    if(!squares.has(key)){
      const group=new T.Group();group.name='老城 · 街巷与绿化';root.add(group);
      squares.set(key,{group,k:landmarkKit(T,materials,group,ground),x,z});
    }
    return squares.get(key);
  }
  for(const {path,width} of paths){
    // Keep the pavement visible locally along walks longer than one scenery cell.
    for(let start=0;start<path.length;start+=120){
      const end=Math.min(start+120,path.length),[x,z]=path.at((start+end)*.5);
      const {group}=batch(x,z),promenade=width>7;
      pathStrip(T,group,promenade?'淮河路 · 步行街石板':'OSM 人行步道',path,width*.50,
        (x,z)=>ground(x,z)+(promenade?.071:.054),promenade?slab:alley,[start,end]);
      if(promenade)pavedFrontage(T,group,ground,path,start,end,edgeStone);
    }
  }
  const water=map.water.map(([name,mode,level,outer,holes])=>
    openWater(T,root,{outer,islands:holes},ringMesh,{name,level,palette:mode==='river'?'wetland':'park'}));
  mapFill('park',map.park,[]);mapFill('park',map.bao,[]);
  for(const [,, ,outer,holes] of map.water)mapFill('water',outer,holes);
  const {cross,street}=riverWalk(ctx,root,ground,map.riverCrossing,pavement);
  const parkDecks=parkWalks(ctx,root,ground,map.parkBridges,pavement);
  const decks=[cross,street,...parkDecks];
  function bridgeAt(x,z){
    for(const deck of decks){
      const rise=deck.at(x,z);if(rise!==null)return {rise,road:deck.road};
    }
    return null;
  }

  const gate=parkGate(ctx,root,ground,solid),templeFront=temple(ctx,root,ground,solid),li=mansion(ctx,root,ground,solid);
  const threeKingdoms=parkMuseum(ctx,root,ground,solid);
  const entryPlaces={
    oldTownLi:li.pose(0,5.18),
    oldTownMingjiao:[...templeFront.pose(0,2.42),templeFront.stairAt(...templeFront.at(0,2.42))],
    oldTownSanguo:threeKingdoms.pose(0,12.54),
  };
  const targets=[
    ['李鸿章故居',main.locate(...li.at(0,4),61)],
    ['明教寺',main.locate(...templeFront.at(0,10),90)],
    ['淮河路东口',main.length],
  ].filter(([,run])=>run!==null).sort((a,b)=>a[1]-b[1]);
  for(const [i,run] of [188,394,644,828].entries()){
    const [x,z,yaw]=offsetWalk(main,run,i%2?6.70:-6.70);
    if(publicLanes.some(path=>path.locate(x,z,3.85)!==null)||map.shops.some(p=>metres([x,z],p)<2.4))continue;
    const next=targets.find(([,s])=>s>run+13),last=targets.findLast(([,s])=>s<run-13);
    walkGuide(batch(x,z).k,x,z,yaw,
      next?[next[0],next[1]-run]:['淮河路东口',main.length-run],
      last?[last[0],run-last[1]]:['淮河路西口',run]);
    solid(x,z,.15,.15,1.80,0,yaw);
  }
  for(let run=16;run<main.length-10;run+=15.6){
    for(const side of [-1,1]){
      const [x,z,yaw]=offsetWalk(main,run+(side>0?4.1:0),side*6.70);
      if(publicLanes.some(path=>path.locate(x,z,3.85)!==null))continue;
      const {k}=batch(x,z);
      k.box(x,.082,z,.41,.022,.64,'#4f534d',yaw);
      for(let i=-3;i<=3;i++){
        const f=i*.079;
        k.box(x+sin(yaw)*f,.095,z+cos(yaw)*f,.326,.012,.034,'#85867a',yaw);
      }
    }
  }
  const pagoda=lakesidePavilion(ctx,root,ground,solid);
  const [mainX,mainZ,mainYaw]=main.at(main.length-145);
  const views={
    oldTownStreet:{label:'淮河路步行街 · 东段',pose:[mainX,mainZ,mainYaw+PI]},
    oldTownNorthOil:{label:'北油坊巷 · 老城支巷',pose:lanes[2].at(lanes[2].length-56)},
    oldTownLi:{label:'李鸿章故居 · 李府门楼',pose:li.pose(0,7.2)},
    oldTownMingjiao:{label:'明教寺 · 古教弩台',pose:templeFront.pose(0,16.0)},
    oldTownGate:{label:'逍遥津公园 · 南门',pose:gate.pose(0,8.3)},
    oldTownPavilion:{label:'逍遥津 · 逍遥阁',pose:[6514.0,-9929.8,1.627]},
    oldTownNorthMuseumWalk:{label:'逍遥津北园 · 三国馆导视',pose:[6227.1,-10266.9,-1.21]},
    oldTownBao:{label:'包公园 · 芜湖路湖畔',pose:[6914.4,-8671.7,-1.36]},
  };
  const benches=[],lightSites=[],stalls=[];
  const [ax,az]=map.stations.dadongmen[1][0].slice(1);
  const start=[ax-4.70,az+.18],point=[ax-.71,az+6.26],link=cross.path.at(cross.path.length-3);
  const approach=pathLine([start,point,link.slice(0,2)]);
  pathStrip(T,root,'大东门 A 口 · 淮河路桥导向步道',approach,1.59,(x,z)=>ground(x,z)+.075,pavement);
  const hintYaw=direction(...point,...start);
  streetSign(batch(ax-1.44,az+4.0).k,[ax-1.44,az+4.0,hintYaw],'淮河路步行街','沿北侧人行道过桥');
  const avenue=pathLine([gate.at(0,12.6),gate.at(0,0),gate.at(0,-16.5),[6396,-9705],[6418,-9788],[6436,-9802]]);
  pathStrip(T,root,'逍遥津南门 · 石板步行广场',avenue,3.85,(x,z)=>ground(x,z)+.10,pavement);
  const museumWalk=[[6226.5,-10267],[6215.05,-10258.3],[6210.2,-10254],[6194.65,-10253.04]];
  pathStrip(T,root,'逍遥津北园 · 三国馆石板步道',pathLine(museumWalk),1.45,(x,z)=>ground(x,z)+.083,pavement);
  const galleryPaving=batch(6213,-10258).k;
  for(const [x,z,yaw,title,sub,back] of [
    [6232.2,-10265.2,-.32,'三国合肥历史文化馆','沿左前方石板路进馆'],
    [6394.8,-9691.1,.04,'逍遥津 · 湖畔导览','东园 · 逍遥阁　北园 · 三国馆'],
    // South curb: the park face must look south. Reverse directions follow
    // the game path to the east end of lane 303050370, not the west mission pin.
    [6384.8,-9635.2,0,'寿春路 · 人行横道','过街前往逍遥津南门',
      printBoard({tag:'逍遥津路 · 直行往淮河路',title:'北油坊巷东口',sub:'前行约 45 米后右转',
        color:'#344e46',accent:'#ebdab1',art:oilLaneMark})],
  ])streetSign(batch(x,z).k,[x,z,yaw],title,sub,back);
  galleryPaving.bench(6211.8,-10257.9,2.27,Math.PI);
  benches.push({x:6211.8,z:-10257.9,yaw:Math.PI});
  galleryPaving.cyl(6214.1,1.52,-10256.8,.096,3.03,.096,'#61655c');
  galleryPaving.box(6214.1,3.09,-10256.8,.37,.162,.345,'#a49d75');
  lightSites.push({x:6214.1,z:-10256.8,y:ground(6214.1,-10256.8)+3.07,kind:'path'});
  // This hand-painted crossing is independent of the road network's generated ones.
  const crossing=batch(6380.5,-9650.8).k,step=1.11;
  const parkWalk={x:6380.6,z:-9640.7,dx:0,dz:-1,length:16*step,half:2.20};
  for(let i=0;i<17;i++)crossing.box(parkWalk.x,.093,parkWalk.z-i*step,parkWalk.half*2,.014,.55,'#ddd9bf',.016);
  const guideRoute={museumWalk,streetGate:[[6365.5,-9538],[6373.1,-9590.8],[6378.3,-9631.8],[6380.65,-9645],gate.at(0,12.6),gate.at(0,0),gate.at(0,-11.7)],
    templeSteps:[templeFront.at(0,7.85),templeFront.at(0,1.9)]};
  for(let n=15;n<main.length-12;n+=19){
    const [x,z,yaw]=main.at(n),side=n%3===0?-1:1,c=cos(yaw),s=sin(yaw);
    const X=x+c*side*5.4,Z=z-s*side*5.4;
    if(metres([X,Z],li.at(0,0))<18||metres([X,Z],templeFront.at(0,0))<26)continue;
    const {k}=batch(X,Z);
    k.planter(X,Z,1.72,1.12,n);
    if(n%2){
      k.cyl(X,1.96,Z,.128,3.92,.128,'#5d6460');
      k.box(X,4.02,Z,.49,.21,.38,trim,yaw);
      lightSites.push({x:X,z:Z,y:ground(X,Z)+3.89,kind:'path'});
    }else{
      k.bench(X,Z,2.13,yaw);benches.push({x:X,z:Z,yaw:yaw+PI});
    }
  }
  for(const [i,n] of [113,236,333,508,674,724,786,839,876].entries()){
    const [x,z,yaw]=main.at(n),side=i%2?1:-1,offset=side*(i===1?3.75:7.45);
    const stall=[x+cos(yaw)*offset,z-sin(yaw)*offset,yaw-side*PI/2,[5,3,8,7,2,5,3,4,8][i]];
    stalls.push(stall);
    if(i===1){
      const {bench,pose}=marketPocket(T,batch(stall[0],stall[1]),ground,stall,solid);
      views.oldTownMarketWest={label:'淮河路西段 · 冰粉摊',pose};
      benches.push(bench);
    }
  }
  for(const [i,n] of [72,199,358,533,698,787,865].entries()){
    const [x,z,yaw]=main.at(n),s=sin(yaw),c=cos(yaw);
    const at=u=>[x+c*u,z-s*u],kit=batch(x,z).k;
    const base=Math.max(ground(...at(-8.4)),ground(...at(8.4))),top=base+5.95;
    for(const u of [-8.4,8.4]){
      const [X,Z]=at(u);kit.cyl(X,(top-ground(X,Z))*.50,Z,.13,top-ground(X,Z),.13,'#625849');
    }
    let prior;
    for(let n=0;n<13;n++){
      const u=(n-6)*1.4,[X,Z]=at(u),h=top-.46*sin(n*PI/12),relative=h-ground(X,Z);
      if(prior)kit.rod(X,relative,Z,prior[0],prior[1]-ground(prior[0],prior[2]),prior[2],.031,'#6a5849');
      if(n%2===1)lantern(kit,X,relative-.33,Z,1.02+.1*(i%2));
      prior=[X,h,Z];
    }
  }
  const signs=[
    ['庐州味道','今日推荐　小笼、米饺','#8a4536'],
    ['老城书房','淮河路南侧　/　旧书与文创','#355e58'],
    ['逍遥夜市','晚间茶点　树下歇脚','#535075'],
    ['庐阳新片','本周上映　街区影展','#39526c'],
    ['巷口茶事','茶点　焙香乌龙','#665435'],
  ];
  const billboardShops=map.shops.filter(p=>p[0]>6130&&p[0]<6730&&p[1]>-9540&&p[1]<-9450);
  billboardShops.filter((_,i)=>i%3===0).forEach(([x,z,yaw,width],i)=>{
    const [title,sub,color]=signs[i%signs.length],s=sin(yaw),c=cos(yaw),w=Math.min(7.75,width*.90);
    const k=batch(x,z).k,X=x+s*.94,Z=z+c*.94;
    k.box(X,4.46,Z,w+.22,1.35,.17,'#555b55',yaw);
    k.face(X+s*.098,4.46,Z+c*.098,w,1.22,printBoard({tag:'淮河路',title,sub,color}),yaw,true,456);
    k.box(x+s*.98,3.10,z+c*.98,w+.36,.14,1.33,color,yaw,.115);
  });
  for(const [key,title,sub] of [['oldTownStreet','淮河路步行街','向西经过明教寺、李府'],
    ['oldTownGate','逍遥津公园','南门、逍遥阁与湖畔'],
    ['oldTownNorthOil','北油坊巷','撮造山巷、宿州路']]){
    const [x,z,yaw]=views[key].pose,X=x+cos(yaw)*3.15,Z=z-sin(yaw)*3.15;
    streetSign(batch(X,Z).k,[X,Z,yaw+PI],title,sub);
  }
  for(let x=5929;x<6775;x+=15)for(let z=-10431;z<-9659;z+=15){
    const key=x*17+z*29,X=x+8.9*rnd(key),Z=z+9.1*rnd(key+11);
    if(!insideRing(map.park,X,Z)||oldTownWater(X,Z)||paths.some(({path})=>path.locate(X,Z,4.5)!==null))continue;
    if(metres([X,Z],pagoda.at(0,0))<19||metres([X,Z],gate.at(0,0))<25||
      metres([X,Z],views.oldTownPavilion.pose)<13||metres([X,Z],threeKingdoms.at(0,0))<28)continue;
    const nearWater=oldTownWater(X-11,Z)||oldTownWater(X+11,Z)||oldTownWater(X,Z-11)||oldTownWater(X,Z+11);
    grove(batch(X,Z).k,X,Z,6.7+5.7*rnd(key+7),key,nearWater);
  }
  for(const [x,z,yaw] of [[6391,-9698,0],[6351,-9767,PI*.5],[6528,-9924,1.36],[6500,-9743,-.72]]){
    const {k}=batch(x,z);k.bench(x,z,2.4,yaw);benches.push({x,z,yaw});
    k.cyl(x+1.9,1.57,z,.105,3.14,.105,'#5e645e');k.box(x+1.9,3.17,z,.38,.17,.35,'#cac0a2',yaw);
    lightSites.push({x:x+1.9,z,y:ground(x+1.9,z)+3.13,kind:'path'});
  }
  const riverRing=map.water.find(([,mode])=>mode==='river')?.[3];
  if(riverRing){
    const edge=pathLine(riverRing);
    for(let n=14;n<edge.length-10;n+=23){
      const [x,z,yaw]=edge.at(n);
      if(z< -9690||z> -8940||Math.abs(z+9478)<31)continue;
      for(const s of [-1,1]){
        const X=x+cos(yaw)*s*7.6,Z=z-sin(yaw)*s*7.6;
        if(oldTownWater(X,Z)||publicLanes.some(path=>path.locate(X,Z,8)!==null))continue;
        const {k}=batch(X,Z);grove(k,X,Z,5.9+2.4*rnd(n),n,true);
        k.shrub(X+1.25,Z-.23,2.13,1.06,1.61,n%2?'osmanthus':'camphor',X*23+Z*41);
      }
    }
  }
  for(const {k} of squares.values())k.finish();
  const walkLane=avenue;
  const crowds=[main,...lanes.slice(2),walkLane].flatMap((path,i)=>
    Array.from({length:i===0?22:i===5?7:6},(_,j)=>{
      const child=(j+i)%11===3,person=actor(ctx,root,(j+i)%4,child);
      person.group.name='老城 · 游客';if(child)person.group.scale.setScalar(.72);
      return {path,person,i,j,offset:(j+1)*path.length/(i===0?23:8)};
    }));
  const readers=[
    ['李府门前 · 参观者',li,[[0,1.85,12],[7,.70,4.85,PI,'读入馆牌'],[13,.70,4.85],[20,-1.4,9.4],[28,1.85,12]],2],
    ['三国馆 · 入馆观众',threeKingdoms,[[0,10,13.8],[7,2.2,13.7],[11,.72,11.8,PI,'查看场次'],[17,.72,11.8],
      [23,4.1,13.6],[29,10,13.8]],1],
    ['三国馆 · 离馆观众',threeKingdoms,[[0,-.87,10.82],[7,-.83,14.3],[11,1.89,14.3,0,'等候同伴'],[17,1.89,14.3],
      [24,-.87,10.82]],0],
  ].map(([name,front,route,style])=>{
    const person=actor(ctx,root,style);person.group.name=name;
    return {person,front,route,offset:(style+1)*3.78};
  });
  const boats=[modelBoat(ctx,root),modelBoat(ctx,root)];
  const lakeRuns=[
    pathLine([[6539,-10050],[6580,-10040],[6622,-10023],[6671,-10010],[6701,-10002]]),
    pathLine([[6501,-9864],[6543,-9855],[6600,-9851],[6661,-9850],[6703,-9838]]),
  ];
  return {views,publicWalk,entryPlaces,guideRoute,parkWalk,benches,lightSites,stalls,mapTrails:[...Object.values(map.lanes),museumWalk],paths,cross,street,parkDecks,
    eastExitYaw:direction(...start,...point),
    deckLevel(x,z,level,reach){
      if(x<5920||x>6920||z< -10480||z> -9440)return null;
      const stairs=templeFront.stairAt(x,z);
      if(stairs!==null&&Math.abs(stairs-level)<=reach)return stairs;
      const deck=bridgeAt(x,z);
      return deck&&Math.abs(deck.rise-level)<=reach?deck.rise:null;
    },
    rest(x,z){return x>5450&&z<-8360?benches.find(b=>Math.hypot(x-b.x,z-b.z)<1.65):null;},
    blocked(x,z,level,vehicle){
      if(x<5450||x>7610||z< -10485||z> -8350)return false;
      const deck=bridgeAt(x,z);
      if(deck&&Math.abs(level-deck.rise)<.29)return vehicle&&!deck.road;
      if(vehicle&&templeFront.stairAt(x,z)!==null)return true;
      if(oldTownWater(x,z)&&level<.88)return true;
      return vehicle&&Math.abs(level)<.65&&!publicLanes.some(path=>path.locate(x,z,4.8)!==null)&&
        (main.locate(x,z,9.75)!==null||lanes.slice(1).some(path=>path.locate(x,z,1.95)!==null)||insideRing(map.park,x,z));
    },
    update(p,time,dark,wet,minute,smooth){
      root.visible=p.overview||p.x>4700&&p.x<8430&&p.z< -7760&&p.z> -11460;
      if(!root.visible)return;
      for(const {group,x,z} of squares.values())group.visible=p.overview||Math.hypot(x-p.x,z-p.z)<(smooth?355:590);
      for(const surface of water)surface(time,dark,wet);
      const rush=minute>=630&&minute<=1350;
      for(const {person,front,route,offset} of readers){
        const point=visitAt(route,(time+offset)%route.at(-1)[0]);
        const [x,z]=front.at(point.x,point.z);
        person.group.visible=!p.overview&&Math.hypot(p.x-x,p.z-z)<45;
        if(!person.group.visible)continue;
        walk(person,time,x,ground(x,z)+.075,z,front.yaw+point.yaw,point.moving?.73:0);
        if(point.activity)person.rig.head.rotation.x=.13+.095*sin(time*1.1);
      }
      for(const {path,person,i,j,offset} of crowds){
        const range=path.length,run=(time*(.77+.16*rnd(j+19))+offset)%(range*2),forwards=run<range;
        const [x,z,yaw]=path.at(forwards?run:range*2-run),side=(j%2?1:-1)*(i===0?2.10+.69*j%3:.54+.18*j%3);
        const X=x+cos(yaw)*side,Z=z-sin(yaw)*side;
        person.group.visible=!p.overview&&(rush||j%3===0)&&Math.hypot(X-p.x,Z-p.z)<(smooth?74:112);
        if(person.group.visible)walk(person,time,X,ground(X,Z)+.053,Z,yaw+(forwards?0:PI),.69);
      }
      boats.forEach((boat,i)=>{
        const path=lakeRuns[i],d=(time*.77+i*41)%(path.length*2),forward=d<path.length;
        const [x,z,yaw]=path.at(forward?d:path.length*2-d),body=oldTownWater(x,z);
        boat.visible=!!body&&!p.overview&&rush&&Math.hypot(x-p.x,z-p.z)<240;
        if(boat.visible){boat.position.set(x,body.level+.22+.042*sin(time*1.8+i),z);boat.rotation.y=yaw+(forward?0:PI);}
      });
    },
  };
}

export function oldTownTraffic(nav,details,bridges){
  const loops=[
    ['马鞍山路 · 老城方向',[[7070,-5150],[7035,-5878],[6630,-6224],[6462,-5525]],135,9.3],
    ['长江中路 · 老城商圈',[[6748,-9460,'123094835'],[5850,-9240],[5870,-9680]],126,8.1],
    ['芜湖路 · 包公园',[[6946,-8654],[6754,-8652],[6179,-8431],[6350,-8038]],134,8.5],
  ];
  return loops.flatMap(([name,points,spacing,pace])=>{
    const course=laneLoop(nav,points.map(([x,z,way])=>({x,z,way})),details,false,bridges);
    return course&&course.total>480&&course.total<6200&&course.points.every(p=>cityBounds(p.x,p.z,.03))
      ?[{name,course,spacing,pace}]:[];
  });
}
