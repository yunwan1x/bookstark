import {actor,seatActor,visitAt,walk} from '../gameplay/daily-life.js';
import {interiorFinish,interiorContact} from '../buildings/interior-finishes.js';
import {printBoard} from './landmark-kit.js';
import {inRect,venueMap,venueScene,venueWalker} from './venues/venue-walk.js';

const pi=Math.PI;
const applianceBounds=[-17,-26,17,35],artBounds=[-12.6,-24,12.6,29];
const housePlatforms=[[-15.99,2.57,-6.41,14.83],[6.36,2.57,15.94,14.83]];
const blue='#2d526a',copper='#944d39',paper='#efeddf',steel='#626e6d';
const stageHeight=z=>.14*Math.min(4,Math.max(0,Math.ceil((23-z)/.34)));
const titles=['晚间天气','厂区纪事'];

function exhibitLabel(v,k,x,y,z,title,text,tag,color,yaw=0,w=2.15){
  const draw=printBoard({tag,title,sub:text,color});
  k.box(x,y-.10,z,w+.06,.58,.12,color,yaw);
  k.face(x+Math.sin(yaw)*.068,y-.10,z+Math.cos(yaw)*.068,w,.51,draw,yaw,false,512);
  v.root.children.at(-1).name=title+' · 展签';
}

function contact(v,x,z,w,d,y=.006){
  const shade=v.mesh(v.root,v.materials.panel,interiorContact(v.T),'陈列物接触阴影');
  shade.position.set(x,y,z);shade.rotation.x=-pi/2;shade.scale.set(w,d,1);
}

function curve(v,span,rise,spring,z0,z1,material,name){
  const positions=[],indices=[],uv=[],segments=40;
  for(let i=0;i<=segments;i++){
    const a=pi*i/segments,x=-span*Math.cos(a),y=spring+rise*Math.sin(a);
    positions.push(x,y,z0,x,y,z1);uv.push(i/segments,0,i/segments,1);
    if(i<segments){const j=i*2;indices.push(j,j+2,j+1,j+2,j+3,j+1);}
  }
  return v.mesh(v.root,v.geometry(positions,indices,uv),material,name);
}

function galleryShell(v,k){
  const [left,near,right,far]=artBounds,rise=10.95,spring=2.14;
  const plaster=interiorFinish(v.T,'whitewashedBrick',0xf9f7ed);
  const concrete=interiorFinish(v.T,'concrete'),paving=interiorFinish(v.T,'terrazzo');
  const ribs=interiorFinish(v.T,'limePlaster');
  const window=v.material({color:'#bcced1',toneMapped:false},true),light=v.material({color:'#fff9df',toneMapped:false},true);
  const frame='#526b6a',zMid=(near+far)/2,depth=far-near;
  k.finishBox(paving,0,-.10,zMid,right-left,.20,depth,'#dedcd0');
  curve(v,right,rise,spring,near,far,plaster,'白砖大穹顶');
  for(const z of [near+.04,far-.04]){
    const pos=[],idx=[],uv=[];
    for(let i=0;i<=32;i++){
      const a=i*pi/32,x=-right*Math.cos(a),y=spring+rise*Math.sin(a);
      pos.push(x,0,z,x,y,z);uv.push(i/32,0,i/32,1);
      if(i<32){const j=i*2;idx.push(...(z<0?[j,j+2,j+1,j+1,j+2,j+3]:[j,j+1,j+2,j+1,j+3,j+2]));}
    }
    v.mesh(v.root,v.geometry(pos,idx,uv),plaster,'大穹顶 · 砖砌端墙');
  }
  for(const side of [-1,1]){
    const x=side*right;
    k.finishBox(plaster,x,1.13,zMid,.23,2.27,depth+.15,'#e0ded4');
    k.finishBox(concrete,x-side*.16,.17,zMid,.13,.34,depth,'#aeaca3');
    for(let row=0;row<8;row++){
      const z=near+3.57+row*6.46;
      k.finishBox(window,x-side*.32,1.97,z,.088,2.59,2.48,'#c7dddd');
      k.finishBox(concrete,x-side*.48,.59,z,.45,.12,2.65,'#cdcbbf');
      for(const offset of [-1.27,-.425,.425,1.27])k.box(x-side*.39,1.97,z+offset,.103,2.73,.072,frame);
      for(const y of [.622,1.54,2.42,3.32])k.box(x-side*.39,y,z,.11,.061,2.59,frame);
      k.rod(x-side*.47,2.43,z+.415,x-side*.47,2.86,z+.415,.038,'#a9aa9b');
    }
  }
  for(let rib=0;rib<9;rib++){
    const z=near+.67+6.45*rib,span=right-.17,riseInner=rise-.31;
    for(let i=0;i<40;i++){
      const a=pi*i/40,b=pi*(i+1)/40,x=-span*Math.cos(a),X=-span*Math.cos(b);
      const y=spring+riseInner*Math.sin(a),Y=spring+riseInner*Math.sin(b);
      k.finishBox(ribs,(x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y)+.028,.27+.40*Math.abs(Math.cos((a+b)/2))**3,
        .49,'#efede3',0,0,Math.atan2(Y-y,X-x));
    }
    for(const side of [-1,1])k.finishBox(ribs,side*(right-.36),1.1,z,.49,2.2,.54,'#efede3');
    k.rod(0,spring+rise-.4,z,0,8.90,z,.049,'#6a7878');
    k.cyl(0,8.78,z,.60,.25,.60,'#75847d');
    k.part(v.materials.round,light,0,8.63,z,.53,.052,.53,paper);
  }
  // A softly projected window pattern gives the high side windows a visible light footprint.
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=88;
  const g=canvas.getContext('2d'),gradient=g.createRadialGradient(64,42,10,64,42,62);
  gradient.addColorStop(0,'rgba(255,247,216,.91)');gradient.addColorStop(1,'rgba(255,247,216,0)');
  g.fillStyle=gradient;g.fillRect(0,0,128,88);g.globalCompositeOperation='destination-out';
  for(const x of [26,65,104])g.fillRect(x,0,3,88);
  g.fillRect(0,42,128,4);
  const wash=v.material({map:v.texture(canvas),transparent:true,opacity:.35,depthWrite:false,blending:v.T.AdditiveBlending},true);
  for(let i=0;i<8;i++){
    const spot=v.mesh(v.root,v.materials.panel,wash,'窗格日光');spot.rotation.set(-pi/2,0,-.18);
    spot.position.set(-8.87,.008,near+4.36+i*6.46);spot.scale.set(5.1,3.8,1);
  }
}

function pigmentArt(variant){
  return (g,w,h)=>{
    g.fillStyle=variant%2?'#283e4b':'#ddd4b7';g.fillRect(0,0,w,h);
    const colors=['#a7533c','#d2984d','#799692','#4b6f76','#e0c388','#ded1b2'];
    for(let i=0;i<19;i++){
      const x=w*((i*13%31)/29),y=h*((i*9%23)/22),size=w*(.05+.015*(i%5));
      g.fillStyle=colors[(i+variant)%colors.length];g.globalAlpha=.31+.081*(i%7);
      g.beginPath();g.ellipse(x,y,size,size*(.55+.14*(i%6)),i*.79,0,2*pi);g.fill();
    }
    g.globalAlpha=.40;g.strokeStyle=variant%2?'#e7dec4':'#715b46';g.lineWidth=Math.max(2,w*.006);
    for(let j=0;j<19;j++){
      g.beginPath();g.moveTo(0,h*j/18);g.bezierCurveTo(w*.25,h*(.98-j/23),w*.76,h*(j/21),w,h*(.28+j/22));g.stroke();
    }
    g.globalAlpha=1;
  };
}

function gallery(v,k,stop,seat){
  galleryShell(v,k);
  const stone=interiorFinish(v.T,'concrete'),metal=interiorFinish(v.T,'powderCoat');
  k.finishBox(metal,0,2.77,28.54,5.18,.24,.37,steel);
  k.box(0,3.05,28.37,3.25,.30,.08,'#3b5d54');
  exhibitLabel(v,k,0,3.09,28.30,'出口','返回厂房间步道','合柴1972','#3e6057',pi,3.11);
  const panelYaw=-.29;
  for(const x of [8.02,10.31])k.finishBox(metal,x,.82,22.61,.079,1.64,.114,steel,panelYaw);
  exhibitLabel(v,k,9.19,1.77,22.61,'厂房新生','穹顶 · 装置 · 版画','合肥当代美术馆',blue,panelYaw,2.86);
  k.finishBox(stone,-7.80,.50,23.51,3.56,1,.90,'#c7c5ba');
  k.solid(-7.8,23.51,1.82,.47);contact(v,-7.8,23.51,3.95,1.2);
  exhibitLabel(v,k,-7.80,1.63,24.0,'参观导览','沿两侧通道看展','服务台','#3f6262');
  stop(-7.7,25.01,1.70,'查看参观导览','穹顶下是光影装置，两侧是版画和工业构件。沿中间通道可回到出口。');

  // Original suspended installation, set clear of both circulation aisles.
  k.finishBox(stone,0,.18,3.45,6.76,.36,7.21,'#626c67');
  k.solid(0,3.45,3.42,3.62);contact(v,0,3.45,7.5,7.85);
  const sculpture=new v.T.Group();sculpture.name='层影 · 悬挂钢板装置';v.root.add(sculpture);
  const plates=v.kit(sculpture);
  for(let i=0;i<13;i++){
    const x=(i-6)*.43,z=3.4+Math.sin(i*.69)*1.16,y=3.65+.19*Math.cos(i*.8),angle=(i-6)*.096;
    plates.finishBox(metal,x,y,z,.083,2.75,3.88,i%3===0?'#b76243':i%3===1?'#647b78':'#d9c695',angle,0,.16*Math.sin(i*.9));
    plates.rod(x-.14,y+1.36,z-.54,x-.14,9.21,z-.54,.018,'#606c67');
    plates.rod(x+.14,y+1.36,z+.55,x+.14,9.21,z+.55,.018,'#606c67');
  }
  for(const x of [-.77,.77])k.finishBox(metal,x,.58,7.03,.076,1.16,.10,steel);
  exhibitLabel(v,k,0,1.30,7.03,'层影','金属板与天光','光影装置',blue,0,2.71);
  stop(0,8.12,1.60,'阅读《层影》展签','薄钢板悬在厂房天光下。绕到一侧，板面会从一片色块变成间隔分明的线条。');

  for(const side of [-1,1])for(let j=0;j<3;j++){
    const x=side*8.46,z=-5.8-j*6.14,yaw=-side*pi/2;
    k.finishBox(metal,x,1.70,z,.22,3.40,4.80,'#d9d5c8');k.solid(x,z,.19,2.40);
    k.finishBox(stone,x,.064,z,.93,.13,4.90,'#9a988d');
    for(const sep of [-1,1]){
      k.box(x-side*.131,1.92,z+sep*1.13,.069,2.22,1.91,'#506064');
      k.face(x-side*.173,1.93,z+sep*1.13,1.73,2.02,pigmentArt(j+(side+1)*2+(sep+1)),yaw,false,288);
    }
    exhibitLabel(v,k,x-side*.14,.60,z,'巷影','街巷与厂房的色彩','城市版画','#4b6256',yaw,1.31);
  }
  stop(-6.77,-11.85,1.62,'阅读《巷影》展签','以砖红、灰蓝和青绿重画厂房。画中的空隙来自街巷、窗格与旧机床的轮廓。');
  k.finishBox(stone,0,.56,-18.5,5.6,1.12,3.6,'#b3a997');k.solid(0,-18.5,2.83,1.83);contact(v,0,-18.5,6.3,4.25);
  for(let j=0;j<3;j++){
    const x=(j-1)*1.56;
    k.cyl(x,1.84,-18.54,1.11,.44,1.11,'#6a5e4d',0,pi/2);
    k.cyl(x,1.84,-18.26,.60,.04,.60,'#212e31',0,pi/2);
    for(let i=0;i<16;i++){
      const a=2*pi*i/16;
      k.box(x+.60*Math.sin(a),1.84+.60*Math.cos(a),-18.54,.16,.18,.43,'#594d3d',0,0,-a);
    }
  }
  exhibitLabel(v,k,0,1,-16.65,'留在厂房的齿轮','旧构件与铸造痕迹','工业记忆',copper);
  stop(0,-15.25,1.52,'查看厂房构件','旧构件通过齿轮咬合传递转动。参观时可以留意表面的铸造纹路和磨损。');
  for(const x of [-7.24,7.24]){
    k.bench(x,10.2,2.79,pi);contact(v,x,10.2,3.0,.81);
    seat(x,10.2,.60,pi,x,8.52);
  }
  return () => {};
}

function makeScreen(v,k,x,y,z,small=false){
  const w=small?.62:1.06,h=w*.74;
  const timber=interiorFinish(v.T,'wood'),sn=1.12;
  k.finishBox(timber,x+.07,y,z,w+.38,h+.18,.57,'#8d6046');
  k.box(x+.06,y,z+.292,w+.31,h+.096,.061,'#3e423e');
  for(const yy of [-h*.48,h*.48])k.box(x,y+yy,z+.333,w+.05,.069,.035,'#4c524c');
  for(const s of [-1,1])k.box(x+s*(w*.50+.015),y,z+.325,.062,h,.047,'#4b514b');
  for(const yy of [-.10,.143]){
    k.cyl(x+w*.50+.145,y+yy,z+.343,.108,.062,.108,'#9c9d8f',0,pi/2);
    k.cyl(x+w*.50+.145,y+yy,z+.379,.057,.015,.057,'#514f46',0,pi/2);
  }
  for(let i=0;i<5;i++)k.box(x+w*.50+.151,y-.23+i*.039,z+.316,.124,.010,.012,'#282f2d');
  k.rod(x-.17,y+h*.66,z+.042,x-.52,y+h*sn,z+.024,.021,'#a7a49a');
  k.rod(x-.15,y+h*.66,z+.042,x+.23,y+h*sn+.13,z+.036,.021,'#a7a49a');
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=192;
  const texture=v.texture(canvas),g=canvas.getContext('2d');
  const screen=v.mesh(v.root,v.materials.panel,v.material({map:texture,toneMapped:false},true),'显像管电视 · 可切换画面');
  screen.position.set(x,y,z+.325);screen.scale.set(w,h,1);
  let previous=-1;
  function draw(channel,time){
    const clock=Math.floor(time*7),key=channel?clock*3+channel:0;
    if(key===previous)return;
    previous=key;g.fillStyle=channel===0?'#374043':'#7e928a';g.fillRect(0,0,256,192);
    if(channel){
      g.fillStyle='#aebdaf';g.fillRect(8,10,240,171);g.fillStyle='#566760';
      for(let i=0;i<9;i++){
        const a=10+i*26,b=channel===1?87+i%3*14:77+i%4*15;
        g.fillRect(a,b,22,140-b);
        for(let y=b+9;y<135;y+=9)g.fillRect(a+2,y,18,3);
      }
      g.fillStyle='#40534a';g.fillRect(8,141,240,38);g.fillStyle='#e0e5cf';
      g.font='bold 19px sans-serif';g.fillText(titles[channel-1],17,166);
      g.font='13px monospace';g.fillText(String(clock%90).padStart(2,'0'),214,28);
      const band=22+clock*17%140;g.fillStyle='rgba(255,255,234,.27)';g.fillRect(8,band,240,8);
      g.fillStyle='rgba(27,42,36,.18)';for(let y=0;y<192;y+=4)g.fillRect(0,y,256,1);
    }
    const glow=g.createRadialGradient(122,68,21,128,92,145);
    glow.addColorStop(0,'rgba(158,180,166,.12)');glow.addColorStop(1,'rgba(6,15,17,.74)');
    g.fillStyle=glow;g.fillRect(0,0,256,192);texture.needsUpdate=true;
  }
  return draw;
}

function appliances(v,k,stop){
  const [left,near,right,far]=applianceBounds,raised=.56;
  const stone=interiorFinish(v.T,'concrete'),brick=interiorFinish(v.T,'brick'),tile=interiorFinish(v.T,'terrazzo');
  const metal=interiorFinish(v.T,'powderCoat'),timber=interiorFinish(v.T,'wood'),steelFinish=interiorFinish(v.T,'steel');
  const glow=v.material({color:'#ffd495',toneMapped:false},true),fluoro=v.material({color:'#d9eef5',toneMapped:false},true);
  k.finishBox(tile,0,-.095,29,right-left,.19,12.02,'#aba99c');
  k.finishBox(tile,0,raised-.095,(near+21.64)*.5,right-left,.19,21.64-near,'#b3b3a8');
  for(let i=0;i<4;i++){
    const y=.14*(i+1),z=22.83-i*.34;
    k.finishBox(stone,0,y/2,z,34.02,y,.35,'#8b8270');
    k.finishBox(glow,0,y-.018,z+.176,32.98,.026,.020,'#f2bd81');
  }
  for(const side of [-1,1]){
    k.finishBox(brick,side*17.06,4.73,4.55,.39,9.46,61.15,'#b99583');
    k.finishBox(metal,side*16.79,.35,4.55,.16,.70,61.15,'#666b62');
  }
  for(const z of [near,far])k.finishBox(brick,0,4.86,z,34.4,9.72,.34,'#b79584');
  k.finishBox(metal,0,10.04,4.51,34.4,.26,61.15,'#4d595a');
  for(let i=0;i<9;i++){
    const z=-24.4+i*6.95;
    k.finishBox(metal,0,9.15,z,33.8,.61,.32,'#626b67');
    for(const side of [-1,1]){
      k.finishBox(metal,side*16.72,4.68,z,.42,9.34,.44,'#677169');
      k.rod(side*16.42,7.52,z,side*13.85,8.94,z,.094,'#6d746b');
      k.finishBox(fluoro,side*8.5,8.74,z,7.64,.055,.17,'#e4efe5');
      k.finishBox(fluoro,side*16.82,7.65,z-.92,.082,2.03,1.48,'#cadbd3');
      k.finishBox(metal,side*16.75,7.65,z-.92,.094,.085,1.48,'#66706b');
    }
  }
  for(const s of [-1,1]){
    k.finishBox(metal,s*9.11,2.22,19.84,.56,3.31,.56,'#2a3e46');k.solid(s*9.11,19.84,.28,.28);
    k.finishBox(fluoro,s*9.11,2.15,20.13,.087,2.55,.035,'#afd3e1');
  }
  k.finishBox(metal,0,4.00,19.87,18.83,.68,.65,'#24383f');
  k.face(0,4.03,20.24,16.75,1.17,(g,w,h)=>{
    const gradient=g.createLinearGradient(0,0,w,h);
    gradient.addColorStop(0,'#163254');gradient.addColorStop(.46,'#225786');gradient.addColorStop(1,'#173151');
    g.fillStyle=gradient;g.fillRect(0,0,w,h);
    g.strokeStyle='#70a5c98d';g.lineWidth=1.7;
    for(let j=0;j<11;j++){
      g.beginPath();g.moveTo(0,h*.8+j*2.2);g.bezierCurveTo(w*.13,h*.72+j*2.3,w*.20,h*.05+j*1.6,w*.38,h*.50+j*2.1);g.stroke();
    }
    g.fillStyle='#e5f1eb';g.textBaseline='middle';g.textAlign='center';
    g.font='bold '+Math.round(h*.46)+'px sans-serif';g.fillText('家电智造 · 未来家居',w*.59,h*.46,w*.57);
    g.font=Math.round(h*.15)+'px sans-serif';g.fillStyle='#bfdde8';g.fillText('城市记忆   /   无线电厂   /   情景老街',w*.59,h*.80,w*.50);
    g.strokeStyle='#cfe4e9';g.lineWidth=h*.030;g.beginPath();g.arc(w*.111,h*.50,h*.24,0,2*pi);g.stroke();
    g.font='600 '+Math.round(h*.17)+'px sans-serif';g.fillText('合肥家电故事馆',w*.225,h*.52,w*.13);
    g.fillStyle='#8cc7de';g.fillRect(0,h-3,w,2);
  },0,true,960);
  v.root.children.at(-1).name='蓝光展馆导览';
  for(let i=0;i<3;i++){
    const a=12.6-i*2.45,z=16.3+i*.94;
    k.finishBox(fluoro,0,4.66,z,a,.077,.095,'#d3efff');
    for(const side of [-1,1])k.finishBox(fluoro,side*a*.5,4.66,z-1.8,.086,.077,3.7,'#d3efff');
  }
  k.finishBox(tile,-9.75,.51,29.46,4.35,1.03,1.22,'#626e67');
  k.finishBox(steelFinish,-9.75,1.07,29.46,4.49,.093,1.25,'#c7c9bc');k.solid(-9.75,29.46,2.24,.64);
  k.box(-10.13,1.31,29.41,.47,.39,.11,'#333c3c');
  exhibitLabel(v,k,-9.75,1.92,30.08,'服务台','展览位置与参观动线','合柴1972',blue);
  stop(-9.75,31.13,1.66,'询问参观路线','上完灯带台阶，左手是旧客厅和电器陈列，右手是老街与家电维修铺，沿中间走可看到无线电厂生产线。','guide-desk');
  k.box(0,2.74,34.65,4.0,.30,.095,'#375f58');
  k.face(0,2.73,34.59,3.52,.27,printBoard({tag:'合柴1972',title:'出口',sub:'返回室外步道',color:'#35544b'}),pi,true,320);

  for(const [x,z,label] of [[-11.2,8.7,'家电与生活'],[11.15,8.7,'合肥情景老街']]){
    k.finishBox(brick,x,raised+.16,z,9.58,.32,12.26,'#ab8e7c');
    k.finishBox(timber,x,raised+.323,z,9.40,.031,12.18,'#b38e65');
    k.finishBox(metal,x,raised+2.98,z+6.03,9.4,.40,.19,x<0?'#6c473a':'#7a5440');
    k.face(x,raised+2.94,z+6.132,7.85,.53,printBoard({tag:'合肥家电故事馆',title:label,sub:x<0?'老客厅与电器记忆':'小卖部 · 维修铺',color:x<0?'#644337':'#79523c'}),0,true,512);
  }
  // The old living room is a walk-in exhibit with an opening in the low divider.
  const homeX=-11.18,homeZ=6.57;
  k.finishBox(brick,homeX,raised+1.41,3.03,9.48,2.82,.17,'#d7c9a8');k.solid(homeX,3.03,4.74,.10);
  k.finishBox(timber,-12.8,raised+.67,4.15,3.24,.67,.66,'#a16e49');k.solid(-12.8,4.15,1.62,.35);
  for(const dx of [-1,0,1]){
    k.finishBox(timber,-12.8+dx*1.02,raised+.685,4.50,.97,.55,.055,'#946043');
    k.box(-12.49+dx*1.02,raised+.70,4.54,.12,.021,.031,'#c5af8e');
  }
  const homeBase=raised+.334,cloth=interiorFinish(v.T,'seatWeave');
  const armX=-15.12,chairZ=8.31;
  k.finishBox(timber,armX,homeBase+.24,chairZ,.87,.35,.78,'#846347');
  k.finishBox(cloth,armX,homeBase+.43,chairZ,.77,.13,.68,'#a77969');
  k.finishBox(cloth,armX,homeBase+.77,chairZ+.30,.80,.60,.14,'#966c68',0,-.08);
  for(const side of [-1,1]){
    k.finishBox(timber,armX+side*.43,homeBase+.59,chairZ,.098,.071,.79,'#946b45');
    k.box(armX+side*.39,homeBase+.19,chairZ-.28,.073,.38,.073,'#825b3d');
  }
  k.finishBox(interiorFinish(v.T,'fabric'),armX,homeBase+.88,chairZ+.218,.50,.31,.051,'#d9cab2');
  k.solid(armX,chairZ,.48,.43);contact(v,armX,chairZ,1.07,.94,homeBase+.008);
  const fw=-8.73,zw=3.146;
  k.finishBox(fluoro,fw,raised+1.63,zw,1.71,1.48,.045,'#cbdbd0');
  for(const x of [-.87,0,.87])k.finishBox(timber,fw+x,raised+1.64,zw+.034,.060,1.57,.13,'#7a8371');
  for(const y of [.88,1.63,2.39])k.finishBox(timber,fw,raised+y,zw+.037,1.77,.066,.13,'#7a8371');
  k.rod(fw-1.01,raised+2.45,zw+.18,fw+1.01,raised+2.45,zw+.18,.033,'#a3967f');
  for(const side of [-1,1])for(let i=0;i<10;i++){
    const x=fw+side*(.52+.049*i);
    k.part(v.materials.round,cloth,x,raised+1.82,zw+.19+.034*Math.sin(i*1.4),.058,1.21,.071,i%2?'#d8c1b0':'#cec0a6');
  }
  k.face(-14.92,raised+2.0,3.151,.43,.59,(g,w,h)=>{
    g.fillStyle='#dfd6b9';g.fillRect(0,0,w,h);g.fillStyle='#923e31';g.fillRect(0,0,w,h*.31);
    g.fillStyle='#f8edd4';g.font='bold 31px sans-serif';g.fillText('合肥 · 每日历',w*.089,h*.20,w*.83);
    g.fillStyle='#534d42';g.textAlign='center';g.font='bold 65px serif';g.fillText('12',w*.50,h*.72);
  },0,false,160);
  const drawScreen=makeScreen(v,k,-12.90,raised+1.47,4.22);
  let channel=0;
  stop(-12.9,5.51,1.55,()=>channel?'切换老电视频道':'打开老电视',toast=>{
    channel=(channel+1)%3;
    toast(channel?titles[channel-1]:'老电视已关闭',channel?'再按 F 切换演示。':'按 F 重新打开电视。');
  },'guide-stop');
  for(let i=0;i<3;i++){
    k.finishBox(brick,-8.51,raised+.68,7.03+i*.32,.97,.49,1.17,'#91765c');
    k.finishBox(timber,-8.51,raised+1.06,6.89+i*.35,1.11,.074,.28,'#a9835a');
  }
  k.solid(-8.51,7.36,.58,1.0);
  k.finishBox(timber,-10.55,raised+.71,9.49,1.15,.105,1.27,'#9e6f42');
  for(const a of [-.47,.47])for(const b of [-.49,.49])k.box(-10.55+a,raised+.32,9.49+b,.11,.66,.11,'#795a43');
  k.solid(-10.55,9.49,.59,.64);contact(v,-10.55,9.49,1.46,1.53,raised+.337);
  k.cyl(-10.67,raised+.94,9.32,.13,.40,.13,'#ac4840');
  k.cyl(-10.67,raised+1.148,9.32,.166,.052,.166,'#e4ce9a');
  for(const x of [-10.23,-10.14])k.cyl(x,raised+.793,9.72,.075,.087,.075,'#ddd7c1');
  for(const x of [-6.97,-15.04]){
    k.finishBox(metal,x,raised+.84,11.55,.79,1.02,.76,x>-8?'#99a297':'#bcc0ad');k.solid(x,11.55,.40,.39);
    for(let j=0;j<2;j++)k.box(x+.21,raised+.99+j*.24,11.949,.16,.035,.032,'#69736a');
  }
  exhibitLabel(v,k,-12.9,raised+1.18,12.33,'客厅与电视','可打开显像管电视演示','旧物陈列',copper);

  // Shopfronts model two everyday uses of the restored industrial hall.
  for(const [x,title,color] of [[8.88,'家电维修','#724d3a'],[13.46,'街坊小卖部','#506154']]){
    const z=7.04;
    k.finishBox(brick,x,raised+1.47,z,4.25,2.94,.18,'#ba9c79');
    k.finishBox(timber,x,raised+.69,z+1.95,3.56,.85,1.00,'#957653');k.solid(x,z+1.95,1.80,.51);
    k.finishBox(timber,x,raised+1.142,z+1.94,3.65,.072,1.1,'#c0996f');
    k.box(x,raised+2.83,z+.71,4.24,.085,1.05,color,0,-.14);
    for(let i=0;i<9;i++)k.box(x-1.88+i*.47,raised+2.86,z+.73,.21,.069,1.05,'#c5a988',0,-.14);
    exhibitLabel(v,k,x,raised+2.63,z+1.25,title,x<10?'换插头 · 修收音机':'搪瓷杯 · 玻璃瓶 · 点心','情景老街',color,0,3.5);
    k.solid(x,z,2.15,.10);
    for(let tier=0;tier<3;tier++){
      const y=raised+1.36+tier*.35;
      k.box(x,y,z+.244,3.67,.057,.38,'#815d40');
      for(let j=0;j<10;j++){
        const X=x-1.65+j*.36,tone=['#ad753d','#d6be85','#9f7360','#617972','#b88459'][(j+tier*2)%5];
        if(x>10)k.cyl(X,y+.139,z+.257,.14,.253,.14,tone);
        else k.finishBox(metal,X,y+.095,z+.27,.22,.13,.18,tone);
      }
    }
    if(x<10){
      k.box(x-.85,raised+1.31,z+2.09,.50,.34,.26,'#516261');
      k.box(x-.85,raised+1.37,z+2.228,.36,.11,.018,'#aaa58a');
      for(let i=0;i<7;i++)k.box(x+.35+i*.17,raised+1.21,z+2.14,.14,.055,.20,i%2?'#696451':'#857359');
    }
  }
  stop(8.91,10.55,1.52,'查看维修铺','收音机、唱机和老电视曾是街坊维修铺的常客。台面上摆着表头、螺丝盒和备用零件。','guide-stop');

  const beltZ=-10.6;
  k.finishBox(metal,0,raised+.31,beltZ,12.92,.62,2.10,'#536969');
  k.finishBox(interiorFinish(v.T,'conveyorRubber'),0,raised+.651,beltZ,12.43,.049,1.47,'#37494c');
  k.solid(0,beltZ,6.49,1.07);contact(v,0,beltZ,13.3,2.7,raised+.012);
  for(const s of [-1,1]){
    k.finishBox(steelFinish,0,raised+.78,beltZ+s*.76,12.70,.074,.063,'#a0a89d');
    for(let i=0;i<8;i++)k.box(-5.87+1.68*i,raised+.98,beltZ+s*.81,.082,.70,.088,steel);
  }
  const fixtures=Array.from({length:6},(_,i)=>{
    const fixture=new v.T.Group();fixture.name='输送线 · 装配托盘';v.root.add(fixture);
    const k=v.kit(fixture);
    k.finishBox(metal,0,.026,0,.88,.051,.67,'#a6afa3');k.box(0,.103,-.02,.56,.115,.42,'#59775b');
    for(let j=0;j<3;j++)k.box(-.15+j*.15,.184,-.06+j*.034,.089,.095,.106,j===0?'#aa7d55':'#484b46');
    return fixture;
  });
  exhibitLabel(v,k,0,raised+1.90,beltZ-1.15,'无线电厂装配线','电路板安装 · 整机检查','家电生产',blue,0,3.95);
  let moving=false,run=0;
  stop(0,beltZ+2.36,2.19,()=>moving?'暂停装配线演示':'启动装配线演示',toast=>{
    moving=!moving;
    toast(moving?'装配线演示已启动':'装配线演示已暂停','留意托盘沿轨道通过各个工位，再按 F 可切换。');
  },'guide-stop');
  return (time,dt)=>{
    drawScreen(channel,time);
    if(moving)run+=dt*.83;
    for(const [i,f] of fixtures.entries())f.position.set(-5.57+(i*1.94+run)%11.2,stageHeight(beltZ)+.70,beltZ);
  };
}

const artRoutes=[
  [[0,-4.82,25.3],[8,-4.82,11.6],[12,-1.65,8.4,pi],[16,-1.65,8.4,pi,'读展签'],[19,-4.82,8.40],[24,-5.08,2.42],[33,-5.08,-10.8,-pi/2],[37,-5.08,-10.8,-pi/2,'看版画'],[45,-4.82,5.1],[57,-4.82,25.3]],
  [[0,4.65,24.7],[9,4.8,9.1],[15,4.82,1.26,-pi/2],[20,4.82,1.26,-pi/2,'看装置'],[31,4.84,-12.8,pi/2],[36,4.84,-12.8,pi/2,'看版画'],[41,4.92,-2.2],[55,4.65,24.7]],
  [[0,2.7,-14.4],[5,1.76,-15.0,pi],[9,1.76,-15.0,pi,'看旧构件'],[18,4.7,-9.1],[29,4.65,3.2],[39,4.82,16.2],[46,2.7,13.8],[50,4.78,8.49],[65,4.68,-12.78],[69,2.7,-14.4]],
];
const homeRoutes=[
  [[0,-1.53,31.6],[9,-2.82,16.42],[15,-6.12,12.91,-pi/2],[18,-6.12,12.91,-pi/2,'看家电'],[23,-4.14,9.6],[33,-4.25,-7.09,pi],[37,-4.25,-7.09,pi,'看装配线'],[43,-3.25,4.12],[61,-1.53,31.6]],
  [[0,2.05,30.82],[10,4.6,14.3],[15,7.20,11.63,pi],[22,7.20,11.63,pi,'看维修台'],[28,4.20,11.63],[41,4.20,-6.75,pi],[46,4.20,-6.75,pi,'看装配线'],[55,4.2,10.4],[68,2.05,30.82]],
  [[0,-3.72,17.4],[7,-1.80,7.03],[22,-1.72,-7.63,pi],[26,-1.72,-7.63,pi,'看装配线'],[40,-3.72,11.64],[44,-3.72,17.4]],
];

export function hechaiExhibition(T,materials,entry,makePerson,audio){
  const art=entry.key==='visit-hechaiArt',bounds=art?artBounds:applianceBounds;
  const v=venueScene(T,materials,entry,art?0xb9c3ba:0x777e75),blocks=[],targets=[];
  const startZ=bounds[3]-2.65,exitZ=bounds[3]-1.04;
  const floor=(x,z)=>art?0:stageHeight(z)+(housePlatforms.some(r=>inRect(x,z,r))?.333:0);
  const kit=v.kit(v.root,(x,z,hw,hd,_height,_float,yaw=0)=>blocks.push({x,z,hw,hd,c:Math.cos(yaw),s:Math.sin(yaw)}));
  const stop=(x,z,r,label,detail,wayfinding)=>targets.push({x,z,r,label,detail,wayfinding});
  const seat=(x,z,y,yaw,markX,markZ)=>targets.push({x:markX,z:markZ,r:1.22,label:'坐下看展',seat:[x,z,y,yaw]});
  const animate=art?gallery(v,kit,stop,seat):appliances(v,kit,stop);
  const exitMarks=[[0,exitZ,'#d7bf88']];
  // Use the existing F interaction positions, not a second, drifting map layout.
  const guideMarks=art?exitMarks:exitMarks.concat(targets.filter(m=>m.wayfinding==='guide-stop').map(m=>[m.x,m.z,'#89f0df']));
  let guideOpen=false;
  v.sky.intensity=art?1.34:1.57;v.key.intensity=art?1.38:1.48;
  if(art){
    v.sky.groundColor.setHex(0xb5bfc2);v.sky.color.setHex(0xf0f7ff);v.sky.intensity=1.63;
    v.key.color.setHex(0xfff6e5);v.key.position.set(-10,14,6);
  }
  else {
    for(const [x,y,z,c,power] of [[0,4.29,15,0x8ec5f5,42],[-10,4.7,8.5,0xffc38b,63],[11,4.85,9.1,0xffc992,64],[0,6.4,-9.8,0xb4d4e8,94]]){
      const light=new T.PointLight(c,power,18,1.75);light.position.set(x,y,z);v.root.add(light);
    }
  }
  function clear(x,z){
    return inRect(x,z,bounds,.38)&&!blocks.some(b=>{
      const dx=x-b.x,dz=z-b.z;
      return Math.abs(dx*b.c-dz*b.s)<b.hw+.29&&Math.abs(dx*b.s+dz*b.c)<b.hd+.29;
    });
  }
  const walker=venueWalker(v,[0,startZ,pi,0,art?.04:.12],(x,z)=>clear(x,z)?floor(x,z):null),p=walker.p;
  const loops=art?artRoutes:homeRoutes;
  const guests=Array.from({length:6},(_,i)=>{
    const a=actor({T,materials,seated:makePerson},v.root,i%4,i===3,'pedestrian');
    a.group.name=(art?'当代美术馆':'家电故事馆')+' · 参观者';
    if(i===3)a.group.scale.setScalar(.72);
    return {a,route:loops[i%loops.length],offset:3.6+i*9.13+(i===3?1.4:0)};
  });
  const guide=actor({T,materials,seated:makePerson},v.root,1,false,'staff');
  guide.group.name='展馆服务台 · 工作人员';
  const staff=art?null:actor({T,materials,seated:makePerson},v.root,2,false,'staff');
  if(staff)staff.group.name='维修铺 · 整理零件';
  const sitter=art?actor({T,materials,seated:makePerson},v.root,3):null;
  if(sitter)sitter.group.name='当代美术馆 · 看展休息';
  let time=0,standing=null;
  v.finish();
  const target=()=>targets.find(m=>Math.hypot(m.x-p.x,m.z-p.z)<m.r);
  function prompt(){
    if(p.seated)return '起身继续参观';
    if(Math.hypot(p.x,p.z-exitZ)<2.15)return '返回合柴步道';
    const m=target();
    if(m?.wayfinding==='guide-desk'&&guideOpen)return '关闭参观导览';
    const label=m?.label;return typeof label==='function'?label():label??'';
  }
  function use(toast){
    const action=prompt();
    if(action==='返回合柴步道')return false;
    if(p.seated){walker.place(...standing);standing=null;return true;}
    const m=target();if(!m)return true;
    if(m.seat){
      standing=[p.x,p.z,p.yaw,p.pitch,p.y];
      const [x,z,y,yaw]=m.seat;walker.place(x,z,yaw,.02,y-.56,true);
    }else if(m.wayfinding==='guide-desk'){
      guideOpen=!guideOpen;
      toast(guideOpen?'参观导览已开启':'参观导览已关闭',
        guideOpen?'打开小地图，浅青色标出老电视、维修铺和装配线。'+m.detail:'小地图继续保留金色出口标记。');
    }else if(typeof m.detail==='function'){m.detail(toast);audio.playGateScan?.();}
    else toast(action,m.detail);
    return true;
  }
  function frame(renderer,aspect,keys,dt){
    time+=dt;walker.step(keys,dt);animate(time,dt);
    for(const {a,route,offset} of guests){
      const t=(time+offset)%route.at(-1)[0],pose=visitAt(route,t);
      walk(a,time,pose.x,floor(pose.x,pose.z),pose.z,pose.yaw,pose.moving?.84:0);
      a.group.userData.activity=pose.activity??(pose.moving?'走动':'看展');
      if(pose.activity){a.rig.head.rotation.x=-.105+.035*Math.sin(t);a.rig.forearmR.rotation.x=-.45;}
    }
    const gx=art?-7.7:-9.6,gz=art?22.58:28.37;
    walk(guide,time,gx,floor(gx,gz),gz,0,0);guide.rig.forearmR.rotation.x=-.65-.22*Math.sin(time*1.1);
    if(staff){
      walk(staff,time,8.95,stageHeight(8.2)+.32,8.2,0,0);
      staff.rig.forearmL.rotation.x=-.88;staff.rig.forearmR.rotation.x=-.93-.19*Math.sin(time*2.9);
      staff.rig.head.rotation.x=.16;
    }
    if(sitter)seatActor(sitter,time,-7.47,10.24,pi,.595-.878*sitter.stride);
    walker.look(renderer,aspect,dt);
  }
  function drawMap(g){
    const zones=art?[[-12.6,-24,12.6,29,'#64817b','大穹顶'],[-3.38,-.1,3.38,7,'#a79074','层影']]:
      [[-17,-26,17,35,'#67767b','家电故事馆'],[-16,3,-6,15,'#a98061','老客厅'],[6,3,16,15,'#947b65','情景老街'],[-7,-13,7,-10,'#455d64','装配线']];
    venueMap(g,p,zones,bounds,entry.name,guideOpen?guideMarks:exitMarks);
  }
  return {visit:entry,frame,use,drawMap,clear,orbit:walker.orbit,dispose:v.dispose,soundRoom:'museum',
    get position(){return walker.position;},get prompt(){return prompt();},get level(){return p.y;},get seated(){return p.seated;}};
}
