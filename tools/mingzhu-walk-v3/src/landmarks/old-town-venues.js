import {actor,visitAt,walk} from '../gameplay/daily-life.js';
import {heritagePlaque,latticeFront,tiledRoof} from './heritage-architecture.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {inRect,venueMap,venueScene,venueWalker} from './venues/venue-walk.js';

const pi=Math.PI, timber='#715146', slate='#79817f';
const coal='#433731', cinnabar='#8c4539', ink='#2e3c43';

function base(v,k){
  const T=v.T,stone=interiorFinish(T,'outdoorPavers'),wood=interiorFinish(T,'wood');
  const brick=interiorFinish(T,'greyBrick'),plaster=interiorFinish(T,'limePlaster'),steel=interiorFinish(T,'steel');
  function wall(x,z,w,d,h,finish=brick,tint='#a09f96',bottom=0){
    k.finishBox(finish,x,bottom+h*.5,z,w,h,d,tint);k.solid(x,z,w*.5,d*.5,h,bottom);
  }
  function floor(x,z,w,d,y=0,finish=stone,tint='#afa89b'){
    k.finishBox(finish,x,y-.093,z,w,.186,d,tint);
  }
  function pillar(x,z,y,h,color=timber,r=.28){
    k.finishBox(stone,x,y+.084,z,r*1.71,.168,r*1.71,'#a5a194');
    k.finishBox(wood,x,y+h*.50+.09,z,r,h-.16,r,color);
    k.finishBox(wood,x,y+h-.14,z,r*2.02,.27,r*1.76,color);
    k.solid(x,z,r*.51,r*.51,h,y);
  }
  function enclosure([x,z,X,Z],h=3.02){
    for(const u of [x,X])wall(u,(z+Z)*.5,.37,Z-z,h);
    for(const p of [z,Z])wall((x+X)*.5,p,X-x,.36,h);
    for(const u of [x,X])k.finishBox(stone,u,h+.08,(z+Z)*.5,.51,.181,Z-z+.27,slate);
    for(const p of [z,Z])k.finishBox(stone,(x+X)*.5,h+.082,p,X-x+.28,.184,.51,slate);
  }
  function hall({x=0,z,w,d,y=0,h=3.78,title,tint=timber,openBack=true,plastered=false}){
    floor(x,z,w,d,y,wood,'#917461');
    const front=z+d*.49,back=z-d*.49;
    for(const u of [-1,1])wall(x+u*w*.493,z,.24,d,h-.24,plastered?plaster:brick,plastered?'#d5cbb8':'#aaa59b',y);
    for(const p of [front,back]){
      k.finishBox(wood,x,y+h-.37,p,w,.29,.31,tint);
      for(const side of [-1,1]){
        const step=side*w*.5;
        pillar(x+step*.96,p,y,h-.18,tint,.32);
        pillar(x+step*.44,p,y,h-.18,tint,.34);
        if(p===front){
          wall(x+step*.705,p,w*.226,.24,1.17,wood,tint,y);
          latticeFront(k,x+step*.705,p+.16,y+2.09,w*.22,1.58,tint);
        }
      }
    }
    if(!openBack)wall(x,back,w,.24,h-.18,plaster,'#bfb297',y);
    tiledRoof(k,T,x,z,w+1.5,d+1.05,y+h,tint===cinnabar?'#777054':'#626b67',tint);
    for(const dx of [-.32,.32])k.finishBox(wood,x+dx*w,y+h-.40,z,.24,.27,d+.41,tint);
    heritagePlaque(k,x,y+h-.78,front+.25,Math.min(w*.52,5.6),.54,title,'',coal);
  }
  function urn(x,z,y=0,plant=false){
    k.cyl(x,y+.145,z,.88,.28,.88,'#989584');
    k.cyl(x,y+.57,z,.68,.65,.84,'#65685c');
    k.cyl(x,y+.92,z,.86,.083,.86,'#8e8d76');
    k.cyl(x,y+.953,z,.76,.022,.76,plant?'#4c4939':'#445254');
    if(plant)for(let i=0;i<12;i++){
      const a=i*2.4,r=.39+.15*(i%4);
      k.shrub(x+r*Math.cos(a)*.54,z+r*Math.sin(a)*.45,.32,.47+(i%4)*.15,.34,'osmanthus',i+112);
    }
    k.solid(x,z,.45,.45,.96,y);
  }
  return {floor,wall,pillar,enclosure,hall,urn,stone,plaster,wood,steel,brick};
}

function display(v,k,position,title,sub,accent='#46564c',yaw=0){
  const [x,y,z]=position,c=Math.cos(yaw),s=Math.sin(yaw);
  for(const d of [-.58,.58])k.box(x+c*d,y+.64,z-s*d,.07,1.28,.073,'#7d7060',yaw);
  k.box(x,y+1.28,z,1.67,.68,.058,accent,yaw);
  v.board(k,x+s*.039,y+1.28,z+c*.039,1.58,.61,title,sub,'参观展签',accent,yaw);
  k.solid(x,z,Math.abs(c)*.78+.06,Math.abs(s)*.78+.06,1.67,y);
}

function desk(k,m,x,z,y){
  k.finishBox(m.wood,x,y+.94,z,2.96,.123,1.16,'#725044');
  k.finishBox(m.wood,x,y+.76,z,2.72,.18,.89,'#815e48');
  for(const u of [-1,1])for(const v of [-1,1])k.finishBox(m.wood,x+u*1.23,y+.36,z+v*.43,.145,.72,.167,coal);
  k.solid(x,z,1.49,.61,1.04,y);
  for(let i=0;i<3;i++){
    k.box(x-.66+i*.045,y+1.04+i*.038,z+.14,.49,.038,.33,['#d0be96','#a88a62','#e0c79b'][i],i*.095);
    for(let line=0;line<5;line++)k.box(x-.82+line*.063,y+1.127,z+.159,.018,.005,.19,'#6f6454',.15);
  }
  k.cyl(x+.83,y+1.065,z-.21,.27,.116,.25,'#525c54');
  k.rod(x+.91,y+1.03,z+.13,x+.47,y+1.025,z+.37,.029,coal);
}

function armchair(k,m,x,z,y){
  k.finishBox(m.wood,x,y+.5,z,.74,.116,.71,'#886648');
  k.box(x,y+.90,z-.315,.65,.76,.082,coal);
  for(const side of [-1,1]){
    for(const front of [-1,1])k.box(x+side*.287,y+.23,z+front*.278,.084,.46,.086,timber);
    k.box(x+side*.35,y+.74,z,.068,.07,.71,timber);
  }
  k.solid(x,z,.37,.35,1.25,y);
}

function residence(v,k,m,describe){
  const bounds=[-16,-43,16,22],slab=[[-7.8,4.64,7.8,10.72,.16],[-8.78,-14.4,8.78,-3.43,.28],[-9.3,-34.9,9.3,-24.13,.18]];
  m.floor(0,-10.5,32,65);m.enclosure(bounds,3.16);
  m.floor(0,2.2,3.85,32,.011,m.stone,'#8d8d83');
  m.hall({z:7.68,w:15.6,d:6.08,y:.16,h:3.78,title:'前厅'});
  for(const x of [-5.4,5.4]){
    display(v,k,[x,.16,7.34],x<0?'淮河路与李府':'门厅、天井和厢房','江淮民居建筑');
    m.urn(x*1.48,14.12,0,true);
  }
  m.hall({z:-8.915,w:17.56,d:10.97,y:.28,h:5.18,title:'福寿堂',plastered:true});
  for(const x of [-5.13,5.13]){
    desk(k,m,x,-8.94,.28);
    armchair(k,m,x,-10.86,.28);
    m.pillar(x,-11.82,.28,4.92,timber,.32);
  }
  for(const x of [-8.17,8.17])m.urn(x,1.53,0,false);
  for(const x of [-8.44,8.44]){
    m.wall(x,-29.8,1.04,10.0,5.38,m.plaster,'#d6cbb3');
    k.finishBox(m.wood,x,2.93,-30.16,1.49,.17,9.84,'#76604e');
    for(let i=0;i<10;i++){
      k.box(x*.917,3.39,-34.30+i*.94,.08,.82,.081,timber);
      k.box(x*.917,3.84,-34.30+i*.94,.12,.08,.99,coal);
    }
  }
  const z=-34.12;
  m.wall(0,z,16.44,.36,5.34,m.plaster,'#c5bca6');
  for(const y of [1.55,4.07])for(const x of [-6,-2,2,6])latticeFront(k,x,z+.224,y,2.78,1.34,coal,true);
  for(const x of [-8.11,-2.98,2.98,8.11])m.pillar(x,-26.35,.18,5.15,timber,.32);
  k.finishBox(m.wood,0,3.26,-30.89,16.94,.19,1.83,'#736152');
  for(let i=0;i<=16;i++)k.box(-7.68+i*.96,3.74,-29.97,.078,.92,.092,coal);
  k.box(0,4.19,-29.97,15.63,.115,.19,timber);
  tiledRoof(k,v.T,0,-34.4,19.1,6.12,5.73);
  for(const x of [-8.39,8.39])tiledRoof(k,v.T,x,-30.13,2.88,11.22,5.48);
  heritagePlaque(k,0,4.69,-33.78,4.52,.56,'走马楼','');
  display(v,k,[5.25,0,-22.83],'走马楼','一层回廊与上层木栏杆','#4d5141');
  m.urn(-4.23,-27.52,.18,true);m.urn(4.23,-27.52,.18,true);
  display(v,k,[11.95,0,-15.6],'东院展签','沿街旧宅与近代文献','#4b5a52');
  for(const z of [-18.18,-20.08]){
    k.finishBox(m.wood,12.04,.49,z,2.5,.98,1.12,timber);
    k.box(12.04,1.018,z,2.43,.071,1.06,'#bdb097');k.solid(12.04,z,1.24,.57,1.1);
    for(let i=0;i<4;i++)k.box(11.38+i*.37,1.079,z,.25,.046,.64,i%2?'#866c57':'#b39b78',i*.03);
  }
  describe(0,11.43,1.48,'查看前厅展签','李府前厅','故居位于淮河路，现存建筑保留了晚清江淮宅院的厅、院与回廊。');
  describe(0,-7.58,1.55,'查看福寿堂陈设','福寿堂','中厅曾作待客空间。看梁柱、厅堂高度和两侧家具的对称布置。');
  describe(0,-25.19,1.68,'查看走马楼展签','走马楼','一层可沿庭院与回廊参观，抬头能看到连成一圈的木栏杆。');
  describe(11.95,-14.1,1.31,'阅读东院展签','东院文献','东院以文稿、地图和年表串联近代合肥的变迁。');
  const height=(x,z)=>slab.find(rect=>inRect(x,z,rect))?.[4]??0;
  const zones=[[-8,4.64,8,10.72,'#a88667','前厅'],[-9,-14.4,9,-3.43,'#9d755c','福寿堂'],[-9.3,-34.9,9.3,-24.1,'#657665','走马楼'],[9.6,-21,15.2,-13,'#7b8d7c','东院']];
  const routes=[[[0,-1.14,17.6],[5,-1.12,11.67,pi,'读前厅展签'],[11,-1.12,11.67],[19,-1.10,-7.31,pi,'看福寿堂'],[27,-1.10,-7.31],
    [36,-1.08,-24.4,pi,'看走马楼'],[43,-1.08,-24.4],[68,-1.14,17.6]],
    [[0,1.30,16.45],[7,1.12,8.48],[15,1.17,-4.7],[20,2.13,-7.34,-1.58,'看厅堂家具'],[27,2.13,-7.34],[33,1.24,-3.28],[45,1.30,16.45]],
    [[0,10.57,-3.2],[7,11.68,-13.9,pi,'看东院展陈'],[16,11.68,-13.9],[22,10.73,-7.9],[28,10.57,-3.2]]];
  return {bounds,zones,height,routes,start:19.38,staff:[[-4.9,12.92,.36]]};
}

function wellPavilion(v,k,m,x,z){
  for(let i=0;i<18;i++){
    const angle=i*pi/9,r=1.05;
    k.finishBox(m.stone,x+Math.sin(angle)*r,.43,z+Math.cos(angle)*r,.39,.75,.24,'#918d7c',angle);
    k.finishBox(m.stone,x+Math.sin(angle)*r,.805,z+Math.cos(angle)*r,.42,.14,.32,'#afaa96',angle);
  }
  k.cyl(x,.08,z,1.77,.045,1.77,'#3b5955');k.solid(x,z,1.28,1.29,.89);
  for(const a of [-1,1])for(const b of [-1,1])m.pillar(x+a*1.94,z+b*1.59,0,2.86,timber,.21);
  tiledRoof(k,v.T,x,z,5.05,4.14,2.93,'#676d66');
  heritagePlaque(k,x,2.44,z+1.83,2.05,.38,'屋上井','','#4b4435');
  display(v,k,[x+2.66,0,z+.95],'井栏与高台','井口高于旧时民居屋面','#5a6152');
}

function bronzeBell(v,k,m,x,z){
  for(const u of [-1,1])for(const p of [-1,1])m.pillar(x+u*1.73,z+p*1.39,0,3.62,cinnabar,.27);
  tiledRoof(k,v.T,x,z,5.1,4.40,3.64,'#777160',cinnabar);
  k.finishBox(m.wood,x,3.23,z,3.77,.21,.27,timber);
  const points=[[.858,1.08],[.769,1.26],[.664,1.53],[.569,2.26],[.491,2.45],[.12,2.53]],pos=[],idx=[];
  for(const [r,y] of points)for(let i=0;i<32;i++){
    const a=i*pi/16;pos.push(x+Math.sin(a)*r,y,z+Math.cos(a)*r);
  }
  for(let ring=0;ring<points.length-1;ring++)for(let i=0;i<32;i++){
    const a=ring*32+i,b=ring*32+(i+1)%32;idx.push(a,b,a+32,b,b+32,a+32);
  }
  v.mesh(v.root,v.geometry(pos,idx),v.material({color:'#687665',metalness:.39,roughness:.45,side:v.T.DoubleSide}),'听松阁 · 古钟');
  for(const y of [1.14,1.26,2.35])k.cyl(x,y,z,y<1.3?1.69:1.13,.034,y<1.3?1.69:1.13,'#978656');
  k.rod(x,2.48,z,x,3.23,z,.123,'#5e665a');k.solid(x,z,.93,.93,2.73);
  heritagePlaque(k,x,3.02,z+1.63,2.29,.46,'听松阁');
}

function temple(v,k,m,describe){
  const bounds=[-17,-32,17,22];m.floor(0,-5,34,54);m.enclosure(bounds,3.42);
  m.floor(0,4.25,4.26,31,.014,m.stone,'#99978b');
  m.hall({z:12.9,w:12.28,d:3.41,h:3.86,title:'山门',tint:cinnabar});
  wellPavilion(v,k,m,8.70,1.91);bronzeBell(v,k,m,-9.88,-2.97);
  m.hall({z:-16.65,w:21.8,d:12.8,y:.34,h:5.66,title:'大雄宝殿',tint:cinnabar,openBack:false,plastered:true});
  m.floor(0,-9.79,5.76,.86,.17,m.stone,'#b8b09a');
  for(const x of [-4.92,4.92]){
    m.urn(x,-11.55,.34);m.pillar(x,-16.57,.34,5.22,cinnabar,.46);
    k.finishBox(m.wood,x*.89,.86,-20.18,2.3,1.04,1.18,'#9a6551');
    k.finishBox(m.wood,x*.89,1.83,-21.16,2.15,2.14,.24,'#81664e');
    k.solid(x*.89,-20.18,1.18,.62,2.2);
  }
  k.finishBox(m.wood,0,.76,-20.94,4.2,.84,1.26,'#936545');k.solid(0,-20.94,2.14,.66,.95);
  heritagePlaque(k,0,3.37,-21.68,5.52,.73,'明教院','');
  for(const x of [-2.36,2.36])for(let i=0;i<3;i++){
    const y=1.24+.29*i;
    k.cyl(x,y,-19.98,.23,.075,.23,'#ab8960');
    k.cyl(x,y+.17,-19.98,.044,.29,.044,'#bc9a64');
  }
  for(const z of [9.85,-7.95])for(const x of [-11.88,12.6])m.urn(x,z,0,true);
  display(v,k,[-6.02,0,7.44],'古教弩台','石阶、山门与高台上的院落','#696753');
  describe(-5.99,8.55,1.27,'查看教弩台展签','古教弩台','明教寺坐落在古台遗址上，临街石阶把街面与台上院落连接起来。');
  describe(8.66,4.40,1.37,'查看屋上井','屋上井','旧时周围民居的屋面低于井口，因而有了屋上井这个名字。');
  describe(-9.83,-.78,1.28,'查看古钟展签','听松阁与古钟','听松阁与古钟是教弩台的历史景观。院落展陈记录了它们与庐阳老城的联系。');
  describe(0,-15.52,1.55,'环顾大雄宝殿','大雄宝殿','朱色柱梁衬着高檐，进深和台基让寺院与街上的门面有不同的空间感受。');
  const height=(x,z)=>inRect(x,z,[-10.9,-23.05,10.9,-10.25])?.34:inRect(x,z,[-2.9,-10.25,2.9,-9.32])?.17:0;
  return {bounds,height,start:19.42,zones:[[-7,11.0,7,14.7,'#a46e58','山门'],[5,0,13,4,'#777f70','屋上井'],
    [-14.5,-5,-6.5,-.8,'#777f70','听松阁'],[-11,-23.05,11,-10.25,'#925d4a','大雄宝殿']],staff:[],routes:[
    [[0,-1.16,17.6],[6,-1.11,6.01],[13,-1.11,-15.61,pi,'看殿内梁柱'],[21,-1.11,-15.61],[41,-1.16,17.6]],
    [[0,1.06,15.88],[7,1.21,7.03],[12,8.21,4.61,pi,'围看屋上井'],[21,8.21,4.61],[29,1.21,7.03],[35,1.06,15.88]],
    [[0,-2.17,8.10],[8,-9.61,2.84],[11,-9.38,-.71,pi,'看听松阁'],[18,-9.38,-.71],[25,-9.61,2.84],[32,-2.17,8.10]],
  ]};
}

function terrainTable(v,k,m){
  k.finishBox(m.wood,0,.44,-5.35,6.73,.88,4.3,'#495357');
  k.finishBox(m.stone,0,.92,-5.35,6.88,.106,4.48,'#7a8c87');k.solid(0,-5.35,3.44,2.24,1);
  for(let i=0;i<28;i++){
    const x=-3.3+i*.244,z=-5.35+.65*Math.sin(i*.312)+.08*Math.sin(i*.93);
    k.box(x,1.007,z,.261,.062,.33,'#428897',0,0,.045);
    for(const side of [-1,1])k.ball(x,1.019,z+side*.73,.58,.093+.059*Math.sin(i+side)**2,.68,i%3?'#68816b':'#7a917a');
  }
  for(const x of [-2.3,-.53,2.38]){
    k.box(x,1.14,-6.32,.522,.27,.56,'#b39e78');
    k.box(x,1.301,-6.32,.653,.085,.65,'#545e62');
    k.box(x-.32,1.062,-6.65,.074,.091,.84,'#ab9f82');
  }
  k.box(.74,1.092,-5.09,.25,.148,1.87,'#bea883',-.18);
  v.board(k,0,.694,-3.064,3.79,.30,'老城与渡口地形沙盘','水路与城郭','三国合肥','#344e59');
}

function ringProjection(v){
  const {T}=v,canvas=document.createElement('canvas');canvas.width=896;canvas.height=160;
  const g=canvas.getContext('2d'),texture=v.texture(canvas);texture.wrapS=T.RepeatWrapping;
  const shell=new T.CylinderGeometry(6.45,5.95,1.6,64,1,true);shell.rotateY(pi*.34);
  const material=v.material({map:texture,side:T.BackSide,toneMapped:false},true);
  const shape=v.geometry(shell.attributes.position.array,Array.from(shell.index.array),shell.attributes.uv.array);
  shell.dispose();
  const screen=v.mesh(v.root,shape,material,'三国馆 · 环形投影幕');screen.position.set(0,5.38,-5.35);
  let layer=0,last=-1;
  function paint(time){
    const W=canvas.width,H=canvas.height,sky=g.createLinearGradient(0,0,0,H);
    sky.addColorStop(0,layer?'#152d51':'#102b55');sky.addColorStop(1,layer?'#4e929e':'#3c80be');
    g.fillStyle=sky;g.fillRect(0,0,W,H);
    for(let band=0;band<3;band++){
      const r=94+band*13;g.beginPath();g.moveTo(0,H);
      for(let x=0;x<=W;x+=7)g.lineTo(x,r+12*Math.cos(x/W*pi*2*(2+band)+band)+13*Math.sin(x/W*pi*14));
      g.lineTo(W,H);g.fillStyle=['#2c5e89','#315b77','#284f71'][band];g.fill();
    }
    for(let i=0;i<26;i++){
      const x=(17+i*89+W)%W,y=32+i%5*14+4*Math.sin(time*.5+i);
      g.fillStyle=i%3?'#dba985':'#ffe3a8';g.fillRect(x,y,3+i%2,5+i%4);
    }
    g.fillStyle=layer?'#83c6ce':'#b8c9cf';g.font='bold 21px sans-serif';
    for(const x of [46,390,725])g.fillText(layer?'津渡与水路':'城郭与街巷',x,130);
    texture.needsUpdate=true;
  }
  paint(0);
  return {switchLayer(){layer=1-layer;last=-1;paint(0);return layer;},update(t){
    if(t-last<.14)return;
    last=t;paint(t);
  }};
}

function museum(v,k,m,describe){
  const bounds=[-15,-27,15,23];m.floor(0,-2,30,50,0,interiorFinish(v.T,'terrazzo'),'#5c6c74');
  m.wall(0,-27,30,.34,6.42,m.plaster,'#314356');m.wall(0,23,30,.34,6.42,m.plaster,'#324559');
  for(const x of [-15,15])m.wall(x,-2,.31,50,6.42,m.plaster,'#334354');
  k.box(0,6.60,-2,30,.30,50,'#202e3c');
  for(const side of [-1,1]){
    const x=side*10.6;
    m.pillar(x,7.92,0,5.65,ink,.32);
    m.pillar(x,-14.9,0,5.65,ink,.32);
    for(const z of [8.3,-4.1,-17.26])k.finishBox(m.steel,x,4.84,z,2.68,.104,.103,'#96b3b8');
    for(const z of [-15.8,-20.67]){
      k.finishBox(m.wood,x,.50,z,4.02,1.0,1.64,'#4a5b60');
      k.finishBox(m.stone,x,1.026,z,4.13,.068,1.7,'#81938c');k.solid(x,z,2.08,.86,1.17);
      for(let j=0;j<4;j++)k.cyl(x+(j-1.5)*.85,1.186,z+.14,.46,.251,.46,['#8c846d','#7f927c','#b9ad8a','#918976'][j]);
      v.board(k,x,1.58,z-.62,3.57,.69,z>-20?'合肥古城':'渡口遗迹','历史地形与出土器物','展陈','#415864');
    }
  }
  terrainTable(v,k,m);const projection=ringProjection(v);
  heritagePlaque(k,0,3.58,10.1,8.34,.76,'三国合肥','环幕与沙盘','#293f51');
  display(v,k,[-4.5,0,12.34],'城郭与渡口','从三国馆看合肥的水陆交通','#435d6d');
  display(v,k,[4.14,0,-1.38],'环幕沙盘','互动切换城郭与水路','#3c5668');
  const controls=[[-4.92,5.8,4.18,0x638ad1],[5.7,4.08,-8.61,0x7dcbf1],[-6.46,3.81,-12.43,0x89c6ec]];
  for(const [x,y,z,c] of controls){const lamp=new v.T.PointLight(c,88,17,1.83);lamp.position.set(x,y,z);v.root.add(lamp);}
  v.sky.groundColor.setHex(0x8ea4b6);v.sky.color.setHex(0xcde5ff);v.sky.intensity=1.05;
  v.key.position.set(5,12,8);v.key.color.setHex(0xa3c8ed);v.key.intensity=.76;
  describe(0,-1.73,1.47,'切换环幕图层','沙盘与环幕','',()=>projection.switchLayer()?'正在显示津渡与水路。':'正在显示城郭与街巷。');
  describe(-10.6,-14.12,1.34,'查看合肥古城展签','合肥古城','用旧地形、渡口和道路去理解合肥的位置。');
  return {bounds,start:20.17,height:()=>0,projection,staff:[[-6.07,15.62,.83]],
    zones:[[-6.5,-9.4,6.5,1,'#486d82','环幕沙盘'],[-13,-23,-8,-14,'#657d8a','合肥古城'],[8,-23,13,-14,'#657d8a','渡口遗迹']],routes:[
      [[0,-2.02,17.62],[6,-1.62,8.83],[11,-1.55,-1.67,pi,'看沙盘'],[20,-1.55,-1.67],
        [26,-4.61,-1.84],[34,-4.68,-14.60],[42,-10.2,-14.13,pi,'看古城展窗'],[49,-10.2,-14.13],[61,-5.2,-8.7],[80,-2.02,17.62]],
      [[0,1.62,18.21],[8,1.64,6.78],[13,1.58,-1.36,pi,'看环幕'],[22,1.58,-1.36],[41,1.62,18.21]],
      [[0,6.21,8.33],[8,6.7,-7.03],[13,6.76,-14.36],[18,10.16,-14.17,pi,'看展窗'],[26,10.16,-14.17],[39,6.21,8.33]],
    ]};
}

export function oldTownVenue(T,materials,entry,seated,audio){
  const kind=entry.key,build=kind==='visit-oldTownLi'?residence:kind==='visit-oldTownMingjiao'?temple:museum;
  const v=venueScene(T,materials,entry,build===museum?0x273844:0xbdd3e0),solids=[],targets=[];
  const k=v.kit(v.root,(x,z,hw,hd)=>solids.push([x,z,hw,hd]));
  const describe=(x,z,range,label,title,body,action)=>targets.push({x,z,range,label,title,body,action});
  const scene=build(v,k,base(v,k),describe);
  const {bounds,height}=scene,exitZ=bounds[3]-.53;
  const clear=(x,z)=>inRect(x,z,bounds,.30)&&!solids.some(([X,Z,w,d])=>Math.abs(x-X)<w+.27&&Math.abs(z-Z)<d+.27);
  const walker=venueWalker(v,[0,scene.start,pi,height(0,scene.start),.04],(x,z)=>clear(x,z)?height(x,z):null),p=walker.p;
  const visitors=scene.routes.flatMap((route,i)=>Array.from({length:2},(_,j)=>{
    const who=actor({T,materials,seated},v.root,(i+j)%4,j===1&&i===1,'pedestrian');
    const period=route.at(-1)[0];who.group.name=entry.name+' · 参观者';
    if(j===1&&i===1)who.group.scale.setScalar(.76);
    return {who,route,period,offset:3.8+i*4.63+j*period*.47};
  }));
  const staff=scene.staff.map(([x,z,yaw])=>{
    const who=actor({T,materials,seated},v.root,1,false,'staff');who.group.name=entry.name+' · 讲解员';
    return {who,x,z,yaw};
  });
  let time=0;v.finish();
  const exit=()=>Math.hypot(p.x,p.z-exitZ)<2.76;
  const target=()=>targets.find(t=>Math.hypot(p.x-t.x,p.z-t.z)<t.range);
  return {visit:entry,frame(renderer,aspect,keys,dt){
    time+=dt;walker.step(keys,dt);scene.projection?.update(time);
    for(const {who,route,period,offset} of visitors){
      const {x,z,yaw,activity,moving}=visitAt(route,(time+offset)%period);
      who.group.visible=Math.hypot(x-p.x,z-p.z)<39;
      if(!who.group.visible)continue;
      walk(who,time,x,height(x,z),z,yaw,moving?.79:0);who.group.userData.activity=activity??'参观步行';
      if(activity){who.rig.head.rotation.x=.20+.10*Math.sin(time*1.6);who.rig.forearmR.rotation.x=-.65-.24*Math.sin(time*2.3);}
    }
    for(const {who,x,z,yaw} of staff){
      walk(who,time,x,height(x,z),z,yaw);who.rig.forearmR.rotation.x=-.66-.20*Math.sin(time*1.7);
    }
    walker.look(renderer,aspect,dt);
  },use(toast){
    if(exit())return false;
    const item=target();
    if(item){toast(item.title,item.action?item.action():item.body);if(item.action)audio.playGateScan?.();}
    return true;
  },drawMap(g){venueMap(g,p,scene.zones,bounds,entry.name,[[0,exitZ,'#e2c786'],...targets.map(({x,z})=>[x,z,'#8bbea3'])]);},
  orbit:walker.orbit,dispose:v.dispose,clear,soundRoom:'museum',get position(){return walker.position;},
  get prompt(){return exit()?'返回街道与园路':target()?.label??'';},get level(){return p.y;}};
}
