import {actor,seatActor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printMarquee} from '../landmark-kit.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../../transit/transit-frontage.js';
import {between,inRect,venueMap,venueScene,venueWalker} from './venue-walk.js';

const lobby=[-10,23.65,10,37.6],exit={x:0,z:36.55},info={x:-4.1,z:30.45};
const sportsHall=[-32,-35,42,24],trainingHall=[41.8,-34,61.5,24];
const parkHall=[-18,-35,29,24];
const palette={deck:'#cfcec1',basin:'#8ab9bc',wall:'#c7d0cb',ink:'#254c59',trim:'#476e74',steel:'#82999a'};
const racingPool={x:15.25,z:-5,width:25,length:50,depth:2.3,lanes:10,label:'竞赛池'};
const divingPool={x:-16.15,z:-10.5,width:21,length:25,depth:4.8,label:'跳水池'};
const trainingPool={x:51.6,z:-5,width:12.5,length:50,depth:1.35,lanes:5,label:'训练池'};
const standardPool={...racingPool,x:0,depth:1.4,label:'标准池'};
const playPool={x:20.8,z:-9,width:10,length:10,depth:.6,label:'戏水池'};

const poolRect=({x,z,width,length})=>[x-width/2,z-length/2,x+width/2,z+length/2];
const stand={left:29.6,run:1.38,rise:.27,rows:7,back:39.26,near:-25.2,far:16.8,aisles:[-19,-4,11]};
const standAisle=z=>stand.aisles.some(s=>Math.abs(z-s)<.92);

export function aquaticsApproach(ctx,scene,ground,doors,clear){
  const root=new ctx.T.Group(),routes=[],sites=[],barriers=[];
  root.name='游泳馆 · 步行入口与等候客流';scene.add(root);
  const glazing=new ctx.T.MeshStandardMaterial({color:'#99ccd2',roughness:.27,transparent:true,opacity:.53,depthWrite:false,side:ctx.T.DoubleSide});
  for(const door of doors.gates.filter(d=>d.kind==='pool')){
    const [x,z,heading]=doors.destinations.get(door.key),level=door.level,c=Math.cos(heading),s=Math.sin(heading);
    const point=(side,back)=>[x+c*side-s*back,z-s*side-c*back];
    const open=(side,back)=>clear(...point(side,back),level);
    const side=[1,-1].find(d=>open(d*2.72,2.82)&&open(d*2.15,2.82)&&open(d*3.29,2.82));
    const arena=door.key==='visit-poolSouthAccess',site=new ctx.T.Group();
    site.name=door.name+' · 入馆导向';root.add(site);
    const k=landmarkKit(ctx.T,ctx.materials,site,(X,Z)=>ground(X,Z)+level,
      (X,Z,hw,hd,height,floor=0,yaw=0)=>barriers.push({X,Z,hw,hd,height,floor:level+floor,c:Math.cos(yaw),s:Math.sin(yaw)}));
    const tint=arena?'#416d83':'#477d73',turn=heading+Math.PI;
    const bay=(u,y,d,w,h,depth,color,material)=>{
      const [X,Z]=point(u,d);if(material)k.finishBox(material,X,y,Z,w,h,depth,color,turn);
      else k.box(X,y,Z,w,h,depth,color,turn);
    };
    for(const edge of [-1,1]){
      bay(edge*2.1,1.44,-.94,.12,2.88,.20,'#6d8584');
      bay(edge*1.56,1.40,-1.53,.96,2.71,.061,'#bcd0cb',glazing);
      bay(edge*1.56,1.22,-1.47,.96,.082,.045,'#a1b7b5');
      bay(edge*.91,1.45,-1.51,.11,2.82,.15,'#7e9690');
      bay(edge*.99,1.05,-1.43,.025,.28,.071,'#b2bfb7');
      bay(edge*1.84,2.96,-.81,.49,.040,.083,'#f1f0d8');
    }
    bay(0,.021,-.66,4.27,.036,2.52,'#aab5ae');
    bay(0,3.09,-.76,4.48,.18,3.15,tint);
    bay(0,3.46,.77,4.49,.56,.11,tint);
    const [titleX,titleZ]=point(0,.838);
    k.face(titleX,3.466,titleZ,4.35,.45,printMarquee({tag:'游泳',title:arena?'游泳跳水馆':'李宁体育园',sub:'入口',color:tint},4.35/.45),turn,true,640);
    door.marker.removeFromParent();
    if(side){
      const [X,Z]=point(side*2.72,2.82);
      transitBoard(k,site,X,Z,heading+Math.PI,{title:arena?'游泳跳水馆':'李宁体育园游泳馆',rows:[['↑','服务台与观摩入口'],['↑',arena?'竞赛池 · 跳水区':'标准池 · 戏水池']],
        color:arena?'#365a75':'#3b6e64',width:2.08,height:1.23});
      if(open(side*3.16,5.24)&&open(side*2.05,5.24)&&open(side*4.27,5.24)){
        const [X,Z]=point(side*3.16,5.24);k.bench(X,Z,2.08,heading+Math.PI);
      }
    }
    if([.65,1.70,2.75,3.8].every(run=>open(.42,run)))tactileStrip(k,[point(.42,3.90),point(.42,.63)],.062);
    for(const side of [1,-1]){
      const reach=[8.4,6.6,4.4].find(r=>Array.from({length:Math.ceil(r/.42)},(_,i)=>.47+i*.42).every(run=>open(side*.85,run)));
      if(!reach)continue;
      const path=[point(side*.85,reach),point(side*.85,3.1),point(side*.70,.52)];
      routes.push({points:side>0?path:path.reverse(),height:()=>level+.071,name:side>0?'游泳馆 · 入馆访客':'游泳馆 · 离馆访客',
        waitingName:side>0?'游泳馆 · 门口等候':'游泳馆 · 查看导视',wait:side>0?1.4:3.7,offset:(arena?7.64:2.6)+side*1.31});
    }
    k.finish();sites.push({x,z,site});
  }
  const move=arrivingPeople(ctx,root,ground,routes,4);
  return {blocked:(x,z,y)=>barriers.some(b=>{
    const dx=x-b.X,dz=z-b.Z;
    return y>=b.floor-.36&&y<=b.floor+b.height&&Math.abs(dx*b.c-dz*b.s)<b.hw+.29&&Math.abs(dx*b.s+dz*b.c)<b.hd+.29;
  }),update(p,t){for(const q of sites)q.site.visible=!p.overview&&Math.hypot(p.x-q.x,p.z-q.z)<101;move(p,t);}};
}

function deck(k,material,[left,near,right,far],pools){
  const gaps=pools.map(poolRect),edges=[left,right,...gaps.flatMap(([a,,b])=>[a,b])].sort((a,b)=>a-b);
  for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i],x=(a+b)*.5;
    let z=near;
    for(const [,start,,end] of gaps.filter(r=>between(x,r[0],r[2])).sort((a,b)=>a[1]-b[1])){
      k.finishBox(material,x,-.102,(z+start)*.5,b-a,.20,start-z,palette.deck);z=end;
    }
    k.finishBox(material,x,-.102,(z+far)*.5,b-a,.20,far-z,palette.deck);
  }
}

function waterSurface(v){
  const time={value:0};
  const surface=new v.T.ShaderMaterial({uniforms:{poolTime:time},transparent:true,depthWrite:false,
    vertexShader:`varying vec3 poolPoint;
      void main(){poolPoint=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float poolTime;
      varying vec3 poolPoint;
      void main(){
        vec2 p=poolPoint.xz;float t=poolTime;
        float a=dot(p,vec2(2.35,1.15))-t*1.75,b=dot(p,vec2(-1.71,2.19))+t*1.92;
        vec2 slope=vec2(cos(a)*.026+sin(b)*.018,sin(a)*.023+cos(b)*.024);
        vec3 ray=normalize(cameraPosition-poolPoint);
        vec3 normal=normalize(vec3(slope.x,1.,slope.y));
        float fresnel=pow(1.-max(.03,dot(normal,ray)),4.25);
        vec2 reflectUv=reflect(-ray,normal).xz;
        float light=pow(max(0.,cos((p.y*.39+reflectUv.y*3.7)*6.283)),23.);
        float net=pow(max(0.,1.-abs(sin(a+sin(b))+.66*sin(b+a*.38))),4.);
        float detail=1.-smoothstep(.13,.82,max(fwidth(a),fwidth(b)));
        vec3 tone=mix(vec3(.044,.41,.51),vec3(.24,.58,.66),fresnel);
        tone+=detail*net*vec3(.091,.16,.16)+light*fresnel*vec3(.21,.22,.20);
        gl_FragColor=vec4(tone,.29+.50*fresnel+light*.08);
      }`});
  function surfaceFor(pool){
    const water=v.mesh(v.root,v.materials.panel,surface,pool.label+' · 波纹水面');
    water.rotation.x=-Math.PI/2;water.position.set(pool.x,-.089,pool.z);water.scale.set(pool.width,pool.length,1);
  }
  return {surfaceFor,update(t){time.value=t;},dispose(){surface.dispose();}};
}

function basin(v,k,water,ceramic,metal,pool){
  const {x,z,width:w,length:d,depth,lanes,label}=pool,hw=w/2,hd=d/2;
  const inside=v.kit();
  inside.finishBox(ceramic,x,-depth-.065,z,w+.15,.13,d+.15,label==='戏水池'?'#92c5bf':palette.basin);
  for(const side of [-1,1]){
    inside.finishBox(ceramic,x+side*(hw+.075),-depth/2,z,.15,depth,d+.23,'#91bec0');
    inside.finishBox(ceramic,x,-depth/2,z+side*(hd+.075),w+.21,depth,.15,'#94bfc0');
    k.finishBox(ceramic,x+side*(hw+.087),.034,z,.19,.069,d+.39,'#e9e3ce');
    k.finishBox(ceramic,x,.035,z+side*(hd+.091),w+.38,.070,.186,'#e9e3ce');
    k.finishBox(metal,x+side*(hw+.31),.009,z,.24,.027,d+.65,'#9dad9f');
    k.finishBox(metal,x,.010,z+side*(hd+.316),w+.64,.028,.24,'#9dad9f');
    if(label!=='戏水池')for(const zz of [z-hd+2.8,z+hd-2.5]){
      const X=x+side*hw;
      for(const q of [-.23,.23]){
        k.rod(X+side*.26,.06,zz+q,X+side*.26,.81,zz+q,.066,'#a4b9bb');
        k.rod(X+side*.255,.80,zz+q,X-side*.110,.68,zz+q,.066,'#a4b9bb');
        k.rod(X-side*.11,.67,zz+q,X-side*.11,-.95,zz+q,.061,'#a4b9bb');
      }
      for(let j=0;j<3;j++)k.finishBox(metal,X-side*.10,-.26-j*.27,zz,.22,.063,.47,'#a6babc');
    }
  }
  if(lanes){
    const gap=w/lanes;
    for(let lane=0;lane<lanes;lane++){
      const X=x-hw+(lane+.5)*gap;
      inside.finishBox(ceramic,X,-depth+.011,z,.20,.026,d-4.13,'#23537c');
      for(const side of [-1,1]){
        const Z=z+side*(hd-2.06);
        inside.finishBox(ceramic,X,-depth+.014,Z,1.06,.032,.20,'#23537c');
        k.finishBox(metal,X,.21,z+side*(hd+.50),.43,.40,.40,'#839597');
        k.finishBox(ceramic,X,.47,z+side*(hd+.46),.65,.12,.61,'#e1e6d6',0,side*.09);
        k.box(X,.394,z+side*(hd+.785),.43,.16,.029,'#355c73');
      }
    }
    const floats=v.kit();
    for(let lane=1;lane<lanes;lane++){
      const X=x-hw+lane*gap;
      floats.box(X,-.07,z,.034,.034,d,'#648c8e');
      for(let n=0;n<Math.round(d/.37);n++){
        const run=(n+.5)*.37;
        floats.cyl(X,-.049,z-hd+run,.147,.332,.147,
          Math.min(run,d-run)<5?'#c0574c':lane%3===1?'#6da596':lane%3===2?'#d6bd64':'#477eab',0,Math.PI/2);
      }
    }
  }
  water.surfaceFor(pool);
}

function portal(v,k,x,z,width,height,title,sub,color=palette.ink,yaw=0){
  const c=Math.cos(yaw),s=Math.sin(yaw),metal=interiorFinish(v.T,'powderCoat');
  for(const side of [-1,1]){
    const u=side*(width*.5+.08);
    k.finishBox(metal,x+c*u,height*.5,z-s*u,.17,height,.27,palette.trim,yaw);
  }
  k.finishBox(metal,x,height,z,width+.30,.20,.34,palette.trim,yaw);
  v.board(k,x-s*.19,height+.39,z-c*.19,Math.min(width+.4,5.4),.60,title,sub,'场馆导向',color,yaw+Math.PI);
}

function lobbyFitout(v,k,ceramic,metal,arena){
  const [x0,z0,x1,z1]=lobby,finish=interiorFinish(v.T,'acoustic'),height=4.42;
  deck(k,ceramic,lobby,[]);
  k.finishBox(finish,0,height+.18,(z0+z1)*.5,x1-x0+.38,.34,z1-z0,'#d3d8cc');
  for(const side of [-1,1]){
    k.finishBox(ceramic,side*10.11,height*.5,(z0+z1)*.5,.24,height,z1-z0,palette.wall);
    k.finishBox(ceramic,side*6.9,height*.5,37.61,6.2,height,.24,palette.wall);
    k.finishBox(ceramic,side*6.65,height*.5,23.78,6.70,height,.24,palette.wall);
    k.finishBox(metal,side*9.9,.19,(z0+z1)*.5,.077,.32,z1-z0,'#68878a');
  }
  portal(v,k,0,36.99,4.11,2.76,'出口','室外广场',arena?'#33536b':'#356a65');
  portal(v,k,0,23.79,6.47,3.37,'泳池观摩区',arena?'竞赛池 · 跳水池 · 训练池':'标准池 · 戏水区',arena?'#35536b':'#356a65',Math.PI);
  for(const z of [25.9,29.2,32.6,35.8])k.box(0,height-.025,z,13.41,.043,.13,'#fff1ca');
  k.finishBox(ceramic,-6.60,.562,30.35,4.60,1.13,1.28,arena?'#728a9d':'#548480');
  k.finishBox(interiorFinish(v.T,'quartz'),-6.60,1.15,30.35,4.75,.094,1.41,'#eee7d4');
  k.solid(-6.60,30.35,2.38,.71);
  k.finishBox(metal,-5.22,1.341,30.18,.44,.34,.102,'#535d62',Math.PI*.5);
  k.box(-5.22,1.174,30.18,.16,.056,.20,'#5f6d72');
  v.board(k,-6.7,2.54,29.61,3.80,1.16,'服务台','观赛导览 · 失物招领','游泳馆',arena?'#3b5376':'#36746e');
  v.board(k,5.8,2.27,24.06,4.6,1.58,arena?'竞赛区域':'下水准备',arena?'观赛请走看台 · 训练池在东侧':'泳帽与泳镜 · 池边慢行','服务说明','#40706d');
  for(let i=0;i<8;i++){
    const x=5.52+(i%4)*.94,z=29.4+Math.floor(i/4)*1.03;
    k.finishBox(metal,x,.45,z,.84,.14,.68,arena?'#789da5':'#80a999');
    k.finishBox(metal,x,.70,z-.28,.86,.46,.09,'#829f9a');
    k.box(x,.21,z,.099,.43,.56,'#646f6f');
    k.solid(x,z,.45,.35);
  }
  const locker=interiorFinish(v.T,'powderCoat');
  for(const side of [1,-1]){
    const zz=side>0?27.2:33.7;
    for(let i=0;i<5;i++)for(let row=0;row<3;row++){
      const z=zz+i*.50,y=.37+row*.58;
      k.finishBox(locker,side*9.68,y,z,.57,.55,.47,row%2?'#a3bab3':'#c0c5b5');
      k.box(side*9.36,y,z-.12,.040,.078,.090,'#526e69');
    }
    k.solid(side*9.66,zz+1.01,.32,1.27);
  }
  v.board(k,9.34,2.54,28.22,2.39,.70,'更衣 · 冲淋','请经更衣通道进入湿区','场馆设施','#3b6a6b',-Math.PI/2);
  v.board(k,-9.34,2.54,34.71,2.49,.66,'短时寄存','泳具与随身物品','场馆设施','#456866',Math.PI/2);
}

function hallFitout(v,k,ceramic,metal,arena){
  const hall=arena?sportsHall:parkHall,[left,near,right,far]=hall;
  const height=arena?14.25:9.37,depth=far-near,mid=(far+near)*.5;
  const beam=interiorFinish(v.T,'powderCoat'),cladding=interiorFinish(v.T,'concrete');
  const light=v.material({color:'#fff4d1',toneMapped:false},true),window=v.material({color:'#adcfcf'},true);
  for(const side of [-1,1]){
    const x=side<0?left:right;
    if(side===1&&arena){
      k.finishBox(cladding,x,height*.5,(near+19.1)*.5,.30,height,19.1-near,'#788f95');
      k.finishBox(cladding,x,(height+3.7)*.5,(19.1+far)*.5,.30,height-3.7,far-19.1,'#91a4a3');
    }else{
      k.finishBox(ceramic,x,.97,mid,.23,1.94,depth,palette.wall);
      k.finishBox(cladding,x,height-.62,mid,.27,1.24,depth,'#adbcbb');
      const slots=arena?11:9,glassHeight=height-3.17;
      for(let i=0;i<slots;i++){
        const span=depth/slots,z=near+(i+.5)*span;
        k.finishBox(beam,x,1.90+glassHeight*.5,z-span*.5,.38,glassHeight,.21,'#739398');
        k.finishBox(window,x,1.93+glassHeight*.5,z,.076,glassHeight,span-.14,i%3?'#d0dfdc':'#9ebdbf');
        for(const f of [.26,.54,.80])k.finishBox(beam,x-side*.078,1.93+glassHeight*f,z,.12,.065,span,'#83a4aa');
      }
    }
  }
  k.finishBox(cladding,(left+right)*.5,height*.5,near,(right-left)+.3,height,.26,arena?'#6c909c':'#9bafb0');
  for(const [a,b] of [[left,-3.32],[3.32,right]])k.finishBox(cladding,(a+b)*.5,height*.5,far,b-a,height,.25,palette.wall);
  k.finishBox(cladding,0,(height+3.53)*.5,far,6.70,height-3.53,.24,palette.wall);
  const roof=()=>k.finishBox(arena?cladding:interiorFinish(v.T,'acoustic'),(left+right)*.5,height+.19,mid,right-left+.45,.36,depth+.21,arena?'#a4b6b6':'#d3dcd1');
  if(arena)roof();
  for(let j=0;j<8;j++){
    const z=near+3.5+j*(depth-6.8)/7;
    const x=(left+right)*.5,w=right-left;
    k.finishBox(beam,x,height-.80,z,w,.37,.20,arena?'#6a8790':'#90a49f');
    k.finishBox(beam,x,height-.18,z,w,.22,.22,arena?'#6a8790':'#91a49e');
    for(let i=0;i<12;i++){
      const X=left+i*w/12,dy=i%2?-1:1;
      k.rod(X,height-.50+dy*.28,z,X+w/12,height-.50-dy*.28,z,.115,'#81979a');
    }
    for(let i=1;i<7;i++){
      const X=left+i*w/7;
      k.box(X,height-.98,z,1.51,.13,.36,'#728c8c');k.finishBox(light,X,height-1.063,z,1.38,.058,.24,'#fff5d5');
    }
  }
  const x=arena?15.25:0;
  v.board(k,x,5.36,near+.15,arena?9.1:7.1,2.18,arena?'游泳竞赛池':'标准游泳池',
    arena?'出发台 · 运动员热身方向 →':'50 米 × 25 米 · 10 条泳道','训练与观赛',arena?'#2a496a':'#366b67');
  return arena?null:roof;
}

function trainingAnnex(v,k,ceramic,metal){
  const [a,n,b,f]=trainingHall;
  k.finishBox(ceramic,b,2.71,(n+f)*.5,.25,5.42,f-n,palette.wall);
  for(const z of [n,f])k.finishBox(ceramic,(a+b)*.5,2.71,z,b-a,5.42,.25,palette.wall);
  k.finishBox(metal,(a+b)*.5,5.44,(n+f)*.5,b-a,.22,f-n,'#adbab3');
  portal(v,k,42,21.44,4.28,3.35,'训练池','东侧湿区', '#365764',Math.PI/2);
  for(let i=0;i<8;i++)for(const x of [46.1,56.9])k.box(x,5.21,n+4+i*7.02,2.10,.12,.24,'#efeacf');
  v.board(k,51.55,2.65,n+.17,5.88,1.43,'训练池','长距离训练 · 池边观摩','场馆导向','#385c66');
}

function divingPlatforms(v,k,ceramic,metal){
  for(const [i,h] of [10,7.5,5,3].entries()){
    const z=-20.3+i*5.85,x=-29.25,tip=divingPool.x-divingPool.width*.5+2.55;
    k.finishBox(ceramic,x,h*.5,z,1.42,h,1.42,'#c9dad4');
    k.finishBox(ceramic,(x+tip)*.5,h,z,tip-x+.58,.26,2.55,'#c5d7d7');
    k.finishBox(metal,(x+tip)*.5,h+.142,z,tip-x+.40,.05,2.40,'#61899a');
    for(const side of [-1,1]){
      for(const u of [0,1.48])k.rod(x+u,h+.14,z+side*1.14,x+u,h+1.16,z+side*1.14,.084,'#afc3c0');
      k.rod(x,h+1.14,z+side*1.14,x+1.65,h+1.14,z+side*1.14,.076,'#a3c0c1');
    }
  }
  v.board(k,-17.2,4.3,-34.81,7.4,1.62,'跳水区','训练平台 · 看台观摩','场馆导向','#3b697e');
}

function seatsAtStand(k,concrete){
  const tokens=[];
  for(let row=0;row<stand.rows;row++){
    const x=stand.left+(row+.5)*stand.run,y=(row+1)*stand.rise;
    k.finishBox(concrete,x,y*.5,(stand.near+stand.far)*.5,stand.run,y,stand.far-stand.near,'#afbcb5');
    for(let z=stand.near+.45;z<stand.far-.4;z+=.76){
      if(standAisle(z))continue;
      const X=x+.31,color=(Math.floor((z-stand.near)/4.8)+row)%5?'#4381a4':'#c5ad64';
      k.box(X,y+.25,z,.52,.085,.63,color);
      k.box(X+.24,y+.48,z,.083,.45,.64,color);
      k.box(X,y+.12,z,.33,.26,.09,'#5b7076');
      if(row%2===0&&Math.abs(z-stand.aisles[1])<1.65)tokens.push({x:X,z,y,yaw:-Math.PI/2});
    }
  }
  for(const z of [stand.near,stand.far]){
    for(let j=0;j<stand.rows;j++){
      const X=stand.left+(j+.50)*stand.run,y=(j+1)*stand.rise;
      k.rod(X,y+.10,z,X,y+1.01,z,.067,'#879e9f');
      if(j)k.rod(X-stand.run,y-stand.rise+1.01,z,X,y+1.01,z,.078,'#879e9f');
    }
  }
  return tokens;
}

function deckDetail(v,k,metal,pool,arena){
  const {x,z,width,length,label}=pool,side=arena?-1:1;
  const X=x+side*(width/2+1.60),Z=z+length*.27;
  for(const s of [-1,1])k.rod(X+s*.30,.06,Z+.30,X+s*.24,1.84,Z-.22,.079,'#8da8aa');
  for(let i=0;i<6;i++)k.rod(X-.26,.24+i*.26,Z+.31-i*.081,X+.26,.24+i*.26,Z+.31-i*.081,.063,'#8da8aa');
  k.finishBox(metal,X,1.67,Z-.13,.71,.095,.53,'#e3e8d7');
  k.finishBox(metal,X,1.96,Z-.36,.74,.51,.090,'#d96d57');
  k.solid(X,Z,.45,.43);
  for(const zz of [z-length*.40,z+length*.40]){
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8,x=X+side*.335;
      k.rod(x,.76+.217*Math.sin(a),zz+.217*Math.cos(a),x,.76+.217*Math.sin(b),zz+.217*Math.cos(b),
        .079,i%4?'#d96d51':'#f1d6b1');
    }
    k.box(X+side*.40,.59,zz,.087,1.21,.15,'#708b88');
  }
  v.board(k,X,1.84,z+length*.36,1.01,.58,'救生观察','池边慢行',label,'#5b4743',side*Math.PI/2);
}

function swimmers(v,actors,pool,slots,offset=0){
  const states=slots.map((lane,i)=>({a:actor({seated:actors},v.root,i+offset,false,'swimmer'),lane,i}));
  for(const {a} of states)a.group.name=pool.label+' · 自由泳';
  return t=>{
    for(const {a,lane,i} of states){
      const margin=1.26,length=pool.length-2*margin,lap=((t*(1.24+i*.118)+(i+offset)*9.47)%(length*2)+length*2)%(length*2);
      const back=lap>=length,along=back?2*length-lap:lap,yaw=back?Math.PI:0;
      const phase=t*(3.32+i*.16)+i*2.38;
      a.pose({time:t,walk:0});
      a.group.position.set(pool.x+(lane+.5-pool.lanes*.5)*pool.width/pool.lanes,-.022+.029*Math.sin(phase*2),
        pool.z-pool.length*.5+margin+along-Math.cos(yaw)*1.49);
      a.group.rotation.set(Math.PI*.5+.045,yaw,0,'YXZ');a.group.rotateY(.32*Math.sin(phase));
      a.rig.torso.rotation.set(0,0,.035*Math.sin(phase));a.rig.head.rotation.set(-.22,.62*Math.max(0,Math.sin(phase)),0);
      for(const [j,s] of ['L','R'].entries()){
        const stroke=phase+j*Math.PI;
        a.rig['arm'+s].rotation.set(stroke,0,(j?1:-1)*.15);
        a.rig['forearm'+s].rotation.x=-.19-.92*Math.max(0,Math.sin(stroke));
        a.rig['thigh'+s].rotation.x=.14*Math.sin(stroke*2.7+j);
        a.rig['shin'+s].rotation.x=.09+.14*Math.max(0,Math.sin(stroke*2.7+j));
        a.rig['foot'+s].rotation.x=.39;
      }
    }
  };
}

function visitors(v,seated,arena,seats){
  const cast={seated},routes=[
    {name:'前台 · 到访泳客',stops:[[0,1.7,35.9],[4.8,1.7,31.2],[7.8,-2.2,31.2],[11.8,-4.1,31.2,-Math.PI/2],[16.6,-4.1,31.2],[21.5,1.7,32.3],[25.6,1.7,35.9]]},
    {name:'观摩区 · 进出访客',stops:[[0,2.2,32.5],[6.3,2.2,22.6],[9.8,7.6,22.6],[12.5,7.6,22.6,Math.PI],[16.1,2.2,22.6],[22.6,2.2,32.5]]},
    {name:'池边 · 巡视员',stops:(arena?[[-1.15,19.2],[-1.15,4.9],[-1.15,-12.9],[-1.15,4.9],[-1.15,19.2]]:
      [[14.5,17.7],[14.5,5.1],[14.5,-18.7],[14.5,5.1],[14.5,17.7]]).map(([x,z],i)=>[i*16,x,z])},
  ].map((route,i)=>({...route,offset:i*5.53,a:actor(cast,v.root,i)}));
  const watcher=actor(cast,v.root,'checkout');
  watcher.group.name='前台 · 场馆工作人员';
  const seatedCast=seats.filter((_,i)=>i%2===0).map((seat,i)=>({seat,a:actor(cast,v.root,i+1,false,i===1?'senior':'adult')}));
  const child=arena?null:actor(cast,v.root,0,true,'child');
  if(child){child.group.scale.setScalar(.72);child.group.name='戏水区 · 随家长观摩';}
  return t=>{
    for(const route of routes){
      const end=route.stops.at(-1)[0],p=visitAt(route.stops,(t+route.offset)%end);
      route.a.group.name=route.name;walk(route.a,t,p.x,.015,p.z,p.yaw,p.moving?.91:0);
    }
    walk(watcher,t,-7.23,.016,29.32,.66,0);
    for(const {a,seat} of seatedCast){
      a.group.name=arena?'看台 · 观众':'戏水区 · 家长';
      seatActor(a,t,seat.x,seat.z,seat.yaw,seat.y+(arena?.37:.66)-a.rig.thighL.position.y);
    }
    if(child){
      const x=playPool.x-2.42+.83*Math.sin(t*.61),z=playPool.z+playPool.length*.5+1.51;
      walk(child,t,x,.016,z,Math.cos(t*.61)>0?.86:-.86,.78);
    }
  };
}

export function aquaticsRoom(T,materials,entry,actors){
  const arena=entry.key==='visit-poolSouthAccess',v=venueScene(T,materials,entry,arena?'#91aeb3':'#b8ceca');
  v.sky.intensity=2.04;v.sky.groundColor.setHex(0xa1a7a4);v.key.color.setHex(0xf3fbff);v.key.intensity=1.41;
  const bounce=new T.DirectionalLight(0xd6e6ef,.57);bounce.position.set(12,-9,5);v.scene.add(bounce);
  const hall=arena?sportsHall:parkHall,pools=arena?[racingPool,divingPool,trainingPool]:[standardPool,playPool];
  const surrounds=arena?[hall,lobby,trainingHall]:[hall,lobby];
  const obstacles=[],k=v.kit(v.root,(x,z,hw,hd)=>obstacles.push([x-hw,z-hd,x+hw,z+hd]));
  const ceramic=interiorFinish(T,'glazedCeramic'),metal=interiorFinish(T,'ribbedMetal'),deckTile=interiorFinish(T,'outdoorPavers');
  const concrete=interiorFinish(T,'concrete'),water=waterSurface(v);
  const roof=hallFitout(v,k,ceramic,metal,arena);
  deck(k,deckTile,hall,pools.filter(p=>p!==trainingPool));
  lobbyFitout(v,k,ceramic,metal,arena);
  roof?.();
  if(arena){
    trainingAnnex(v,k,ceramic,metal);deck(k,deckTile,trainingHall,[trainingPool]);divingPlatforms(v,k,ceramic,metal);
    obstacles.push([-30.0,-22.0,-28.50,3.5],[41.79,-35,42.2,19.05]);
  }
  for(const pool of pools)basin(v,k,water,ceramic,metal,pool);
  deckDetail(v,k,metal,pools[0],arena);
  const seats=arena?seatsAtStand(k,concrete):[];
  if(!arena){
    v.board(k,23.7,2.03,-2.01,2.86,.84,'戏水池','浅水区 · 家长陪同','场馆导向','#33736e');
    k.box(23.7,1.11,-1.94,.096,2.20,.099,'#839f99');k.solid(23.7,-1.94,.135,.135);
    for(const x of [17.25,20.8,24.35]){
      k.bench(x,-1.16,2.12,Math.PI);seats.push({x,z:-1.16,y:0,yaw:Math.PI});
    }
    for(const [i,x] of [18.65,20.45,23.15].entries()){
      k.ball(x,-.026,-11.38+i*1.42,.46,.22,.46,['#e9bf58','#e38966','#76b5a9'][i]);
      k.ball(x,.081,-11.38+i*1.42,.28,.15,.26,'#a2c6bb');
    }
  }else v.board(k,28.8,1.90,16.85,2.06,.69,'观众看台','沿通道上台阶','场馆导向','#3a5c79',-Math.PI/2);
  const basinBounds=pools.map(poolRect);
  obstacles.push([-10.2,23.59,-3.33,23.93],[3.33,23.59,10.2,23.93],[-10.3,37.48,-2.20,37.82],[2.20,37.48,10.3,37.82]);
  function floorAt(x,z){
    if(!surrounds.some(r=>inRect(x,z,r))||basinBounds.some(r=>inRect(x,z,r,-.28))||obstacles.some(r=>inRect(x,z,r,-.16)))return null;
    if(arena&&between(x,stand.left,stand.back)&&between(z,stand.near,stand.far)){
      const run=x-stand.left,row=Math.min(stand.rows-1,Math.floor(run/stand.run));
      if(!standAisle(z)&&run-row*stand.run>.73)return null;
      return (row+1)*stand.rise;
    }
    return 0;
  }
  const walker=venueWalker(v,[0,35.93,Math.PI],floorAt),p=walker.p;
  const walkCast=visitors(v,actors,arena,seats),swimCast=[swimmers(v,actors,pools[0],arena?[1,3,5,7]:[0,2,4,6,8])];
  if(arena)swimCast.push(swimmers(v,actors,trainingPool,[1,3],4));
  const viewSeat=arena?{x:stand.left+stand.run*3.64,z:-3.01,y:4*stand.rise,yaw:-Math.PI/2}:seats[1];
  const zones=[...surrounds.map(r=>[...r,'#566c6c','']),[...lobby,'#788478','入口'],...pools.map(pool=>[...poolRect(pool),'#367785',pool.label])];
  if(arena)zones.push([stand.left,stand.near,stand.back,stand.far,'#5d7592','看台']);
  const bounds=arena?[-32,-35,61.5,37.6]:[-18,-35,29,37.6];
  let stood=null;
  const near=(site,distance)=>Math.hypot(p.x-site.x,p.z-site.z)<distance;
  const seatRange=()=>viewSeat&&near(viewSeat,1.39)&&Math.abs(p.y-viewSeat.y)<.38;
  function standUp(){if(!stood)return;walker.place(stood.x,stood.z,stood.yaw,stood.pitch,stood.y);stood=null;}
  v.finish();
  return {visit:entry,
    get position(){return walker.position;},get exits(){return {exit,info};},
    get prompt(){return stood?'起身':near(exit,1.52)?'出门':near(info,1.83)?'询问场馆导览':seatRange()?'坐下观摩':'';},
    get detail(){return stood?'F 起身':'';},
    clear:(x,z)=>floorAt(x,z)!==null,
    positionAt:(x,z,yaw,pitch=0,y=floorAt(x,z)??0)=>walker.place(x,z,yaw,pitch,y),
    orbit:walker.orbit,
    use(toast){
      if(stood){standUp();return true;}
      if(near(exit,1.52))return false;
      if(near(info,1.83)){toast('场馆导览',arena?'穿过大厅到池畔。右侧台阶上看台，东侧通道通往训练池。':'穿过大厅可参观 50 米标准池，右边设有戏水池。');return true;}
      if(seatRange()){stood={...p};walker.place(viewSeat.x,viewSeat.z,viewSeat.yaw,-.054,viewSeat.y,true);}
      return true;
    },
    drawMap(g){venueMap(g,p,zones,bounds,arena?'体育中心游泳馆':'李宁体育园游泳馆',[[info.x,info.z,'#d8be72'],[exit.x,exit.z,'#a4cfad']]);},
    frame(renderer,aspect,keys,dt,t){
      if(stood&&keys.has('KeyW'))standUp();
      walker.step(keys,dt);walkCast(t);for(const animate of swimCast)animate(t);
      water.update(t);walker.look(renderer,aspect,dt);
    },
    dispose(){water.dispose();v.dispose();},
  };
}
