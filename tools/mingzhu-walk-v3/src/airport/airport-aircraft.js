import {transportGlass} from '../landmarks/hub-kit.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

export const airlines=[
  {id:'southern',code:'CZ',gate:'A01',short:'南航',name:'中国南方航空',english:'CHINA SOUTHERN AIRLINES',ink:'#1a4778',fin:'#2178b5',stripe:'#2681b4'},
  {id:'eastern',code:'MU',gate:'A02',short:'东航',name:'中国东方航空',english:'CHINA EASTERN',ink:'#203a68',fin:'#e8e9e6',stripe:'#a52b3a'},
  {id:'airchina',code:'CA',gate:'A03',short:'国航',name:'中国国际航空',english:'AIR CHINA',ink:'#282d34',fin:'#e9eae6',stripe:'#32618a'},
];

const tau=2*Math.PI, nose=18.785, tail=-18.785;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const blend=(a,b,t)=>a+(b-a)*t;
const random=i=>{const t=Math.sin(i*15.386+8.912)*42569.67;return t-Math.floor(t);};
const hull=[
  [tail,4.98,.012,.020],[-18.15,4.90,.19,.20],[-17.43,4.75,.47,.49],[-16.59,4.59,.80,.81],
  [-15.29,4.39,1.25,1.30],[-13.67,4.25,1.65,1.68],[-11.88,4.22,1.89,1.92],
  [-9.60,4.22,1.974,1.985],[10.80,4.22,1.974,1.985],[12.00,4.22,1.96,1.98],
  [13.03,4.20,1.91,1.94],[14.05,4.15,1.80,1.84],[14.92,4.07,1.66,1.72],
  [15.85,3.93,1.47,1.55],[16.64,3.80,1.26,1.37],[17.28,3.72,1.03,1.14],
  [17.87,3.71,.77,.89],[18.33,3.72,.51,.61],[18.62,3.73,.24,.31],[nose,3.74,.003,.004],
];
const sections=[
  [1.47,3.28,5.47,-6.32,.78],[3.01,3.36,4.93,-5.91,.67],[5.69,3.55,3.38,-5.63,.54],
  [9.25,3.88,1.23,-5.83,.38],[13.63,4.29,-1.52,-6.14,.23],[17.05,4.75,-3.98,-6.39,.105],
];
const tailplane=[
  [.48,4.89,-10.32,-17.48,.38],[1.8,4.98,-11.24,-17.49,.27],
  [4.2,5.14,-13.35,-17.91,.16],[6.15,5.28,-15.41,-18.28,.078],
];

export function airlineEmblem(g,airline,x,y,size){
  g.save();g.translate(x,y);g.scale(size/100,size/100);
  if(airline.motif){
    g.fillStyle='#fff3d5';
    if(airline.motif==='fan'){
      for(let i=0;i<7;i++){g.rotate(tau/7);g.beginPath();g.ellipse(0,-21,5,18,.33,0,tau);g.fill();}
    }else if(airline.motif==='arc'){
      for(let i=0;i<3;i++){g.beginPath();g.moveTo(-35,11*i-7);g.quadraticCurveTo(6,2+11*i,41,-42+11*i);g.quadraticCurveTo(13,20+10*i,-35,11*i-7);g.fill();}
    }else for(let i=0;i<3;i++){g.save();g.rotate(-.42);g.fillRect(-39+i*9,-20+i*12,70,6);g.restore();}
    g.restore();return;
  }
  if(airline.id==='southern'){
    g.fillStyle='#d93442';g.strokeStyle='#f6efec';g.lineWidth=1.9;g.lineJoin='round';
    for(let i=0;i<5;i++){
      g.save();g.rotate(i*tau/5-.21);
      g.beginPath();g.moveTo(0,7);g.bezierCurveTo(-12,-2,-21,-18,-10,-34);
      g.bezierCurveTo(1,-48,23,-30,13,-15);g.bezierCurveTo(7,-14,8,-33,0,-27);
      g.bezierCurveTo(-7,-19,6,-4,0,7);g.closePath();g.fill();g.stroke();g.restore();
    }
  }else if(airline.id==='eastern'){
    g.fillStyle='#254f91';g.beginPath();
    g.moveTo(-43,14);g.bezierCurveTo(-24,27,1,32,23,15);g.bezierCurveTo(41,2,44,-15,25,-28);
    g.bezierCurveTo(29,-6,3,9,-18,11);g.lineTo(-32,4);g.lineTo(-27,14);g.closePath();g.fill();
    g.fillStyle='#cb303b';g.beginPath();g.moveTo(-34,8);g.bezierCurveTo(-27,-14,-3,-33,19,-34);
    g.bezierCurveTo(28,-34,32,-31,37,-26);g.lineTo(21,-26);g.bezierCurveTo(7,-19,7,-6,-14,10);
    g.lineTo(-24,17);g.closePath();g.fill();
  }else{
    g.fillStyle='#c93241';g.beginPath();g.moveTo(44,-24);g.bezierCurveTo(24,-27,24,-38,7,-37);
    g.bezierCurveTo(-19,-36,-41,-16,-41,4);g.bezierCurveTo(-41,30,-5,42,23,28);
    g.bezierCurveTo(2,28,-16,22,-16,7);g.bezierCurveTo(-16,-11,3,-22,21,-22);g.closePath();g.fill();
    g.beginPath();g.moveTo(34,-5);g.bezierCurveTo(17,-10,1,-5,-1,8);g.bezierCurveTo(-2,18,12,24,26,20);
    g.bezierCurveTo(14,17,11,12,14,6);g.bezierCurveTo(17,1,24,-1,34,-5);g.closePath();g.fill();
    g.beginPath();g.ellipse(29,-19,7,2.5,-.26,0,tau);g.fill();
  }
  g.restore();
}

function canvasTexture(T,width,height,draw,source){
  const canvas=source?.data??document.createElement('canvas');
  if(!source){canvas.width=width;canvas.height=height;draw(canvas.getContext('2d'),width,height);}
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  // Preserve the texture's own UUID, sampler and disposal, without marking a
  // previously completed, immutable Source dirty.
  if(source)tex.source=source;
  return tex;
}

function fuselagePaint(T,airline){
  return canvasTexture(T,1536,512,(g,w,h)=>{
    const z=m=>(m-tail)/(nose-tail)*w;
    const paint=g.createLinearGradient(0,0,0,h);
    for(const [t,color] of [[0,'#f0f1ee'],[.18,'#f2f2ef'],[.27,'#e8eae9'],[.37,'#c7cdd0'],[.5,'#bcc5c9'],
      [.63,'#cbd0d0'],[.73,'#e8eae9'],[.82,'#f3f3ee'],[1,'#f0f1ee']])paint.addColorStop(t,color);
    g.fillStyle=paint;g.fillRect(0,0,w,h);
    g.strokeStyle='rgba(77,91,102,.14)';g.lineWidth=.74;
    for(let at=-16;at<17;at+=2.8){g.beginPath();g.moveTo(z(at),0);g.lineTo(z(at),h);g.stroke();}
    for(const row of [.09,.29,.39,.61,.71,.91]){
      g.beginPath();g.moveTo(z(-14),row*h);g.lineTo(z(14.3),row*h);g.stroke();
    }
    for(let i=0;i<810;i++){
      const y=(.28+.44*random(i+71))*h;
      g.fillStyle=i%3?'#69747f13':'#fff9e92b';
      g.fillRect(random(i*29)*w,y,1+random(i+42)*11,Math.max(.6,random(i+108)*1.7));
    }
    for(const side of [-1,1]){
      g.save();g.translate(0,h*(side>0?.25:.75));g.scale(1,side);
      if(airline.id!=='eastern'){
        g.fillStyle=airline.stripe;g.beginPath();g.moveTo(z(-16.8),25);g.lineTo(z(9.64),25);
        g.quadraticCurveTo(z(15.98),24,z(18.6),11);g.quadraticCurveTo(z(15.8),26,z(10.21),31);
        g.lineTo(z(-16.8),31);g.fill();
        g.fillStyle=airline.id==='southern'?'#c79f55':'#6087a5';g.fillRect(z(-16.1),34,z(15.5)-z(-16.1),1.7);
      }else{
        g.fillStyle='#3c5990';g.beginPath();
        g.moveTo(z(-16.2),40);g.bezierCurveTo(z(-12.2),39,z(-8.9),48,z(-5.8),57);
        g.lineTo(z(-14.8),58);g.closePath();g.fill();
      }
      g.fillStyle='#bbc2c3';g.fillRect(z(-7.7),39,z(-3.58)-z(-7.7),12);
      g.fillRect(z(8.6),37,z(10.7)-z(8.6),11);
      g.strokeStyle='#7c8b91';g.lineWidth=.85;
      for(const at of [13.38,1.35,-.02,-13.06]){
        const large=Math.abs(at)>9;
        g.beginPath();g.roundRect(z(at)-11,large?-35:-20,large?24:19,large?69:49,4);g.stroke();
        g.fillStyle='#a7b0b5';g.fillRect(z(at)-6,large?4:2,8,2);
        g.fillStyle='#203543';g.beginPath();g.roundRect(z(at)-4,-12,8,12,2.5);g.fill();
      }
      const count=airline.model?.endsWith('F')?0:Math.round(43*(airline.scale?.[2]??1));
      if(!count){
        g.strokeStyle='#697276';g.lineWidth=1.7;g.beginPath();g.roundRect(z(8),-44,146,81,6);g.stroke();
        g.fillStyle='#c39819';for(let u=0;u<15;u++)g.fillRect(z(8)+10*u,30,5,4);
      }
      for(let i=0;i<count;i++){
        const at=12.12-i*24/count;
        if([1.35,-.02,-13.06].some(door=>Math.abs(at-door)<.32))continue;
        const center=z(at);g.save();g.translate(center,0);g.scale(43/count,1);g.translate(-center,0);
        g.fillStyle='#a8afb1';g.beginPath();g.roundRect(center-6.5,-12.4,13,17.4,5.0);g.fill();
        const glass=g.createLinearGradient(0,-12,0,5);glass.addColorStop(0,'#425865');glass.addColorStop(.65,'#212e35');glass.addColorStop(1,'#31434b');
        g.fillStyle=glass;g.beginPath();g.roundRect(center-5.4,-11,10.8,14.6,4.0);g.fill();
        if(i%4===1){g.fillStyle='#a3bab3';g.fillRect(center-3.2,-9,2.2,7.4);}
        if(random(i+13)>.76){g.fillStyle='#b4c4cb';g.fillRect(center-4.2,-10,8.4,6);}
        g.restore();
      }
      g.strokeStyle='#775c54';g.lineWidth=1.1;g.beginPath();g.moveTo(z(17.1),-52);g.lineTo(z(17.1),58);g.stroke();
      g.translate(z(airline.remote?3.17:8.55),-27);g.scale(-side,1);
      g.fillStyle=airline.ink;g.textAlign='center';g.font='700 25px "Noto Sans CJK SC",sans-serif';
      g.fillText(airline.name,0,-4,306);g.font='bold 12px sans-serif';g.fillText(airline.english,0,12,305);
      g.restore();
      g.save();g.translate(z(-10.4),h*(side>0?.25:.75));g.scale(-side,side);
      g.font='bold 15px monospace';g.fillStyle='#3f5261';g.fillText(airline.reg??('HFE  '+airline.gate),-28,-22);g.restore();
    }
  });
}

function finPaint(T,airline,source){
  return canvasTexture(T,256,256,(g,w,h)=>{
    g.fillStyle=airline.fin;g.fillRect(0,0,w,h);
    const shade=g.createLinearGradient(0,0,w,h);shade.addColorStop(0,'#ffffff12');shade.addColorStop(1,'#202b422b');
    g.fillStyle=shade;g.fillRect(0,0,w,h);
    airlineEmblem(g,airline,w*.395,h*.46,w*.625);
    g.strokeStyle='#29394a40';g.beginPath();g.moveTo(w*.21,0);g.lineTo(w*.236,h);g.stroke();
  },source);
}

function indexed(T,vertices,index,uv){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(index);
  if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();return geo;
}
function mesh(T,root,geo,mat,name,cast=true){
  const o=new T.Mesh(geo,mat);o.name=name;o.castShadow=cast;o.receiveShadow=true;root.add(o);return o;
}
function revolve(T,rings,around,center=0){
  const pos=[],uv=[],index=[],stride=around+1;
  for(const [i,[z,y,rx,ry]] of rings.entries())for(let j=0;j<=around;j++){
    const a=j*tau/around;
    pos.push(center+rx*Math.sin(a),y+ry*Math.cos(a),z);
    uv.push((z-tail)/(nose-tail),1-j/around);
    if(i&&j){
      const b=i*stride+j;index.push(b-stride-1,b-1,b-stride,b-1,b,b-stride);
    }
  }
  return indexed(T,pos,index,uv);
}

function wingGeometry(T,rows,sides=[-1,1]){
  const pos=[],tri=[],uv=[],chord=[0,.07,.21,.43,.67,.86,1],profile=[0,.62,1,.81,.44,.16,0];
  for(const side of sides)for(const skin of [1,-1]){
    const start=pos.length/3;
    for(const [i,[x,y,lead,back,thick]] of rows.entries())for(let j=0;j<chord.length;j++){
      uv.push(x/rows.at(-1)[0],1-chord[j]);
      pos.push(x*side,y+skin*thick*profile[j]*(skin<0?.39:1),blend(lead,back,chord[j]));
      if(i&&j){
        const q=start+i*chord.length+j,k=q-chord.length;
        if(side*skin<0)tri.push(k-1,k,q-1,k,q,q-1);
        else tri.push(k-1,q-1,k,k,q-1,q);
      }
    }
  }
  return indexed(T,pos,tri,uv);
}
function wingFinish(T){
  return canvasTexture(T,768,256,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,0,h);
    for(const [f,c] of [[0,'#8397a6'],[.06,'#eff1f0'],[.16,'#c8d1d6'],[.65,'#d1d8db'],[1,'#a4b2b8']])grad.addColorStop(f,c);
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    g.fillStyle='#909ca457';g.fillRect(86,60,570,74);
    g.strokeStyle='#4356668a';g.lineWidth=1.8;
    for(const y of [26,53,143,165,204,244]){g.beginPath();g.moveTo(26,y);g.lineTo(w-7,y);g.stroke();}
    for(let i=0;i<14;i++){
      const x=i*53+36;
      g.fillStyle='#40556787';g.fillRect(x,0,1.16,h);
      g.fillStyle='#eff7fbd1';g.fillRect(x+1.2,0,1.33,h);
      for(let j=11;j<h;j+=9)g.fillRect(x-3,j,1.6,1.6);
      if(i%3===1){g.strokeRect(x+4,169,48,30);g.fillStyle='#374547';g.font='bold 7px monospace';g.fillText('NO STEP',x+10,187);}
    }
    g.strokeStyle='#3949558c';g.strokeRect(103,62,392,76);
  });
}
function stabilizer(T){
  const points=[
    [5.45,-7.95,-18.12,.33],[6.35,-10.34,-18.08,.28],[8.76,-13.32,-17.98,.21],
    [11.66,-15.95,-17.67,.08],[11.76,-16.20,-17.46,.038],
  ];
  const verts=[],uv=[],tri=[];
  for(const sign of [-1,1]){
    const start=verts.length/3;
    for(const [i,[y,front,rear,t]] of points.entries()){
      const edge=[[.006,front],[t,blend(front,rear,.28)],[t*.55,blend(front,rear,.75)],[.006,rear]];
      for(const [j,[x,z]] of edge.entries()){
        verts.push(sign*x,y,z);uv.push((z+19.2)/11.4,(y-4.60)/7.22);
        if(i&&j){
          const b=start+i*4+j;
          if(sign>0)tri.push(b-5,b-4,b-1,b-4,b,b-1);
          else tri.push(b-5,b-1,b-4,b-4,b-1,b);
        }
      }
    }
  }
  return indexed(T,verts,tri,uv);
}
const intakeZ=3.72,engineY=2.01,engineX=5.64;
function engineMeshes(T){
  const nacelle=[
    [-1.74,engineY,.56,.56],[-1.46,engineY,.69,.70],[-.92,engineY,.80,.79],[.86,engineY,.98,.97],
    [2.72,engineY,1.10,1.06],[3.34,engineY,1.085,1.02],[3.57,engineY,1.02,.966],
  ];
  const lip=[nacelle.at(-1),[intakeZ,engineY,.95,.92],[intakeZ+.031,engineY,.886,.866],[3.61,engineY,.835,.81]];
  const duct=[lip.at(-1),[3.38,engineY,.795,.77],[2.93,engineY,.783,.76]];
  const fans=[],blade=[],tri=[];
  for(const sign of [-1,1]){
    const pos=(r,a,z)=>[sign*engineX+r*Math.cos(a),engineY+r*Math.sin(a),z];
    for(let i=0;i<26;i++){
      const angle=i*tau/26,first=blade.length/3;
      blade.push(...pos(.179,angle-.07,3.14),...pos(.76,angle+.17,3.00),...pos(.77,angle+.32,2.92),
        ...pos(.42,angle+.09,3.015),...pos(.16,angle+.042,3.06));
      for(let j=1;j<4;j++)tri.push(first,first+j,first+j+1);
    }
    const pad=new T.CylinderGeometry(.784,.784,.055,32).rotateX(Math.PI/2).translate(sign*engineX,engineY,2.92);
    const cone=revolve(T,[[2.945,engineY,.235,.235],[3.11,engineY,.198,.198],[3.27,engineY,.126,.126],[3.34,engineY,0,0]],24,sign*engineX);
    fans.push({nacelle:revolve(T,nacelle,40,sign*engineX),lip:revolve(T,lip,40,sign*engineX),duct:revolve(T,duct,40,sign*engineX),pad,cone});
  }
  return {fans,rotor:indexed(T,blade,tri)};
}

function glassGeometry(T){
  const panels=[];
  const surface=(z,side,a,offset=.018)=>{
    let i=1;while(hull[i][0]<z)i++;
    const [l,y,rx,ry]=hull[i-1],[r,Y,RX,RY]=hull[i],t=(z-l)/(r-l);
    return [side*(blend(rx,RX,t)+offset)*Math.sin(a),blend(y,Y,t)+(blend(ry,RY,t)+offset)*Math.cos(a),z];
  };
  for(const side of [-1,1]){
    for(const angles of [
      [[16.65,.033],[16.38,.66],[16.04,.58],[16.30,.030]],
      [[16.34,.73],[15.58,1.00],[15.41,.84],[16.01,.64]],
      [[15.49,1.03],[14.67,1.16],[14.42,.93],[15.34,.87]],
    ]){
      const verts=[],index=[];
      for(let r=0;r<=4;r++)for(let c=0;c<=8;c++){
        const t=r/4,s=c/8;
        const coord=k=>blend(blend(angles[0][k],angles[1][k],s),blend(angles[3][k],angles[2][k],s),t);
        verts.push(...surface(coord(0),side,coord(1)));
        if(r&&c){const b=r*9+c;index.push(b-10,b-9,b-1,b-9,b,b-1);}
      }
      panels.push(indexed(T,verts,index));
    }
  }
  return panels;
}

// Only the four existing cross-registration tail designs have proved equal
// complete pixels. Body paint (registration/window/model) is never coalesced.
const fixedFinKeys=new Set([
  JSON.stringify(['southern',null,'#2178b5']),JSON.stringify(['eastern',null,'#e8e9e6']),
  JSON.stringify(['airchina',null,'#e9eae6']),JSON.stringify(['3U','arc','#c52c34']),
]);
const library=new WeakMap();
function geometryLibrary(T){
  if(!library.has(T)){
    library.set(T,{
      hull:revolve(T,hull,56),wing:wingGeometry(T,sections),tailplane:wingGeometry(T,tailplane),fin:stabilizer(T),
      cockpit:glassGeometry(T),engines:engineMeshes(T),paint:new Map(),finSources:new Map(),
      tire:new T.TorusGeometry(.445,.142,9,26).rotateY(Math.PI/2),
      noseTire:new T.TorusGeometry(.253,.106,9,20).rotateY(Math.PI/2),
      hub:new T.CylinderGeometry(.275,.275,.33,22).rotateZ(Math.PI/2),
      noseHub:new T.CylinderGeometry(.156,.156,.25,18).rotateZ(Math.PI/2),
    });
  }
  return library.get(T);
}

export function airliner(T,materials,root,airline=airlines[0],parked=true){
  const k=landmarkKit(T,materials,root,()=>0),shared=geometryLibrary(T);
  const make=(color,roughness,metalness=0,map)=>new T.MeshStandardMaterial({color,roughness,metalness,map:map??null,side:T.DoubleSide});
  if(!shared.metal){
    shared.alloy=make(0xffffff,.365,.22,wingFinish(T));
    shared.metal=make(0xa8afb5,.27,.42);shared.carbon=make(0x30373b,.78,.05);
    shared.rubber=make(0x323336,.84);shared.duct=make(0x39414a,.52,.22);
    shared.blades=make(0x737f89,.37,.51);
    shared.window=transportGlass(make(0x263b4a,.19,.30));
  }
  const paintKey=airline.reg??airline.id;
  let paint=shared.paint.get(paintKey);
  if(!paint){
    const finKey=typeof airline.id==='string'&&typeof airline.fin==='string'&&(airline.motif==null||typeof airline.motif==='string')?
      JSON.stringify([airline.id,airline.motif??null,airline.fin]):null;
    const reusable=fixedFinKeys.has(finKey),source=reusable?shared.finSources.get(finKey):undefined;
    paint={
      body:make(0xffffff,.43,.09,fuselagePaint(T,airline)),
      fin:make(0xffffff,.47,.07,finPaint(T,airline,source)),
      casing:make(airline.id==='southern'?0xe0e8ed:0xecece7,.39,.13),
    };
    shared.paint.set(paintKey,paint);
    if(reusable&&!source)shared.finSources.set(finKey,paint.fin.map.source);
  }
  root.userData.airline=airline.code;
  if(airline.model){
    const type=airline.model;
    root.name=airline.short+' · '+type+'  '+airline.reg;
    if(type.startsWith('737')){
      for(const a of [-1,1])k.rod(16.98*a,4.56,-5,17.56*a,3.42,-6.39,.19,airline.stripe);
    }else if(type.startsWith('787')){
      for(const a of [-1,1])k.rod(16.15*a,4.62,-4.98,18.46*a,5.08,-8.28,.36,'#edece4');
    }
  }
  mesh(T,root,shared.hull,paint.body,'有机身窗、舱门和涂装的客机');
  for(const glass of shared.cockpit)mesh(T,root,glass,shared.window,'驾驶舱弧面风挡',false);
  mesh(T,root,shared.wing,shared.alloy,'曲面机翼及翼根');
  mesh(T,root,shared.tailplane,shared.alloy,'水平安定面');
  mesh(T,root,shared.fin,paint.fin,airline.short+' · 垂尾涂装');
  for(const {nacelle,lip,duct,pad,cone} of shared.engines.fans){
    mesh(T,root,nacelle,paint.casing,'涡扇发动机短舱');
    mesh(T,root,lip,shared.metal,'抛光进气唇口');
    mesh(T,root,duct,shared.duct,'进气道',false);
    mesh(T,root,pad,shared.carbon,'风扇盘底板',false);
    mesh(T,root,cone,shared.metal,'发动机整流锥');
  }
  mesh(T,root,shared.engines.rotor,shared.blades,'52 片曲面风扇叶片',false);
  const white='#e4e7e3',silver='#bdc4c9';
  const undercarriage=new T.Group();undercarriage.name='起落架';root.add(undercarriage);
  const gear=landmarkKit(T,materials,undercarriage,()=>0);
  root.userData.gear=undercarriage;

  function wheel(x,y,z,noseGear=false){
    mesh(T,undercarriage,noseGear?shared.noseTire:shared.tire,shared.rubber,'轮胎').position.set(x,y,z);
    mesh(T,undercarriage,noseGear?shared.noseHub:shared.hub,shared.metal,'轮毂').position.set(x,y,z);
  }
  for(const side of [-1,1]){
    // Wing fence, fairings and the separation between flap and fixed wing.
    if(airline.model&&/^(787|A33|A35)/.test(airline.model)){
      for(const axle of [-2.22,-3.26])wheel(side*2.94,.45,axle);
      gear.box(side*2.94,.94,-2.5,.23,.21,2.8,silver);
    }
    const wingTip=[side*16.74,4.71,-4.31,side*17.02,5.69,-5.96,side*17.08,5.62,-6.65,side*16.86,4.34,-6.31];
    shared.wingTips??={};
    mesh(T,root,shared.wingTips[side]??=indexed(T,wingTip,[0,1,2,0,2,3]),paint.casing,'翼尖小翼');
    k.ball(side*17.015,4.78,-4.12,.193,.15,.26,side>0?'#62bdb4':'#be4959');
    for(const [x,y,z] of [[4.5,3.28,-4.40],[7.7,3.51,-4.63],[11.1,3.80,-5.13]]){
      k.ball(side*x,y-.43,z,.38,.43,2.55,white);
      k.rod(side*x,3.24+(x-4.6)*.11,z,side*(x+1.42),3.27+(x-4.6)*.11,z-.16,.025,'#798591');
    }
    k.box(side*engineX,3.00,1.64,.38,1.21,2.37,'#cbd0d2',0,.15);
    k.ball(side*engineX,3.37,.46,.46,.37,2.12,white);
    const x=side*3.63;
    gear.rod(side*2.71,3.67,-2.9,x,.589,-2.79,.284,'#7b858b');
    gear.rod(side*3.13,2.48,-2.83,x,.79,-2.77,.183,silver);
    gear.rod(side*2.17,3.15,-1.96,x,1.67,-2.81,.134,silver);
    gear.rod(side*2.92,.589,-2.79,side*4.29,.589,-2.79,.175,'#737c85');
    gear.box(side*3.92,2.13,-2.88,.106,1.33,1.20,white,0,.10,side*.14);
    for(const u of [3.32,3.99])wheel(side*u,.587,-2.79);
    if(parked)for(const v of [-.76,.76]){
      gear.box(side*3.99,.10,-2.79+v,.40,.19,.28,'#c28a47');
      gear.box(side*.23,.085,13.42+v*.66,.27,.133,.25,'#c28a47');
    }
    wheel(side*.245,.359,13.42,true);
    gear.rod(side*.42,2.25,13.8,side*.20,.59,13.42,.115,silver);
    gear.box(side*.43,1.58,13.47,.063,1.05,.83,white,0,-.28,side*.16);
    gear.box(side*.154,2.96,15.48,.068,.085,.49,white);
  }
  gear.rod(0,2.32,13.65,0,.38,13.42,.161,'#7c888a');
  gear.rod(-.43,.36,13.42,.43,.36,13.42,.102,silver);
  k.ball(0,6.19,-2.64,.24,.12,.35,'#b74143');
  k.box(0,6.31,4.14,.126,.26,.41,white);
  k.box(0,6.27,-8.17,.107,.18,.36,white);
  k.finish();gear.finish();
  return root;
}
