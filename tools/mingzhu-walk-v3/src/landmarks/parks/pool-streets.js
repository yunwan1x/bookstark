import {chooseTree} from '../../environment/trees.js';
import {actor,streetBike,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from './feicui-lake.js';
import {landmarkKit,printBoard,printMarquee} from '../landmark-kit.js';
import {insideRing} from './qingyuan-terrain.js';
import {streetAnimal} from '../../environment/street-animals.js';
import {shoreMaterial} from '../swan/swan-lake.js';
import {roadLayout} from '../swan/swan-streets.js';
import {poolTransferYaw} from './pool-transit.js';

const lots=[
  ['shuyuan','蜀苑新村 · 东门',-1908,-9004,1.75,'#8c7562',5,11],
  ['sun','太阳湾 · 东门',-1856,-9601,1.70,'#8f775e',13,12],
  ['golden','金色池塘东区 · 西门',-1847,-9750,-1.45,'#706b51',14,15],
  ['xifu','蜀熙府 A 区 · 西门',-1559,-9385,-1.43,'#6e5e54',17,18],
];
const retailRows=[
  {key:'poolTransferShops',label:'科学大道 C 口 · 街边商铺',x:-1800,z:-8582,yaw:.22,themes:[1,15,10],color:'#a9ab9c'},
  {key:'poolShuyuanShops',label:'蜀苑新村 · 街坊商铺',x:-1916,z:-8958,yaw:1.76,themes:[9,25,30],color:'#b3a38b'},
  {key:'poolGoldenShops',label:'金色池塘 · 社岗路商铺',x:-1842,z:-9863,yaw:-1.45,themes:[12,20,17],color:'#aaa391'},
];
const streetNames=new Set(['长江西路辅路','社岗路','创业大道','蜀鑫路','樊洼路','植物园南路']);
const rnd=(seed)=>{const n=Math.sin(seed*63.288+8.73)*41813.263;return n-Math.floor(n);};
const metre=(x,z,yaw)=>{
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return (u,v)=>[x+c*u+s*v,z-s*u+c*v];
};

export function registerPoolShops(retail,ground){
  for(const row of retailRows){
    const at=metre(row.x,row.z,row.yaw);
    row.themes.forEach((theme,i)=>{
      const point=at((i-1)*5.1,0);
      retail.register(point,row.yaw,ground(...point),5.23,'infill',i,3.2,false,theme);
    });
  }
}

function sign(k,x,z,yaw,tag,title,sub,color='#3e6456',w=2.05){
  k.box(x,1.30,z,.11,2.60,.13,'#626f60',yaw);
  k.box(x,1.91,z,w,.76,.10,color,yaw);
  k.face(x+Math.sin(yaw)*.056,1.91,z+Math.cos(yaw)*.056,w-.10,.68,
    printBoard({tag,title,sub,color}),yaw,false,320);
}

function podium(ctx,parent,ground,solid,row){
  const k=landmarkKit(ctx.T,ctx.materials,parent,ground,solid);
  const at=metre(row.x,row.z,row.yaw);
  const slab=(u,y,v,w,h,d,color)=>{
    const [x,z]=at(u,v);
    k.box(x,y,z,w,h,d,color,row.yaw);
  };
  slab(0,.033,-2.92,16.35,.146,6.08,'#afa696');
  slab(0,3.51,-2.80,16.76,.34,6.24,row.color);
  slab(0,3.75,-2.96,16.36,.16,5.42,'#75796d');
  slab(0,1.64,-5.76,16.20,3.29,.35,row.color);
  for(const u of [-8.04,-2.56,2.56,8.04])slab(u,1.64,-2.68,.31,3.29,5.71,row.color);
  for(const u of [-5.22,0,5.22]){
    slab(u,3.99,-4.27,.89,.43,.64,'#888e82');
    slab(u,3.95,-3.78,1.36,.10,.31,'#999d90');
  }
  solid(...at(0,-3.03),8.02,2.77,3.43,0,row.yaw);
  k.finish();
}

function apartment(ctx,parent,ground,solid,x,z,yaw,width,depth,levels,seed){
  const {T,materials}=ctx,group=new T.Group(),base=ground(x,z);
  group.position.set(x,base,z);group.rotation.y=yaw;
  const old=levels<8,wall=old?'#bca889':['#b5ae9c','#b6ad9a','#a7a79d'][seed%3];
  const stone=old?'#8a7964':'#787c75',glass=old?'#596d69':'#50696f';
  const k=landmarkKit(T,materials,group,()=>0),step=old?2.87:3.06,height=levels*step;
  k.box(0,(height-.9)/2,0,width,height+1.20,depth,wall);
  k.box(0,1.25,0,width+.16,2.57,depth+.19,stone);
  k.box(0,height+.24,0,width+.54,.56,depth+.63,'#d0c2aa');
  k.box(-width*.23,height+.87,.44,3.40,1.53,3.52,stone);
  k.box(-width*.23,height+1.69,.44,3.57,.16,3.62,'#999586');
  if(!old)for(const x of [-width*.27,width*.27]){
    k.box(x,height*.50,depth*.50+.021,.77,height,.10,'#b9bdac');
    k.box(x,height*.50,-depth*.50-.021,.77,height,.10,'#b9bdac');
  }
  const bays=Math.round(width/5.1),span=width/(bays+.3);
  for(const side of [-1,1]){
    const front=side*depth*.5;
    k.box(0,1.18,front+side*.12,1.87,2.27,.14,'#435955');
    k.box(0,2.60,front+side*.62,2.83,.15,1.31,'#777f74');
    for(let floor=1;floor<levels;floor++)for(let bay=0;bay<bays;bay++){
      const u=(bay+.5-bays*.5)*span,y=floor*step+1.36;
      k.box(u,y,front+side*.035,2.46,1.61,.12,'#c8c3b0');
      k.box(u,y,front+side*.102,2.21,1.40,.045,rnd(seed+floor*401+bay*13)>.79?'#889482':glass);
      k.box(u,y,front+side*.132,.056,1.38,.032,'#a3aaa0');
      if((bay+seed)%3!==0){
        k.box(u,y-.89,front+side*.43,2.55,.14,.98,stone);
        k.box(u,y-.50,front+side*.89,2.51,.58,.052,old?'#6d7771':'#728581');
        k.box(u,y-.20,front+side*.90,2.54,.049,.069,'#bbbfb0');
      }else if(floor%2===0)k.box(u+1.56,y-.48,front+side*.24,.61,.44,.38,'#d7d0bd');
    }
  }
  for(const side of [-1,1])for(let f=1;f<levels;f++){
    const y=f*step+1.57;
    k.box(side*(width/2+.084),y,0,.15,1.27,.86,glass);
  }
  k.finish();parent.add(group);
  solid(x,z,width/2,depth/2,height,0,yaw);
}

function gardenTree(k,x,z,seed,h,street=false){
  k.tree(x,z,h,chooseTree(street?'street':'court',rnd(seed+73)),seed);
}

function courtyards(ctx,root,lotsMap,ground,layout,solid,pavers){
  const all=[];
  const lawn=shoreMaterial(ctx.T,'grass');
  for(const [i,[key,label,x,z,yaw,tint,levels,depth]] of lots.entries()){
    const ring=lotsMap[key],parent=new ctx.T.Group();root.add(parent);parent.name=label;
    const at=metre(x,z,yaw),k=landmarkKit(ctx.T,ctx.materials,parent,ground,solid);
    const place=(u,y,v,w,h,d,color)=>{const [X,Z]=at(u,v);k.box(X,y,Z,w,h,d,color,yaw);};
    for(const side of [-1,1]){
      place(side*3.92,1.51,0,.86,3.13,.91,tint);
      place(side*3.92,3.111,0,1.06,.16,1.1,'#b4ad9c');
      solid(...at(side*3.92,0),.44,.47,3.22,0,yaw);
      for(let j=0;j<7;j++)place(side*(4.65+j*.48),.80,0,.073,1.52,.10,'#626c5e');
      place(side*6.02,1.39,0,3.24,.089,.11,'#717862');
    }
    place(0,3.353,-.10,8.68,.46,.90,tint);
    place(0,3.645,-.14,8.94,.15,2.09,'#7d7c69');
    const name=label.split(' · ')[0],sub=label.split(' · ')[1];
    const [signX,signZ]=at(0,.364);
    k.face(signX,3.37,signZ,6.72,.34,
      printMarquee({tag:'蜀山',title:name,sub,color:'#535949'},6.72/.34),yaw,false,768);
    place(-5.80,1.24,-2.97,2.61,2.46,2.95,'#b2a88d');
    place(-5.80,2.52,-2.97,2.81,.19,3.14,tint);
    place(-5.80,1.68,-1.472,1.70,.89,.063,'#4b696a');
    solid(...at(-5.80,-2.97),1.31,1.48,2.62,0,yaw);
    place(-1.92,.42,-2.65,.33,.84,.30,'#9c8651');
    place(1.87,.48,-2.65,.37,.96,.35,'#656b61');
    const walkPath=pathLine([at(0,1.80),at(0,-7.0),at(0,-56)]);
    pathStrip(ctx.T,parent,'小区入口 · 条砖铺地',walkPath,2.83,(X,Z)=>ground(X,Z)+.074,pavers);
    for(const side of [-1,1]){
      const u=side*8.7,bed=pathLine([at(u,-7.3),at(u,-46)]);
      const inside=[-3.62,3.62].every(offset=>[-8,-44].every(v=>insideRing(ring,...at(u+offset,v))));
      if(inside){
        pathStrip(ctx.T,parent,'小区花带 · 草坪',bed,3.62,(X,Z)=>ground(X,Z)+.050,lawn);
        for(let n=0;n<14;n++){
          const [X,Z]=at(side*5.76,-9.25-n*2.61);
          if(n%4===1)k.shrub(X,Z,1.26,.62,.98,i%2?'camphor':'osmanthus',i*79+n,.10);
          else k.leaves(X,.36,Z,1.34,.70,yaw+n*.82);
        }
      }
    }
    const [bx,bz]=at(6.82,-14.9);k.bench(bx,bz,2.11,yaw+.10);
    const [qx,qz]=at(8.27,-18);k.planter(qx,qz,2.56,1.37,i+405);
    const [nx,nz]=at(-8.2,-11);gardenTree(k,nx,nz,i+44,5.86);
    const [lx,lz]=at(3.08,-6.82);k.cyl(lx,1.71,lz,.094,3.43,.094,'#5b655e');
    k.box(lx,3.43,lz,.43,.19,.34,'#d5caaa');
    const [rx,rz]=at(-6.4,-16.5);sign(k,rx,rz,yaw,'小区服务',i===2?'邻里花园':'居民活动区','步行通道');
    let buildings=0;
    const plots=key==='shuyuan'?
      [[-42,-44],[-10,-44],[-42,-88],[-10,-88],[-30,-132],[0,-132]]:
      [-52,-98,-151,-204,-254].flatMap(v=>[-82,-39,20,64,108].map(u=>[u,v]));
    for(const [u,v] of plots){
      if(key==='golden'&&u>64&&v>-100)continue;
      const width=levels<8?26:28,align=metre(...at(u,v),yaw),room=depth+2;
      const valid=[-width*.55,0,width*.55].every(a=>[-room*.59,0,room*.59].every(b=>{
        const [X,Z]=align(a,b);return insideRing(ring,X,Z)&&layout.free(X,Z,4.6);
      }));
      if(!valid)continue;
      const seed=31+i*43+buildings*7;
      apartment(ctx,parent,ground,solid,...at(u,v),yaw,width,depth,levels+(seed%4)-1,seed);
      buildings++;
    }
    for(let j=0;j<19;j++){
      const [X,Z]=at((j%2?1:-1)*(14+rnd(j+i*761+308)*33),-10-j*2.65);
      if(!insideRing(ring,X,Z)||!layout.free(X,Z,1.1))continue;
      gardenTree(k,X,Z,53+i*23+j,4.5+rnd(j+i*719)*3.5);
    }
    k.finish();
    const people=Array.from({length:5},(_,n)=>actor(ctx,parent,n%4,n>=3)),dog=streetAnimal(ctx.T,ctx.materials,'dog',i%3);
    parent.add(dog.root);people[3].group.scale.setScalar(.60);people[4].group.scale.setScalar(.69);
    const pose=[...at(0,3.03),yaw+Math.PI];
    all.push({key:'pool-'+key,label,x,z,yaw,at,parent,people,dog,pose,buildings,bench:{x:bx,z:bz,yaw:yaw+.10},
      light:{x:lx,z:lz,y:ground(lx,lz)+3.44,kind:'path'}});
  }
  return all;
}

function streetTiles(ctx,root,ground,layout,solid,pavers){
  const {T,materials}=ctx,tiles=new Map(),finish=[];
  function tile(x,z){
    const i=Math.floor(x/160),j=Math.floor(z/160),key=i+','+j;
    if(!tiles.has(key)){
      const group=new T.Group();group.name='社岗路片区 · 路缘与绿化';root.add(group);
      tiles.set(key,{group,x:(i+.5)*160,z:(j+.5)*160,verts:[],uv:[],k:landmarkKit(T,materials,group,ground,solid)});
    }
    return tiles.get(key);
  }
  for(const road of layout.ways){
    if(!streetNames.has(road.name))continue;
    for(const s of road.segments){
      const h=road.width/2;
      const at=(t,n)=>[s.x+s.dx*t+s.dz*n,s.z+s.dz*t-s.dx*n];
      const count=Math.ceil(s.len/7.5);
      for(const side of [-1,1])for(let j=0;j<count;j++){
        const start=j*s.len/count,end=(j+1)*s.len/count,m=(start+end)/2;
        const [x,z]=at(m,0);
        if(x< -2410||x> -1415||z< -10079||z> -8518)continue;
        const outer=h+2.32,inner=h+.24;
        if(![start+.08,m,end-.08].every(a=>[inner,outer].every(n=>layout.free(...at(a,side*n),.17))))continue;
        const t=tile(x,z);
        for(const [a,b] of [[start,inner],[end,inner],[end,outer],[start,inner],[end,outer],[start,outer]]){
          const [X,Z]=at(a,side*b);t.verts.push(X,ground(X,Z)+.067,Z);t.uv.push(X/2.25,Z/2.25);
        }
        const salt=Math.round(-x*2-z*3),[X,Z]=at(m,side*(outer+1.24));
        if(j%5===0&&s.len>=18&&layout.free(X,Z,1.06)&&!lots.some(row=>Math.hypot(X-row[2],Z-row[3])<15)&&
          !retailRows.some(row=>Math.hypot(X-row.x,Z-row.z)<16)){
          gardenTree(t.k,X,Z,salt,5.1+rnd(salt)*2.9,true);
          t.k.box(X,.040,Z,1.24,.083,1.24,'#828872',s.yaw);
        }
      }
    }
  }
  for(const t of tiles.values()){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(t.verts,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(t.uv,2));geo.computeVertexNormals();
    const walk=new T.Mesh(geo,pavers);walk.receiveShadow=true;t.group.add(walk);t.k.finish();
    finish.push(t);
  }
  return finish;
}

export function poolStreets(ctx,scene,features,details,widthFor,ground,map,solid,shuttle){
  const root=new ctx.T.Group();root.name='社岗路 · 街道与小区';root.userData.botanicVisibility=true;scene.add(root);
  const stone=shoreMaterial(ctx.T,'stone');stone.color.setHex(0xbbbaa9);
  const layout=roadLayout(features,details,widthFor),tiles=streetTiles(ctx,root,ground,layout,solid,stone);
  const estate=courtyards(ctx,root,map.pool.lots,ground,layout,solid,stone);
  for(const row of retailRows)podium(ctx,root,ground,solid,row);
  const kiosks=landmarkKit(ctx.T,ctx.materials,root,ground,solid);
  const docks=[
    {key:'pool-bike-transfer',name:'科学大道 C 口 · 共享单车',x:-1805,z:-8568,yaw:1.78},
    {key:'pool-bike-golden',name:'金色池塘 · 共享单车',x:-1847.1,z:-9906.4,yaw:-.24},
  ];
  const views=Object.fromEntries(estate.map(s=>[s.key,{label:s.label,pose:s.pose}]));
  for(const row of retailRows){
    const at=metre(row.x,row.z,row.yaw);
    views[row.key]={label:row.label,pose:[...at(0,4.55),row.yaw+Math.PI]};
  }
  const turn=pathLine(map.walks['305870540'][2]);
  const start=turn.at(6.2),gate=turn.at(turn.length-7);
  sign(kiosks,start[0]-2.67,start[1],.85,'游园方向','植物园南门','沿步行通道向西');
  sign(kiosks,gate[0]+2.63,gate[1],2.40,'返回市区','接驳公交','沿植物园南路往社岗路');
  if(shuttle){
    const c=shuttle.stops[0],t=shuttle.stops[6],transfer=metre(c.px,c.pz,c.yaw);
    const [,entries]=map.stations.science,[entranceX,entranceZ]=entries[2];
    const metro=metre(entranceX,entranceZ,poolTransferYaw);
    const pavement=pathLine([metro(0,3.9),metro(0,7.45),[c.px-2.1,c.pz-1.34],[c.px,c.pz]]);
    pathStrip(ctx.T,root,'科学大道 C 口 · 公交换乘人行道',pavement,1.62,(X,Z)=>ground(X,Z)+.079,stone);
    sign(kiosks,...transfer(-1.28,7.7),c.yaw+Math.PI/2,'轨道 2 号线','换乘 2002 路','金色池塘 · 植物园');
    sign(kiosks,t.px+3.35,t.pz-7.2,2.13,'公交 2002 路','植物园南门','经植物园南路步行');
    sign(kiosks,-1904,-10073,-.23,'植物园南路','植物园南门','向西沿人行道');
  }
  const [westX,westZ]=[-2298.8,-9809.7];
  sign(kiosks,westX,westZ+3.15,2.34,'游园方向','植物园南门','沿指示进入园区');
  kiosks.finish();
  const rides=[];
  for(const [id,i] of [[0,0],[1,1],[2,2]]){
    const row=estate[i],bike=streetBike(ctx,row.parent,'社区骑手 · 电动车',true,0xcba446,'home',id);
    rides.push({row,bike,rider:actor(ctx,row.parent,(id+2)%4),seed:id});
  }
  return {views,docks,estate,lightSites:estate.map(s=>s.light),
    rest(x,z){return estate.map(e=>e.bench).find(b=>Math.hypot(x-b.x,z-b.z)<1.62);},
    update(x,z,t,overview,smooth,minute){
      root.visible=overview||x>-2820&&x< -1060&&z< -8030&&z> -10550;
      if(!root.visible)return;
      for(const tile of tiles)tile.group.visible=overview||Math.hypot(x-tile.x,z-tile.z)<(smooth?300:435);
      for(const [i,row] of estate.entries()){
        const gap=Math.hypot(x-row.x,z-row.z);row.parent.visible=overview||gap<(smooth?385:615);
        const busy=!overview&&gap<95,night=minute>1320||minute<365;
        for(const [j,person] of row.people.entries()){
          person.group.visible=busy&&(!night||j<2);if(!person.group.visible)continue;
          const phase=(t*.17+j*.27+i*.41)%2,f=phase<1?phase:2-phase;
          const u=j<3?(j-1)*1.43:j===3?9.4+f*4.2:12.3-f*5.4;
          const v=j<3?1.95-f*(15.3+j*2.5):-16.4+Math.sin(f*Math.PI)*2;
          const [X,Z]=row.at(u,v);
          const dir=j<3?row.yaw+(phase<1?Math.PI:0):row.yaw+Math.PI*.5+(phase<1?0:Math.PI);
          walk(person,t+j,X,ground(X,Z)+.087,Z,dir,j<3?.56:.78);
        }
        row.dog.root.visible=busy&&!night;
        if(row.dog.root.visible){
          const phase=t*.36+i,[X,Z]=row.at(8.2+Math.sin(phase)*3.1,-20+Math.cos(phase)*1.5);
          row.dog.root.position.set(X,ground(X,Z)+.038,Z);row.dog.root.rotation.y=row.yaw+Math.atan2(Math.cos(phase)*3.1,-Math.sin(phase)*1.5);
          row.dog.animate(t,true,i);
        }
      }
      for(const {row,bike,rider,seed} of rides){
        const age=(t+seed*13)%51,active=!overview&&age<22&&Math.hypot(x-row.x,z-row.z)<92;
        bike.visible=rider.group.visible=active;
        if(!active)continue;
        const [X,Z]=row.at(2.74,-31.2+age*1.46),h=ground(X,Z);
        bike.position.set(X,h+.062,Z);bike.rotation.y=row.yaw;
        walk(rider,t,X,h+.76-rider.rig.thighL.position.y,Z,row.yaw,0);
        for(const side of ['L','R']){
          rider.rig['thigh'+side].rotation.x=-1.26;rider.rig['shin'+side].rotation.x=1.17;
          rider.rig['arm'+side].rotation.x=-.94;
        }
      }
    },
  };
}
